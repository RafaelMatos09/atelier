import { Router } from 'express';
import { query } from '../db.js';
import { wrap } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { dayKey, rangeBounds } from '../time.js';

export const billingRouter = Router();

billingRouter.get('/', requireAuth, requireAdmin, wrap(async (req, res) => {
  const range = ['today', 'week', 'month'].includes(req.query.range) ? req.query.range : 'month';
  const { start, end } = rangeBounds(range);

  const payments = await query(
    `SELECT id, order_id, subscription_id, amount_cents, description, paid_at
     FROM payments
     WHERE status = 'paid' AND paid_at >= $1 AND paid_at < $2
     ORDER BY paid_at DESC`,
    [start, end],
  );
  const services = await query(
    `SELECT s.name, COUNT(*)::int AS cuts, COALESCE(SUM(o.price_cents), 0)::int AS listed_cents
     FROM orders o
     JOIN services s ON s.id = o.service_id
     WHERE o.status = 'done' AND o.finished_at >= $1 AND o.finished_at < $2
     GROUP BY s.id
     ORDER BY cuts DESC, s.name`,
    [start, end],
  );
  const cuts = await query(
    `SELECT COUNT(*)::int AS cuts,
            COUNT(*) FILTER (WHERE payment_status <> 'paid')::int AS unpaid
     FROM orders
     WHERE status = 'done' AND finished_at >= $1 AND finished_at < $2`,
    [start, end],
  );

  const entries = payments.rows;
  const totalCents = entries.reduce((sum, row) => sum + row.amount_cents, 0);
  const serviceCents = entries
    .filter((row) => row.order_id)
    .reduce((sum, row) => sum + row.amount_cents, 0);
  const planCents = entries
    .filter((row) => row.subscription_id)
    .reduce((sum, row) => sum + row.amount_cents, 0);

  const buckets = new Map();
  for (let time = start.getTime(); time < end.getTime(); time += 24 * 60 * 60 * 1000) {
    const key = dayKey(new Date(time));
    buckets.set(key, { date: key, totalCents: 0 });
  }
  for (const entry of entries) {
    const bucket = buckets.get(dayKey(entry.paid_at));
    if (bucket) bucket.totalCents += entry.amount_cents;
  }

  res.json({
    range,
    totalCents,
    serviceCents,
    planCents,
    entries: entries.length,
    averageCents: entries.length ? Math.round(totalCents / entries.length) : 0,
    cuts: cuts.rows[0].cuts,
    unpaidCuts: cuts.rows[0].unpaid,
    days: [...buckets.values()],
    services: services.rows.map((row) => ({
      name: row.name,
      cuts: row.cuts,
      listedCents: row.listed_cents,
    })),
    recent: entries.slice(0, 12).map((row) => ({
      id: row.id,
      description: row.description,
      amountCents: row.amount_cents,
      paidAt: row.paid_at,
      origin: row.subscription_id ? 'plan' : 'service',
    })),
  });
}));
