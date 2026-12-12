import { Router } from 'express';
import { query, transaction } from '../db.js';
import { fail, uuid, wrap } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { expireSubscriptions } from '../subscriptions.js';
import { pixCopyPaste } from '../pix.js';
import { shopPix } from '../shop.js';
import { saoPauloDayStart } from '../time.js';
import { ORDER_COLUMNS, ORDER_FROM, mapOrder } from '../ordersView.js';

export const ordersRouter = Router();

function chairConflict(error) {
  return error.code === '23505' && /orders_single_cutting|cutting/i.test(`${error.constraint || ''} ${error.message || ''}`);
}

async function lockPlan(client, userId, ignoreOrderId = null) {
  await expireSubscriptions(client, userId);
  const locked = await client.query(
    `SELECT s.id, p.cuts_included
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1 AND s.status = 'active' AND s.current_period_end > now()
     FOR UPDATE OF s`,
    [userId],
  );
  const sub = locked.rows[0];
  if (!sub) throw fail(409, 'Você não tem um plano ativo.');
  const used = await client.query(
    `SELECT COUNT(*)::int AS n
     FROM orders
     WHERE subscription_id = $1
       AND payment_method = 'plan'
       AND status <> 'cancelled'
       AND ($2::uuid IS NULL OR id <> $2)`,
    [sub.id, ignoreOrderId],
  );
  if (used.rows[0].n >= sub.cuts_included) {
    throw fail(409, 'Seus atendimentos do plano acabaram neste período.');
  }
  return sub.id;
}

ordersRouter.get('/mine', requireAuth, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     ${ORDER_FROM}
     WHERE o.client_id = $1
       AND o.status IN ('waiting', 'cutting', 'done')
     ORDER BY o.created_at DESC
     LIMIT 8`,
    [req.user.id],
  );

  const openRow = rows.find((row) => row.status === 'waiting' || row.status === 'cutting');
  let position = null;
  if (openRow?.status === 'waiting') {
    const ranked = await query(
      `WITH ranked AS (
         SELECT id,
                row_number() OVER (
                  ORDER BY CASE WHEN payment_method = 'plan' THEN 0 ELSE 1 END,
                           created_at
                ) AS position
         FROM orders
         WHERE status = 'waiting'
       )
       SELECT position FROM ranked WHERE id = $1`,
      [openRow.id],
    );
    position = ranked.rows[0] ? Number(ranked.rows[0].position) : null;
  }

  const open = openRow ? mapOrder(openRow, position) : null;
  const recent = rows
    .filter((row) => row.status === 'done')
    .slice(0, 3)
    .map((row) => mapOrder(row));

  res.json({ open, recent });
}));

ordersRouter.get('/', requireAuth, requireAdmin, wrap(async (req, res) => {
  const start = saoPauloDayStart(0);
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     ${ORDER_FROM}
     WHERE o.status IN ('waiting', 'cutting')
        OR (o.status = 'done' AND o.finished_at >= $1)
     ORDER BY
       CASE o.status WHEN 'cutting' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END,
       CASE WHEN o.payment_method = 'plan' THEN 0 ELSE 1 END,
       o.created_at ASC`,
    [start],
  );
  const mapped = rows.map((row) => mapOrder(row));
  res.json({
    cutting: mapped.find((order) => order.status === 'cutting') || null,
    waiting: mapped.filter((order) => order.status === 'waiting'),
    doneToday: mapped
      .filter((order) => order.status === 'done')
      .sort((a, b) => new Date(b.finishedAt) - new Date(a.finishedAt)),
  });
}));

ordersRouter.post('/', requireAuth, wrap(async (req, res) => {
  if (req.user.role !== 'client') throw fail(403, 'A fila é para clientes.');
  const serviceId = uuid(req.body?.serviceId, 'Serviço');
  const usePlan = Boolean(req.body?.usePlan);
  const shop = await shopPix();

  const result = await transaction(async (client) => {
    const open = await client.query(
      `SELECT id FROM orders
       WHERE client_id = $1 AND status IN ('waiting', 'cutting')
       FOR UPDATE`,
      [req.user.id],
    );
    if (open.rows[0]) throw fail(409, 'Você já tem um atendimento em aberto.');

    const services = await client.query(
      'SELECT id, name, price_cents, active FROM services WHERE id = $1',
      [serviceId],
    );
    const item = services.rows[0];
    if (!item || !item.active) throw fail(404, 'Esse corte não está na tabela.');

    await client.query(
      `INSERT INTO conversations (client_id) VALUES ($1)
       ON CONFLICT (client_id) DO NOTHING`,
      [req.user.id],
    );

    let paymentMethod = 'pix';
    let paymentStatus = 'pending';
    let subscriptionId = null;
    if (usePlan) {
      subscriptionId = await lockPlan(client, req.user.id);
      paymentMethod = 'plan';
      paymentStatus = 'paid';
    }

    const inserted = await client.query(
      `INSERT INTO orders (
         client_id, service_id, price_cents, payment_method, payment_status, subscription_id
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [req.user.id, item.id, item.price_cents, paymentMethod, paymentStatus, subscriptionId],
    );
    const orderId = inserted.rows[0].id;
    let paymentId = null;

    if (paymentMethod === 'pix') {
      const payment = await client.query(
        `INSERT INTO payments (
           user_id, order_id, amount_cents, method, status, pix_key, pix_payload, description
         ) VALUES ($1, $2, $3, 'pix', 'pending', $4, $5, $6)
         RETURNING id`,
        [
          req.user.id,
          orderId,
          item.price_cents,
          shop.pixKey,
          pixCopyPaste({
            key: shop.pixKey,
            merchant: shop.merchant,
            city: shop.city,
            amountCents: item.price_cents,
            txid: orderId.replace(/-/g, '').slice(0, 25),
          }),
          item.name,
        ],
      );
      paymentId = payment.rows[0].id;
    }

    return { orderId, paymentId, paymentMethod };
  });

  res.status(201).json(result);
}));

ordersRouter.post('/:id/cutting', requireAuth, requireAdmin, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pedido');
  try {
    const { rows } = await query(
      `UPDATE orders
       SET status = 'cutting', barber_id = $2, started_at = now()
       WHERE id = $1 AND status = 'waiting'
       RETURNING id`,
      [id, req.user.id],
    );
    if (!rows[0]) throw fail(409, 'Esse pedido não está mais na espera.');
    res.json({ ok: true });
  } catch (error) {
    if (chairConflict(error)) {
      throw fail(409, 'Já existe alguém na cadeira. Libere antes de chamar o próximo.');
    }
    throw error;
  }
}));

ordersRouter.post('/:id/cancel', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pedido');
  await transaction(async (client) => {
    const { rows } = await client.query(
      'SELECT id, client_id, status FROM orders WHERE id = $1 FOR UPDATE',
      [id],
    );
    const order = rows[0];
    if (!order || (order.client_id !== req.user.id && req.user.role !== 'admin')) {
      throw fail(404, 'Pedido não encontrado.');
    }
    if (order.status !== 'waiting') throw fail(409, 'Só dá para sair da fila antes do corte.');
    await client.query(
      `UPDATE orders SET status = 'cancelled', finished_at = now() WHERE id = $1`,
      [id],
    );
    await client.query(
      `UPDATE payments SET status = 'cancelled'
       WHERE order_id = $1 AND status IN ('pending', 'informed')`,
      [id],
    );
  });
  res.json({ ok: true });
}));

ordersRouter.post('/:id/use-plan', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Pedido');
  await transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, client_id, status, payment_method, payment_status
       FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const order = rows[0];
    if (!order || order.client_id !== req.user.id) throw fail(404, 'Pedido não encontrado.');
    if (!['waiting', 'cutting'].includes(order.status)) {
      throw fail(409, 'Esse atendimento já foi encerrado.');
    }
    if (order.payment_method === 'plan' && order.payment_status === 'paid') return;
    if (order.payment_status === 'paid') throw fail(409, 'Este atendimento já foi pago.');

    const subscriptionId = await lockPlan(client, req.user.id, id);
    await client.query(
      `UPDATE payments SET status = 'cancelled'
       WHERE order_id = $1 AND status IN ('pending', 'informed')`,
      [id],
    );
    await client.query(
      `UPDATE orders
       SET payment_method = 'plan', payment_status = 'paid', subscription_id = $2
       WHERE id = $1`,
      [id, subscriptionId],
    );
  });
  res.json({ ok: true });
}));
