# Core Planner

Monorepo para gerenciamento pessoal de Hábitos e Rotina, Finanças e Casa e Compras, com autenticação JWT, isolamento estrito por `user_id`, tema claro/escuro e portabilidade de dados.

## Estrutura do Projeto

- `packages/shared-types`: contratos TypeScript compartilhados entre API e Web.
- `apps/api`: API REST em Fastify + TypeScript + PostgreSQL (`pg` com SQL parametrizado).
- `apps/web`: SPA mobile-first em React + Vite + TypeScript + Tailwind CSS v4.
- `docker-compose.yml`: instância local do PostgreSQL 16.

## Pré-requisitos

- Node.js 22+ (testado com Node 24)
- npm 10+
- Docker e Docker Compose

## Setup Local

1. Instale as dependências do workspace:

```bash
npm install
```

2. Crie o arquivo `.env` na raiz a partir do exemplo e defina um `JWT_SECRET` forte (obrigatório; a API não possui fallback hardcoded):

```bash
cp .env.example .env
```

3. Suba o PostgreSQL local:

```bash
docker compose up -d --wait
```

4. Aplique as migrações do banco de dados (idempotente via tabela `schema_migrations`):

```bash
npm run db:migrate
```

5. Inicie a API e o frontend em terminais separados:

```bash
npm run dev:api
npm run dev:web
```

- API padrão: `http://localhost:3001`
- Web padrão: `http://localhost:5173`

## Scripts Disponíveis

- `npm run dev:api`: inicia a API em modo watch.
- `npm run dev:web`: inicia o servidor de desenvolvimento do Vite.
- `npm run db:migrate`: aplica `schema.sql` e todas as migrações pendentes em `apps/api/src/db/migrations/`.
- `npm run build`: compila `shared-types`, `api` e `web`.
- `npm run typecheck`: valida tipagem TypeScript nos 3 workspaces.
- `npm run test:isolation`: executa a suíte de testes de isolamento por `user_id` contra o PostgreSQL local.

## Variáveis de Ambiente

Consulte `.env.example` para a lista completa:

- `DATABASE_URL`: string de conexão do PostgreSQL.
- `JWT_SECRET`: segredo obrigatório para assinatura e validação dos tokens JWT.
- `JWT_EXPIRES_IN`: expiração do token (padrão `7d`).
- `PORT`, `HOST`, `CORS_ORIGIN`: configurações do servidor Fastify.
- `VITE_API_URL` (opcional no `apps/web`): URL base da API (padrão `http://localhost:3001`).
