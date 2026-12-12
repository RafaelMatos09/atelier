export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function wrap(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function uuid(value, label = 'Identificador') {
  const id = String(value || '');
  if (!UUID.test(id)) throw fail(400, `${label} inválido.`);
  return id;
}
