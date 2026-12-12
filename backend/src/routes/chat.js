import { Router } from 'express';
import { query } from '../db.js';
import { fail, uuid, wrap } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';

export const chatRouter = Router();

async function assertAccess(conversationId, reader) {
  const { rows } = await query(
    'SELECT id, client_id FROM conversations WHERE id = $1',
    [conversationId],
  );
  const conversation = rows[0];
  if (!conversation) return null;
  if (reader.role !== 'admin' && conversation.client_id !== reader.id) return null;
  return conversation;
}

async function loadThread(conversationId, reader) {
  const conversation = await assertAccess(conversationId, reader);
  if (!conversation) return null;

  const found = await query(
    `SELECT u.name AS client_name
     FROM conversations c
     JOIN users u ON u.id = c.client_id
     WHERE c.id = $1`,
    [conversationId],
  );
  const messages = await query(
    `SELECT id, sender_id, sender_name, body, created_at
     FROM (
       SELECT m.id, m.sender_id, u.name AS sender_name, m.body, m.created_at
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at DESC
       LIMIT 200
     ) recent
     ORDER BY created_at ASC`,
    [conversationId],
  );

  const column = reader.role === 'admin' ? 'admin_last_read_at' : 'client_last_read_at';
  await query(`UPDATE conversations SET ${column} = now() WHERE id = $1`, [conversationId]);

  return {
    id: conversationId,
    clientId: conversation.client_id,
    clientName: found.rows[0]?.client_name || '',
    messages: messages.rows.map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      body: row.body,
      createdAt: row.created_at,
    })),
  };
}

chatRouter.get('/', requireAuth, requireAdmin, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.client_id, u.name AS client_name,
            last_msg.body AS last_body,
            last_msg.created_at AS last_at,
            (
              SELECT COUNT(*)::int
              FROM messages m
              WHERE m.conversation_id = c.id
                AND m.sender_id = c.client_id
                AND m.created_at > COALESCE(c.admin_last_read_at, 'epoch')
            ) AS unread
     FROM conversations c
     JOIN users u ON u.id = c.client_id
     LEFT JOIN LATERAL (
       SELECT body, created_at
       FROM messages m
       WHERE m.conversation_id = c.id
       ORDER BY created_at DESC
       LIMIT 1
     ) last_msg ON true
     WHERE last_msg.body IS NOT NULL
        OR EXISTS (
          SELECT 1 FROM orders o
          WHERE o.client_id = c.client_id AND o.status IN ('waiting', 'cutting')
        )
     ORDER BY last_msg.created_at DESC NULLS LAST, u.name`,
  );

  res.json({
    conversations: rows.map((row) => ({
      id: row.id,
      clientId: row.client_id,
      clientName: row.client_name,
      lastBody: row.last_body,
      lastAt: row.last_at,
      unread: row.unread,
    })),
  });
}));

chatRouter.post('/open', requireAuth, requireAdmin, wrap(async (req, res) => {
  const clientId = uuid(req.body?.clientId, 'Cliente');
  const user = await query(
    `SELECT id FROM users WHERE id = $1 AND role = 'client'`,
    [clientId],
  );
  if (!user.rows[0]) throw fail(404, 'Cliente não encontrado.');
  const { rows } = await query(
    `INSERT INTO conversations (client_id) VALUES ($1)
     ON CONFLICT (client_id) DO UPDATE SET client_id = EXCLUDED.client_id
     RETURNING id`,
    [clientId],
  );
  res.json({ conversationId: rows[0].id });
}));

chatRouter.get('/mine', requireAuth, wrap(async (req, res) => {
  if (req.user.role !== 'client') throw fail(403, 'A conversa do cliente fica na tela inicial.');
  const { rows } = await query(
    `INSERT INTO conversations (client_id) VALUES ($1)
     ON CONFLICT (client_id) DO UPDATE SET client_id = EXCLUDED.client_id
     RETURNING id`,
    [req.user.id],
  );
  const thread = await loadThread(rows[0].id, req.user);
  res.json(thread);
}));

chatRouter.get('/:id/messages', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Conversa');
  const thread = await loadThread(id, req.user);
  if (!thread) throw fail(404, 'Conversa não encontrada.');
  res.json(thread);
}));

chatRouter.post('/:id/messages', requireAuth, wrap(async (req, res) => {
  const id = uuid(req.params.id, 'Conversa');
  const body = String(req.body?.body || '').trim();
  if (!body) throw fail(400, 'Escreva uma mensagem.');
  if (body.length > 500) throw fail(400, 'A mensagem pode ter até 500 caracteres.');

  const conversation = await assertAccess(id, req.user);
  if (!conversation) throw fail(404, 'Conversa não encontrada.');

  const inserted = await query(
    `INSERT INTO messages (conversation_id, sender_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, body, created_at`,
    [id, req.user.id, body],
  );
  const row = inserted.rows[0];
  res.status(201).json({
    id: row.id,
    senderId: req.user.id,
    senderName: req.user.name,
    body: row.body,
    createdAt: row.created_at,
  });
}));
