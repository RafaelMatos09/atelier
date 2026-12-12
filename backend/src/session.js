import { query } from './db.js';
import { subscriptionFor } from './subscriptions.js';

export async function sessionFor(userId) {
  const { rows } = await query(
    'SELECT id, name, email, phone, role FROM users WHERE id = $1',
    [userId],
  );
  const user = rows[0];
  if (!user) return null;

  let subscription = null;
  let pendingPlan = null;
  if (user.role === 'client') {
    subscription = await subscriptionFor(user.id);
    const pending = await query(
      `SELECT pay.id AS payment_id, p.name AS plan_name
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       JOIN payments pay ON pay.subscription_id = s.id
       WHERE s.user_id = $1
         AND s.status = 'pending'
         AND pay.status IN ('pending', 'informed')
       ORDER BY pay.created_at DESC
       LIMIT 1`,
      [user.id],
    );
    if (pending.rows[0]) {
      pendingPlan = {
        paymentId: pending.rows[0].payment_id,
        planName: pending.rows[0].plan_name,
      };
    }
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    subscription,
    pendingPlan,
  };
}
