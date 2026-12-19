# Core Planner

Monorepo para gerenciamento pessoal de Hábitos e Rotina, Finanças, Casa e Compras, Leitura, Alimentação e Desenvolvimento Pessoal, com autenticação JWT (HS256), isolamento estrito por `user_id`, tema claro/escuro e portabilidade de dados.

## Estrutura do Projeto

- `packages/shared-types`: contratos TypeScript compartilhados entre API e Web.
- `apps/api`: API REST em Fastify + TypeScript + PostgreSQL (`pg` com SQL parametrizado).
- `apps/web`: SPA mobile-first em React + Vite + TypeScript + Tailwind CSS v4.
- `docker-compose.yml`: instância local do PostgreSQL 16 publicada apenas em `127.0.0.1`.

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

3. Suba o PostgreSQL local (exposto somente em `127.0.0.1:5432`):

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

No primeiro acesso após criar uma conta, um fluxo curto de onboarding (sem paywall) permite escolher foco inicial, meta opcional e fuso horário (padrão `America/Sao_Paulo`). O onboarding pode ser pulado a qualquer momento e reaberto depois na aba Conta.

## Segurança e Produção

- **Senha padrão do PostgreSQL**: a senha `coreplanner` em `docker-compose.yml` e `.env.example` é apenas para desenvolvimento local. Quando `NODE_ENV=production`, a API recusa iniciar caso `DATABASE_URL` utilize a senha padrão.
- **CORS**: `CORS_ORIGIN` deve ser uma origem explícita (wildcard `*` é rejeitado na inicialização porque `credentials: true` está ativo).
- **Proxy reverso e rate limit (`TRUST_PROXY`)**: por padrão `TRUST_PROXY=false` (ambiente local sem proxy). Em produção atrás de Nginx, Caddy, Cloudflare ou load balancer, configure `TRUST_PROXY` com o número exato de hops confiáveis (ex.: `TRUST_PROXY=1`) ou com o IP/CIDR do proxy para que `request.ip` reflita o cliente real no rate limit sem permitir spoofing de `X-Forwarded-For`.

## Scripts Disponíveis

- `npm run dev:api`: inicia a API em modo watch.
- `npm run dev:web`: inicia o servidor de desenvolvimento do Vite.
- `npm run db:migrate`: aplica `schema.sql` e todas as migrações pendentes em `apps/api/src/db/migrations/`.
- `npm run build`: compila `shared-types`, `api` e `web`.
- `npm run typecheck`: valida tipagem TypeScript nos 3 workspaces.
- `npm run lint`: executa o ESLint em todo o monorepo.
- `npm run lint:fix`: corrige automaticamente problemas suportados pelo ESLint.
- `npm run format:check`: verifica a formatação com Prettier.
- `npm run format`: aplica formatação com Prettier.
- `npm run test:isolation`: executa a suíte de testes de isolamento por `user_id` contra o PostgreSQL local.
- `npm run test:security`: executa os testes de rate limit, proteção contra timing attack, algoritmo JWT e rehash automático de senhas.
- `npm run test:session`: executa os testes de refresh token com rotação, detecção de reutilização, CSRF, logout, troca de senha e exclusão de conta.

## Integração Contínua (GitHub Actions)

O workflow `.github/workflows/ci.yml` é executado em todo `push` e `pull_request` para `main` com dois jobs:

- `quality`: executa `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm run build`.
- `integration-tests`: sobe um serviço temporário `postgres:16-alpine` com credenciais exclusivas de teste, compila `shared-types` e `api`, aplica `npm run db:migrate` duas vezes (validando idempotência) e executa `test:isolation`, `test:security` e `test:session`.

## Variáveis de Ambiente

Consulte `.env.example` para a lista completa:

- `NODE_ENV`: ambiente de execução (`development`, `production`, `test`).
- `DATABASE_URL`: string de conexão do PostgreSQL.
- `JWT_SECRET`: segredo obrigatório para assinatura e validação dos tokens JWT (`HS256`).
- `ACCESS_TOKEN_EXPIRES_IN`: duração do access token em memória (padrão `15m`).
- `REFRESH_TOKEN_TTL_DAYS`: duração do refresh token em cookie `httpOnly` em dias (padrão `7`).
- `COOKIE_SECURE`: define flag `Secure` do cookie (`true` por padrão em `NODE_ENV=production`, `false` em dev HTTP local).
- `COOKIE_SAME_SITE`: política `SameSite` do cookie de refresh (`lax`, `strict` ou `none`; padrão `lax`).
- `PORT`, `HOST`, `CORS_ORIGIN`, `TRUST_PROXY`: configurações do servidor Fastify.
- `APP_BASE_URL`, `MAIL_PROVIDER` (`console` ou `resend`), `MAIL_FROM`, `RESEND_API_KEY`: envio de links de recuperação de senha e verificação de e-mail (em dev/testes usa `console`, sem expor tokens em respostas HTTP).
- `VITE_API_URL` (opcional no `apps/web`): URL base da API (padrão `http://localhost:3001`).

## Instalação como PWA

O `apps/web` inclui `manifest.webmanifest`, ícones (`192x192`, `512x512` e SVG) e um service worker mínimo (`public/sw.js`) registrado apenas em builds de produção (`npm run build` / `npm run preview`).

- Para instalar no celular ou desktop, acesse o build de produção servido via HTTPS (ou `localhost`) e use a opção "Instalar aplicativo" / "Adicionar à tela inicial" do navegador.
- O service worker armazena em cache apenas assets estáticos públicos (`/assets/*`, `/icons/*`, `/manifest.webmanifest`) e usa _network-first_ para navegações HTML.
- Nenhuma chamada de API, resposta JSON, token de acesso, cookie de sessão ou dado autenticado do usuário é armazenada em cache offline.
