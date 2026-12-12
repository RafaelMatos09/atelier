export const ORDER_FROM = `
  FROM orders o
  JOIN users u ON u.id = o.client_id
  JOIN services s ON s.id = o.service_id
  LEFT JOIN conversations c ON c.client_id = o.client_id
  LEFT JOIN LATERAL (
    SELECT p.id
    FROM payments p
    WHERE p.order_id = o.id AND p.status <> 'cancelled'
    ORDER BY p.created_at DESC
    LIMIT 1
  ) pay ON true
`;

export const ORDER_COLUMNS = `
  o.id,
  o.client_id,
  u.name AS client_name,
  u.phone,
  s.name AS service_name,
  s.category,
  o.status,
  o.price_cents,
  o.payment_method,
  o.payment_status,
  o.created_at,
  o.started_at,
  o.finished_at,
  c.id AS conversation_id,
  pay.id AS payment_id
`;

export function mapOrder(row, position = null) {
  return {
    id: row.id,
    clientId: row.client_id,
    clientName: row.client_name,
    phone: row.phone,
    serviceName: row.service_name,
    category: row.category,
    status: row.status,
    priceCents: row.price_cents,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentId: row.payment_id,
    conversationId: row.conversation_id,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    position,
  };
}
