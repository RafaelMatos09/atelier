import jwt from 'jsonwebtoken';

function secret() {
  return process.env.JWT_SECRET || 'atelier-dev-only';
}

export function signUser(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, name: user.name },
    secret(),
    { expiresIn: '7d' },
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Entre para continuar.' });
  try {
    const payload = jwt.verify(token, secret());
    req.user = { id: payload.sub, role: payload.role, name: payload.name };
    return next();
  } catch {
    return res.status(401).json({ error: 'Sua sessão expirou. Entre de novo.' });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Só quem atende pode fazer isso.' });
  }
  return next();
}
