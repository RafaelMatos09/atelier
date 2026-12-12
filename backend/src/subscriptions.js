import { query } from './db.js';

export async function expireSubscriptions(db, userId) {
  await db.query(
    `UPDATE subscriptions
     SET status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now())
     WHERE user_id = $1 AND status = 'active' AND current_period_end <= now()`,
    [userId],
  );
}

export async function loadSubscription(db, userId) {
  const { rows } = await db.query(
    `SELECT s.id,
            s.current_period_end,
            s.cancel_at_period_end,
            p.name AS plan_name,
            p.cuts_included
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1 AND s.status = 'active' AND s.current_period_end > now()
     ORDER BY s.current_period_end DESC
     LIMIT 1`,
    [userId],
  );
  const sub = rows[0];
  if (!sub) return null;

  const used = await db.query(
    `SELECT COUNT(*)::int AS n
     FROM orders
     WHERE subscription_id = $1 AND payment_method = 'plan' AND status <> 'cancelled'`,
    [sub.id],
  );
  const cutsUsed = used.rows[0].n;
  return {
    id: sub.id,
    planName: sub.plan_name,
    cutsIncluded: sub.cuts_included,
    cutsUsed,
    cutsLeft: Math.max(0, sub.cuts_included - cutsUsed),
    periodEnd: sub.current_period_end,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  };
}

export async function subscriptionFor(userId) {
  await expireSubscriptions({ query }, userId);
  return loadSubscription({ query }, userId);
}
