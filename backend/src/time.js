const ZONE = 'America/Sao_Paulo';

export function saoPauloDayStart(offsetDays = 0) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: ZONE });
  const [year, month, day] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + offsetDays, 3, 0, 0));
}

export function rangeBounds(preset) {
  if (preset === 'today') return { start: saoPauloDayStart(0), end: saoPauloDayStart(1) };
  if (preset === 'week') return { start: saoPauloDayStart(-6), end: saoPauloDayStart(1) };
  return { start: saoPauloDayStart(-29), end: saoPauloDayStart(1) };
}

export function dayKey(value) {
  return new Date(value).toLocaleDateString('en-CA', { timeZone: ZONE });
}
