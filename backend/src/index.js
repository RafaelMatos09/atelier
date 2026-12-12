import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { initDb } from './db.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter } from './routes/catalog.js';
import { ordersRouter } from './routes/orders.js';
import { paymentsRouter } from './routes/payments.js';
import { chatRouter } from './routes/chat.js';
import { billingRouter } from './routes/billing.js';

dotenv.config();

if (process.env.DATABASE_URL && !process.env.JWT_SECRET) {
  console.error('Defina JWT_SECRET antes de usar o banco remoto.');
  process.exit(1);
}

await initDb();

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/billing', billingRouter);
app.use('/api', catalogRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Não encontrado.' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Dados inválidos.' });
  }
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  return res.status(500).json({ error: 'Não foi possível concluir agora.' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`atelier api em http://localhost:${port}`);
});
