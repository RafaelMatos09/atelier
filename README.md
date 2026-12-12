# atelier

Barbearia com tabela de cortes, fila de uma cadeira, conversa com o cliente, Pix e plano mensal. O visual fica quieto de propósito. O frontend é React com Tailwind. A API é Node.js. O banco é Postgres, pensado para o [Neon](https://neon.tech).

## Telas

- **Cliente:** tabela de cabelo e barba, se a cadeira está livre ou ocupada, o lugar na espera, chat e pagamento.
- **Pagamento:** chave Pix, copia e cola e a oferta do plano mensal.
- **Plano:** quatro atendimentos em 30 dias, com encaixe na frente da fila avulsa.
- **Admin:** quem está na cadeira, botão para começar o corte, botão para ficar livre para o próximo, chat e confirmação do Pix.
- **Faturamento:** recebido, cortes, ticket médio, caixa avulso contra plano e cortes por serviço.

## Neon

1. Crie um projeto no Neon e copie a connection string (`sslmode=require`).
2. No SQL Editor, execute `sql/schema.sql` e depois `sql/seed.sql`.
3. Copie `backend/.env.example` para `backend/.env`.
4. Cole a connection string em `DATABASE_URL` e defina um `JWT_SECRET`.
5. Na raiz do projeto:

```bash
npm install
npm run dev
```

6. Abra http://localhost:5173

Se o banco estiver vazio, a API também aplica `sql/schema.sql` e `sql/seed.sql` na primeira subida. Os dois arquivos continuam sendo o dump para colar no Neon.

## Sem connection string

Sem `DATABASE_URL`, a API sobe um Postgres local em `backend/.data` para você ver as telas antes de criar o projeto no Neon. Apague essa pasta se quiser recomeçar do zero.

## Contas de exemplo

| papel   | e-mail                 | senha      |
| ------- | ---------------------- | ---------- |
| admin   | admin@atelier.local    | atelier123 |
| cliente | cliente@atelier.local  | atelier123 |

A chave Pix de exemplo é `atelier@barbearia.com`. Troque na tabela `settings` ou em `PIX_KEY`.

## Tabelas

`users`, `services`, `plans`, `plan_benefits`, `subscriptions`, `orders`, `payments`, `conversations`, `messages`, `settings`.

Há uma cadeira só: o índice `orders_single_cutting` impede dois cortes ao mesmo tempo. Quem paga com o plano entra na espera antes de quem paga avulso.
