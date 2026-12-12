import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const sqlDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sql');

let mode = 'pg';
let pool;
let pglite;
let depth = 0;
let tail = Promise.resolve();

function exclusive(fn) {
  if (depth > 0) return Promise.resolve().then(fn);
  const run = tail.then(() => {
    depth += 1;
    return Promise.resolve()
      .then(fn)
      .finally(() => {
        depth -= 1;
      });
  });
  tail = run.then(
    () => {},
    () => {},
  );
  return run;
}

export function query(text, params = []) {
  if (mode === 'pg') return pool.query(text, params);
  return exclusive(() => pglite.query(text, params));
}

export function transaction(fn) {
  if (mode === 'pg') {
    return (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // a conexão já pode ter caído junto com a transação
        }
        throw error;
      } finally {
        client.release();
      }
    })();
  }

  return exclusive(async () => {
    await pglite.exec('BEGIN');
    try {
      const result = await fn(pglite);
      await pglite.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        await pglite.exec('ROLLBACK');
      } catch {
        // ignora falha ao desfazer
      }
      throw error;
    }
  });
}

function sqlStatements(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((part) => part.trim())
    .filter((part) => part && !part.split('\n').every((line) => {
      const trimmed = line.trim();
      return !trimmed || trimmed.startsWith('--');
    }));
}

async function runFile(runner, name) {
  const sql = fs.readFileSync(path.join(sqlDir, name), 'utf8');
  for (const statement of sqlStatements(sql)) {
    await runner.query(statement);
  }
}

async function migrate() {
  await runFile({ query }, 'schema.sql');
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM users');
  if (rows[0].n === 0) {
    await transaction(async (client) => {
      await runFile(client, 'seed.sql');
    });
    console.log('Banco vazio: tabelas criadas e dados iniciais inseridos.');
    return;
  }
  console.log('Tabelas já existentes.');
}

export async function initDb() {
  if (process.env.DATABASE_URL) {
    mode = 'pg';
    const url = process.env.DATABASE_URL;
    const local = process.env.DATABASE_SSL === 'false' || /localhost|127\.0\.0\.1/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      ssl: local ? false : { rejectUnauthorized: false },
    });
    try {
      await pool.query('SELECT 1');
    } catch (error) {
      console.error('Não conectou ao Postgres. Confira a DATABASE_URL.');
      console.error(error.message);
      process.exit(1);
    }
    console.log('Conectado ao Postgres.');
  } else {
    mode = 'pglite';
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.data');
    pglite = new PGlite(dir);
    await pglite.query('SELECT 1');
    console.log('Sem DATABASE_URL. Usando Postgres local em backend/.data.');
    console.log('Para o Neon, copie backend/.env.example para backend/.env e cole a connection string.');
  }

  await migrate();
}
