import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, transaction } from '../db.js';
import { fail, wrap } from '../http.js';
import { requireAuth, signUser } from '../auth.js';
import { sessionFor } from '../session.js';

export const authRouter = Router();

function readEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw fail(400, 'Informe um e-mail válido.');
  }
  return email;
}

function readPassword(value) {
  const password = String(value || '');
  if (password.length < 6 || password.length > 72) {
    throw fail(400, 'A senha precisa ter pelo menos 6 caracteres.');
  }
  return password;
}

authRouter.post('/register', wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw fail(400, 'Informe seu nome.');
  const email = readEmail(req.body?.email);
  const password = readPassword(req.body?.password);
  const phoneRaw = String(req.body?.phone || '').trim();
  if (phoneRaw.length > 20) throw fail(400, 'Telefone longo demais.');
  const phone = phoneRaw || null;
  const passwordHash = await bcrypt.hash(password, 10);

  let userId;
  try {
    userId = await transaction(async (client) => {
      const created = await client.query(
        `INSERT INTO users (name, email, phone, password_hash, role)
         VALUES ($1, $2, $3, $4, 'client')
         RETURNING id`,
        [name, email, phone, passwordHash],
      );
      const id = created.rows[0].id;
      await client.query(
        'INSERT INTO conversations (client_id) VALUES ($1)',
        [id],
      );
      return id;
    });
  } catch (error) {
    if (error.code === '23505') throw fail(409, 'Este e-mail já está cadastrado.');
    throw error;
  }

  const user = await sessionFor(userId);
  res.status(201).json({ token: signUser(user), user });
}));

authRouter.post('/login', wrap(async (req, res) => {
  const email = readEmail(req.body?.email);
  const password = String(req.body?.password || '');
  const { rows } = await query(
    'SELECT id, password_hash FROM users WHERE email = $1',
    [email],
  );
  const found = rows[0];
  const matches = found ? await bcrypt.compare(password, found.password_hash) : false;
  if (!matches) throw fail(401, 'E-mail ou senha não conferem.');

  const user = await sessionFor(found.id);
  res.json({ token: signUser(user), user });
}));

authRouter.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await sessionFor(req.user.id);
  if (!user) throw fail(401, 'Entre para continuar.');
  res.json({ user });
}));
