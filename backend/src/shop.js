import { query } from './db.js';

export async function shopPix() {
  const { rows } = await query('SELECT key, value FROM settings');
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    pixKey: process.env.PIX_KEY || map.pix_key || '',
    merchant: process.env.PIX_MERCHANT || map.pix_merchant || 'ATELIER',
    city: process.env.PIX_CITY || map.pix_city || 'SAO PAULO',
  };
}
