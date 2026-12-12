function ascii(value, max) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, max);
}

function field(id, value) {
  const text = String(value);
  return `${id}${String(text.length).padStart(2, '0')}${text}`;
}

function crc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff;
      else crc = (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function pixCopyPaste({ key, merchant, city, amountCents, txid }) {
  const pixKey = String(key || '').trim();
  if (!pixKey || !/^[\x20-\x7E]+$/.test(pixKey)) return null;

  const name = ascii(merchant, 25) || 'ATELIER';
  const town = ascii(city, 15) || 'SAO PAULO';
  const amount = (Number(amountCents) / 100).toFixed(2);
  const reference = String(txid || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 25) || 'ATELIER';
  const account = field('00', 'br.gov.bcb.pix') + field('01', pixKey);

  let body = '';
  body += field('00', '01');
  body += field('01', '12');
  body += field('26', account);
  body += field('52', '0000');
  body += field('53', '986');
  body += field('54', amount);
  body += field('58', 'BR');
  body += field('59', name);
  body += field('60', town);
  body += field('62', field('05', reference));
  body += '6304';
  return body + crc16(body);
}
