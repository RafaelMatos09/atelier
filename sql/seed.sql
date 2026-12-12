-- atelier · dados iniciais
-- Senha das duas contas: atelier123
-- Troque a chave Pix na tabela settings ou pela variável PIX_KEY.

INSERT INTO users (id, name, email, phone, password_hash, role) VALUES
  (
    'a3000000-0000-4000-8000-000000000001',
    'Marina Alves',
    'admin@atelier.local',
    NULL,
    '$2b$10$qaz3cAZdyO5xHTTofnqhtu3AwAyzcPadCgmS9I/Rd7G2DdQMVWOLq',
    'admin'
  ),
  (
    'a3000000-0000-4000-8000-000000000002',
    'Rafael Costa',
    'cliente@atelier.local',
    '11988880000',
    '$2b$10$qaz3cAZdyO5xHTTofnqhtu3AwAyzcPadCgmS9I/Rd7G2DdQMVWOLq',
    'client'
  )
ON CONFLICT (email) DO NOTHING;

INSERT INTO services (id, name, category, description, duration_minutes, price_cents, sort_order) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'Corte curto', 'cabelo', 'Tesoura ou máquina, perto da cabeça.', 40, 6000, 1),
  ('a1000000-0000-4000-8000-000000000002', 'Corte médio', 'cabelo', 'Acabamento na tesoura.', 45, 7000, 2),
  ('a1000000-0000-4000-8000-000000000003', 'Corte longo', 'cabelo', 'Peso e pontas.', 55, 8500, 3),
  ('a1000000-0000-4000-8000-000000000004', 'Barba', 'barba', 'Navalha e toalha quente.', 30, 4500, 4),
  ('a1000000-0000-4000-8000-000000000005', 'Barba desenhada', 'barba', 'Contorno marcado.', 40, 5500, 5),
  ('a1000000-0000-4000-8000-000000000006', 'Corte e barba', 'combo', 'Os dois, no mesmo horário.', 75, 10500, 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO plans (id, name, description, price_cents, cuts_included) VALUES
  (
    'a2000000-0000-4000-8000-000000000001',
    'Mensal',
    'Quatro visitas no mês, com encaixe antes da fila avulsa.',
    18000,
    4
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO plan_benefits (id, plan_id, label, sort_order) VALUES
  ('a2000000-0000-4000-8000-000000000011', 'a2000000-0000-4000-8000-000000000001', 'Quatro atendimentos, de cabelo ou barba', 1),
  ('a2000000-0000-4000-8000-000000000012', 'a2000000-0000-4000-8000-000000000001', 'Encaixe antes da fila avulsa', 2),
  ('a2000000-0000-4000-8000-000000000013', 'a2000000-0000-4000-8000-000000000001', 'Finalização com produto da casa', 3),
  ('a2000000-0000-4000-8000-000000000014', 'a2000000-0000-4000-8000-000000000001', 'Toalha quente em todos os atendimentos', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO settings (key, value) VALUES
  ('pix_key', 'atelier@barbearia.com'),
  ('pix_merchant', 'ATELIER'),
  ('pix_city', 'SAO PAULO')
ON CONFLICT (key) DO NOTHING;

INSERT INTO conversations (id, client_id) VALUES
  ('a3000000-0000-4000-8000-000000000010', 'a3000000-0000-4000-8000-000000000002')
ON CONFLICT (client_id) DO NOTHING;
