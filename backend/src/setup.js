import dotenv from 'dotenv';
import { initDb } from './db.js';

dotenv.config();

if (process.env.DATABASE_URL && !process.env.JWT_SECRET) {
  console.error('Defina JWT_SECRET antes de usar o banco remoto.');
  process.exit(1);
}

await initDb();
process.exit(0);
