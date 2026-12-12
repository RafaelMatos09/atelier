import { Router } from 'express';
import { query, transaction } from '../db.js';
import { fail, uuid, wrap } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { listPlans } from '../plans.js';
import { subscriptionFor } from '../subscriptions.js';

export const paymentsRouter = Router();

paymentsRouter.get('/:id', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pagamento');
  const { rows } = await query(
    `SELECT pay.id, pay.user_id, pay.order_id, pay.subscription_id, pay.amount_cents,
            pay.method, pay.status, pay.pix_key, pay.pix_payload, pay.description,
            pay.informed_at, pay.paid_at,
            o.status AS order_status, o.payment_status AS order_payment_status,
            s.name AS service_name,
            pl.name AS plan_name, pl.cuts_included
     FROM payments pay
     LEFT JOIN orders o ON o.id = pay.order_id
     LEFT JOIN services s ON s.id = o.service_id
     LEFT JOIN subscriptions sub ON sub.id = pay.subscription_id
     LEFT JOIN plans pl ON pl.id = sub.plan_id
     WHERE pay.id = $1`,
    [id],
  );
  const payment = rows[0];
  if (!payment || (payment.user_id !== req.user.id && req.user.role !== 'admin')) {
    throw fail(404, 'Pagamento não encontrado.');
  }

  let offer = null;
  if (payment.order_id && req.user.role === 'client' && payment.status !== 'paid') {
    const subscription = await subscriptionFor(req.user.id);
    if (!subscription) {
      const plans = await listPlans();
      offer = plans[0] || null;
    }
  }

  res.json({
    id: payment.id,
    amountCents: payment.amount_cents,
    method: payment.method,
    status: payment.status,
    pixKey: payment.pix_key,
    pixPayload: payment.pix_payload,
    description: payment.description,
    informedAt: payment.informed_at,
    paidAt: payment.paid_at,
    kind: payment.subscription_id ? 'subscription' : 'order',
    order: payment.order_id
      ? {
          id: payment.order_id,
          serviceName: payment.service_name,
          status: payment.order_status,
          paymentStatus: payment.order_payment_status,
        }
      : null,
    plan: payment.subscription_id
      ? { name: payment.plan_name, cutsIncluded: payment.cuts_included }
      : null,
    offer,
  });
}));

paymentsRouter.post('/:id/inform', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pagamento');
  await transaction(async (client) => {
    const { rows } = await client.query(
      'SELECT id, user_id, order_id, status FROM payments WHERE id = $1 FOR UPDATE',
      [id],
    );
    const payment = rows[0];
    if (!payment || payment.user_id !== req.user.id) throw fail(404, 'Pagamento não encontrado.');
    if (payment.status === 'paid' || payment.status === 'informed') return;
    if (payment.status !== 'pending') throw fail(409, 'Esse pagamento não está mais em aberto.');
    await client.query(
      `UPDATE payments SET status = 'informed', informed_at = now() WHERE id = $1`,
      [id],
    );
    if (payment.order_id) {
      await client.query(
        `UPDATE orders SET payment_status = 'informed'
         WHERE id = $1 AND payment_status = 'pending'`,
        [payment.order_id],
      );
    }
  });
  res.json({ ok: true });
}));

paymentsRouter.post('/:id/confirm', requireAuth, requireAdmin, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pagamento');
  await transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, order_id, subscription_id, status
       FROM payments WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const payment = rows[0];
    if (!payment) throw fail(404, 'Pagamento não encontrado.');
    if (payment.status === 'paid') return;
    if (payment.status === 'cancelled') throw fail(409, 'Esse pagamento foi cancelado.');
    await client.query(
      `UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1`,
      [id],
    );
    if (payment.order_id) {
      await client.query(
        `UPDATE orders SET payment_status = 'paid' WHERE id = $1`,
        [payment.order_id],
      );
    }
    if (payment.subscription_id) {
      await client.query(
        `UPDATE subscriptions
         SET status = 'active',
             current_period_start = now(),
             current_period_end = now() + interval '30 days',
             cancel_at_period_end = false
         WHERE id = $1`,
        [payment.subscription_id],
      );
    }
  });
  res.json({ ok: true });
}));
