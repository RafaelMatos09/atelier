import { Router } from 'express';
import { query, transaction } from '../db.js';
import { fail, uuid, wrap } from '../http.js';
import { requireAuth } from '../auth.js';
import { listPlans } from '../plans.js';
import { expireSubscriptions } from '../subscriptions.js';
import { pixCopyPaste } from '../pix.js';
import { shopPix } from '../shop.js';

export const catalogRouter = Router();

catalogRouter.get('/services', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, category, description, duration_minutes, price_cents
     FROM services
     WHERE active
     ORDER BY sort_order, name`,
  );
  res.json({
    services: rows.map((service) => ({
      id: service.id,
      name: service.name,
      category: service.category,
      description: service.description,
      durationMinutes: service.duration_minutes,
      priceCents: service.price_cents,
    })),
  });
}));

catalogRouter.get('/plans', wrap(async (req, res) => {
  res.json({ plans: await listPlans() });
}));

catalogRouter.get('/chair', wrap(async (req, res) => {
  const current = await query(
    `SELECT split_part(u.name, ' ', 1) AS first_name,
            s.name AS service_name,
            o.started_at
     FROM orders o
     JOIN users u ON u.id = o.client_id
     JOIN services s ON s.id = o.service_id
     WHERE o.status = 'cutting'
     LIMIT 1`,
  );
  const waiting = await query(
    `SELECT COUNT(*)::int AS n FROM orders WHERE status = 'waiting'`,
  );
  const row = current.rows[0];
  res.json({
    state: row ? 'busy' : 'free',
    current: row
      ? {
          firstName: row.first_name,
          serviceName: row.service_name,
          startedAt: row.started_at,
        }
      : null,
    waiting: waiting.rows[0].n,
  });
}));

catalogRouter.post('/chair/release', requireAuth, wrap(async (req, res) => {
  if (req.user.role !== 'admin') throw fail(403, 'Só quem atende pode fazer isso.');
  const { rows } = await query(
    `UPDATE orders
     SET status = 'done', finished_at = now()
     WHERE status = 'cutting'
     RETURNING id`,
  );
  if (!rows[0]) throw fail(409, 'A cadeira já está livre.');
  res.json({ ok: true });
}));

catalogRouter.post('/subscriptions', requireAuth, wrap(async (req, res) => {
  if (req.user.role !== 'client') throw fail(403, 'O plano é para clientes.');
  const planId = req.body?.planId ? uuid(req.body.planId, 'Plano') : null;
  const shop = await shopPix();

  let result;
  try {
    result = await transaction(async (client) => {
      await expireSubscriptions(client, req.user.id);
      const existing = await client.query(
        `SELECT s.id, s.status, pay.id AS payment_id
         FROM subscriptions s
         LEFT JOIN payments pay ON pay.subscription_id = s.id AND pay.status IN ('pending', 'informed')
         WHERE s.user_id = $1 AND s.status IN ('active', 'pending')
         ORDER BY s.started_at DESC
         LIMIT 1
         FOR UPDATE OF s`,
        [req.user.id],
      );
      const current = existing.rows[0];
      if (current?.status === 'active') throw fail(409, 'Você já tem um plano neste período.');
      if (current?.status === 'pending' && current.payment_id) {
        return { paymentId: current.payment_id, already: true };
      }

      const plans = await client.query(
        `SELECT id, name, price_cents
         FROM plans
         WHERE active AND ($1::uuid IS NULL OR id = $1)
         ORDER BY price_cents
         LIMIT 1`,
        [planId],
      );
      const plan = plans.rows[0];
      if (!plan) throw fail(404, 'Plano não encontrado.');

      const sub = await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, status)
         VALUES ($1, $2, 'pending')
         RETURNING id`,
        [req.user.id, plan.id],
      );
      const subscriptionId = sub.rows[0].id;
      const payload = pixCopyPaste({
        key: shop.pixKey,
        merchant: shop.merchant,
        city: shop.city,
        amountCents: plan.price_cents,
        txid: subscriptionId.replace(/-/g, '').slice(0, 25),
      });
      const payment = await client.query(
        `INSERT INTO payments (
           user_id, subscription_id, amount_cents, method, status, pix_key, pix_payload, description
         ) VALUES ($1, $2, $3, 'pix', 'pending', $4, $5, $6)
         RETURNING id`,
        [req.user.id, subscriptionId, plan.price_cents, shop.pixKey, payload, `Plano ${plan.name}`],
      );
      return { paymentId: payment.rows[0].id, already: false };
    });
  } catch (error) {
    if (error.code === '23505' && /subscriptions_one_open/.test(error.constraint || '')) {
      throw fail(409, 'Você já tem um plano neste período.');
    }
    throw error;
  }

  res.status(result.already ? 200 : 201).json(result);
}));

catalogRouter.post('/subscriptions/cancel', requireAuth, wrap(async (req, res) => {
  const { rows } = await query(
    `UPDATE subscriptions
     SET cancel_at_period_end = true
     WHERE user_id = $1 AND status = 'active' AND current_period_end > now()
     RETURNING id`,
    [req.user.id],
  );
  if (!rows[0]) throw fail(404, 'Não há um plano ativo.');
  res.json({ ok: true });
}));
