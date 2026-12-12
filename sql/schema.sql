-- atelier · tabelas para Postgres (Neon)
-- Cole este arquivo no SQL Editor e execute por completo.
-- Depois execute seed.sql.
-- O banco precisa ser Postgres 14 ou mais recente.

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  email text NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 5 AND 120),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 20),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'client' CHECK (role IN ('client', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('cabelo', 'barba', 'combo')),
  description text NOT NULL DEFAULT '',
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  cuts_included integer NOT NULL CHECK (cuts_included > 0),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS plan_benefits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  plan_id uuid NOT NULL REFERENCES plans (id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'cancelled')),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz
);

-- Uma assinatura em aberto por cliente.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_open
  ON subscriptions (user_id)
  WHERE status IN ('active', 'pending');

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES users (id),
  service_id uuid NOT NULL REFERENCES services (id),
  barber_id uuid REFERENCES users (id),
  subscription_id uuid REFERENCES subscriptions (id),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'cutting', 'done', 'cancelled')),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('pix', 'plan')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'informed', 'paid', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);

-- Uma cadeira: só uma pessoa pode estar com status cutting.
CREATE UNIQUE INDEX IF NOT EXISTS orders_single_cutting
  ON orders (status)
  WHERE status = 'cutting';

CREATE INDEX IF NOT EXISTS orders_client_status ON orders (client_id, status);
CREATE INDEX IF NOT EXISTS orders_queue ON orders (status, created_at);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  order_id uuid REFERENCES orders (id),
  subscription_id uuid REFERENCES subscriptions (id),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  method text NOT NULL DEFAULT 'pix' CHECK (method = 'pix'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'informed', 'paid', 'cancelled')),
  pix_key text,
  pix_payload text,
  description text NOT NULL DEFAULT '',
  informed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_one_target CHECK (
    (order_id IS NOT NULL AND subscription_id IS NULL)
    OR (order_id IS NULL AND subscription_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS payments_paid_at ON payments (paid_at DESC) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS payments_user ON payments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL UNIQUE REFERENCES users (id),
  client_last_read_at timestamptz,
  admin_last_read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users (id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL
);

COMMENT ON TABLE users IS 'Clientes e quem atende. role: client ou admin.';
COMMENT ON TABLE services IS 'Tabela de cortes de cabelo, barba e combo.';
COMMENT ON TABLE plans IS 'Plano mensal e quantos atendimentos ele inclui.';
COMMENT ON TABLE plan_benefits IS 'Benefícios exibidos na oferta do plano.';
COMMENT ON TABLE subscriptions IS 'Adesão de um cliente a um plano. O período vale 30 dias após o Pix.';
COMMENT ON TABLE orders IS 'Pedidos de corte. No máximo um com status cutting.';
COMMENT ON TABLE payments IS 'Pix de um corte avulso ou da mensalidade.';
COMMENT ON TABLE conversations IS 'Uma conversa por cliente.';
COMMENT ON TABLE messages IS 'Mensagens da conversa entre cliente e barbearia.';
COMMENT ON TABLE settings IS 'Chave Pix e dados do recebedor.';
