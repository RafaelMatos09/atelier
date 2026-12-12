export function brl(cents) {
  return (Number(cents) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function hm(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

export function longDay(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    timeZone: 'America/Sao_Paulo',
  });
}

export function paymentText(order) {
  if (order.paymentMethod === 'plan') return 'Plano';
  if (order.paymentStatus === 'pending') return 'Pix pendente';
  if (order.paymentStatus === 'informed') return 'Pix informado';
  if (order.paymentStatus === 'paid') return 'Pago';
  if (order.paymentStatus === 'cancelled') return 'Cancelado';
  return '';
}

export function waitingText(count) {
  if (count === 0) return 'Ninguém na espera.';
  if (count === 1) return '1 pessoa na espera.';
  return `${count} pessoas na espera.`;
}

export function firstName(name) {
  return String(name || '').split(' ')[0];
}
