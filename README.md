# Core Planner

Monorepo de planejamento pessoal com backend em Fastify + PostgreSQL e frontend em React + Vite + Tailwind CSS v4. Inclui isolamento estrito por `user_id`, sessões com cookies `httpOnly`, proteção CSRF, recuperação de senha, verificação de e-mail, tema claro/escuro, personalização de destaque, CSP restritiva para scripts e suporte a PWA leve.

## Estrutura do Monorepo

- `packages/shared-types`: contratos e DTOs TypeScript compartilhados entre API e Web.
- `apps/api`: API REST em Fastify + TypeScript + PostgreSQL (`pg` com SQL parametrizado e migrações SQL em `apps/api/src/db/migrations/`).
- `apps/web`: SPA mobile-first em React + Vite + TypeScript + Tailwind CSS v4 com iconografia `lucide-react` e tema claro/escuro.
- `e2e`: testes ponta a ponta com Playwright (`playwright.config.ts`).
- `docs`: guias técnicos ([ARCHITECTURE.md](docs/ARCHITECTURE.md) e [DEPLOY_AND_BACKUP.md](docs/DEPLOY_AND_BACKUP.md)).
- `scripts`: utilitários operacionais (`scripts/backup-db.sh`).
- `docker-compose.yml`: PostgreSQL 16 local publicado apenas em `127.0.0.1`.

## Módulos da Aplicação

A interface utiliza navegação responsiva (barra lateral desktop recolhível em trilho compacto de ícones com expansão ao clicar, barra inferior + gaveta "Mais" no mobile, busca global `Ctrl+K` e botão `+` global de captura rápida), ícones `lucide-react`, controles de formulário tematizados (`AppSelect`, `AppDatePicker` e `AppTimePicker`), tokens de cor por módulo e tema claro/escuro:

- **Início**: dashboard com saudação dinâmica, relógio ao vivo e clima (Open-Meteo por cidade ou GPS opcional), faixa editorial com cenário atmosférico por período (Automático, Manhã, Tarde, Pôr do sol e Noite) e progresso do dia, captura rápida determinística em PT-BR (com pré-visualização e confirmação explícita para tarefa, gasto/receita, hábito ou lembrete), painel "Hoje" com ações diretas, azulejos de hábito com sequência, timer opcional, mini-jardim e pausa sem culpa, agenda/calendário unificado (visões mensal, semanal em blocos com linha do "agora", timeline diária e exportação `.ics`), indicadores opcionais de equilíbrio (Corpo, Mente e Vida), revisão semanal/mensal com disparo de recorrências, resumo dos módulos ativos (ocultando saldos e contas quando o Cofre de Finanças está bloqueado), widget Spotify e feed de Notícias & Trends do Dia.
- **Hábitos & Foco**: CRUD de hábitos por dia da semana, checklist diário, grade semanal, mapa de consistência em 12 ou 52 semanas (visão anual) alinhado ao fuso horário ativo, timer de foco (baseado em `Date.now()`), metas de estudo (`026_study_goals.sql`) e check-in diário de humor/energia.
- **Finanças**: receitas, despesas e patrimônio em centavos inteiros (`BIGINT`), entrada rápida determinística por frase, parcelamentos com soma exata em centavos, limites por categoria, score financeiro (com estado neutro quando o saldo do mês está zerado), previsão mensal com "livre para gastar/dia", metas e lista de desejos com aportes/retiradas atômicas e histórico, visão anual (12 meses + categorias), projeção de fluxo de caixa (3/6 meses), contas a pagar e a receber com conciliação rápida no extrato, importação/conciliação CSV e OFX, relatórios por período e investimentos simples.
- **Compras**: listas múltiplas agrupadas por categoria, progresso por grupo, status pendente/no carrinho, adição/edição rápida e geração de itens a partir do cardápio semanal (com divisão automática de itens compostos).
- **Mídia & Lazer**: destaque do livro atual com estante visual de capas, busca de capas, atualização rápida de página, timer de sessão de leitura, cálculo de ritmo e previsão de término (após 3+ dias com média móvel de 7 dias), citações por livro e bibliotecas de **Filmes**, **Séries** e **Jogos/Campanhas** com capa validada, temporada/episódio/minutagem, status, progresso e avaliação.
- **Saúde**: cardápio semanal por dia e horário com imagens ilustrativas, copo de água interativo (`+/-`) com meta de hidratação diária, controle de jejum (com bloqueio de sessões ativas simultâneas), rastreador visual de horas de sono (meta, slider, duração e histórico), registro de treinos com imagens ilustrativas (fallback 16:9 com nova tentativa) e agenda integrada aos hábitos/calendário, importador local de PDF de dieta/treino (com revisão e confirmação manual antes de salvar), acompanhamento de medicamentos por horário do dia e painel **Corpo & Evolução** (silhueta paramétrica atual vs. meta, IMC, histórico de peso/medidas e comparador de fotos antes/depois).
- **Desenvolvimento Pessoal, Idiomas e Espiritualidade**: motivações, afirmações, forças, fraquezas, diário de gratidão, diário curto ("três coisas boas" / humor), **Metas de Vida** vinculadas a hábitos e leitura com subtarefas e **Quadro de Sonhos** (`029_life_goals_and_dream_board.sql`), respiração guiada local (respeitando `prefers-reduced-motion`), frase do dia determinística em português, laboratório de **Idiomas** (tradutor, pronúncia via Web Speech API, flashcards, registro de prática por habilidade e caderno de estudos) e módulo de **Espiritualidade** (entrevista inicial por tradição/fé, acervo diário e caderno devocional).
- **Conta**: perfil com foto de avatar (exibida na navegação junto ao nome do usuário), status de verificação de e-mail com reenvio, temas nomeados com contraste AA (**Automático**, **Papel Editorial**, **Sálvia**, **Meia-noite** e **Cacau Noturno**), seleção de módulos visíveis na barra lateral, múltiplos focos ativos, fuso horário, paleta de destaque (`accent_color`), frases próprias, reabertura do onboarding em 5 etapas, **Planos e Espaço Compartilhado (Individual, Casal e Família)** com gestão de membros, convites e visibilidade por módulo, Cofre de Finanças opcional por PIN (4 a 32 dígitos), troca de senha, encerramento de sessões, exportação completa em JSON (`GET /me/export`) e exclusão permanente da conta (`DELETE /me`).

No primeiro acesso após o cadastro, um onboarding leve (sem paywall) permite escolher um ou mais focos iniciais, meta opcional e fuso horário (padrão `America/Sao_Paulo`), podendo ser pulado ou reaberto posteriormente em **Conta**. Os formulários de login, cadastro, troca e redefinição de senha contam com alternância acessível para mostrar ou ocultar a senha.

## Segurança e Autenticação

- **Sessões**: access token JWT (`HS256`, duração curta, padrão `15m`) mantido apenas em memória no frontend (sem `localStorage`/`sessionStorage`), combinado com refresh token opaco em cookie `httpOnly` (`SameSite`, `Secure` em produção), armazenado apenas como hash SHA-256 em `refresh_tokens`, com rotação a cada uso e revogação da família em caso de reutilização.
- **Coordenação entre abas**: renovação de sessão serializada via Web Locks (`navigator.locks`) e sincronizada entre abas com `BroadcastChannel`, reduzindo logouts falsos por corrida e propagando logout imediatamente.
- **Proteção CSRF e CORS**: rotas mutáveis que dependem de cookie/sessão exigem o cabeçalho customizado `X-Requested-With: CorePlanner`, e `CORS_ORIGIN` exige origem explícita (wildcard `*` é rejeitado na inicialização quando `credentials: true` está ativo).
- **Senhas (`scrypt`)**: hashes versionados com parâmetros recomendados pela OWASP (`N=131072, r=8, p=1`), rehash automático no login para formatos legados e verificação contra hash falso pré-calculado para evitar enumeração por tempo de resposta.
- **Isolamento por `user_id`**: todas as consultas e mutações autenticadas utilizam `request.userId` extraído do JWT validado (junto com `token_version`), retornando `401` após revogação/exclusão de conta e removendo dados dependentes via `ON DELETE CASCADE`.
- **Recuperação de senha e verificação de e-mail (`011_email_actions.sql`)**:
  - `POST /auth/forgot-password`: resposta sempre `200` genérica (sem enumeração de e-mails), com rate limit e token `password_reset` (TTL de 30 minutos).
  - `POST /auth/reset-password`: valida `token_hash` (SHA-256 único), expiração e uso único em transação SQL (`FOR UPDATE`), atualiza `password_hash`, marca `used_at`, incrementa `token_version` e revoga todos os `refresh_tokens` ativos na mesma transação.
  - `POST /auth/verify-email` e `POST /auth/resend-verification`: geram e validam token `email_verification` (TTL de 24 horas) e atualizam `users.email_verified_at` sem bloquear o uso do app enquanto pendente.
- **Privacidade financeira e espaços compartilhados (`018_v2_profile_and_finance_vault.sql` e `021_v5_plans_and_shared_workspaces.sql`)**: camada opcional de Cofre por PIN em **Conta** (`PUT /me/finance-vault`, `POST /me/finance-vault/verify`, `DELETE /me/finance-vault`) com hash `scrypt` (`N=131072, r=8, p=1`), proteção CSRF, rate limit específico e desbloqueio apenas em memória por sessão (WebAuthn/biometria documentada como etapa posterior). Nos espaços compartilhados (**Casal** até 2 membros, **Família** até 6 membros), apenas os módulos explicitamente habilitados pelo administrador são compartilhados; dados pessoais e contas protegidas pelo Cofre de Finanças nunca são expostos aos demais membros.
- **Endurecimento operacional**: `@fastify/helmet`, `@fastify/rate-limit` (global e limites rígidos em autenticação, recuperação, `POST /me/password`, `DELETE /me` e Cofre de Finanças), limpeza idempotente de tokens expirados (`npm run db:cleanup-tokens`), CSP base sem `'unsafe-inline'` em scripts (`apps/web/public/_headers`, `apps/web/vercel.json` e `apps/web/public/theme-init.js`) e bloqueio de inicialização em `NODE_ENV=production` caso `DATABASE_URL` utilize a senha padrão `coreplanner`.

## Pré-requisitos

- Node.js 22+ (testado com Node 24)
- npm 10+
- Docker e Docker Compose

## Setup Local

1. Instale as dependências do workspace:

```bash
npm install
```

2. Crie o arquivo `.env` na raiz a partir do exemplo e defina um `JWT_SECRET` forte com pelo menos 32 caracteres (obrigatório; sem fallback hardcoded):

```bash
cp .env.example .env
```

3. Suba o PostgreSQL local (exposto somente em `127.0.0.1:5432`):

```bash
docker compose up -d --wait
```

4. Aplique as migrações do banco de dados (idempotentes via tabela `schema_migrations`, cobrindo `001` a `029_life_goals_and_dream_board.sql`):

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
- `npm run db:migrate`: aplica `schema.sql` e todas as migrações pendentes em `apps/api/src/db/migrations/` (`001` a `029`).
- `npm run db:cleanup-tokens`: remove de forma idempotente apenas `refresh_tokens` expirados (`expires_at <= NOW()`).
- `npm run build`: compila `shared-types`, `api` e `web`.
- `npm run typecheck`: compila `shared-types` e valida a tipagem TypeScript nos 3 workspaces.
- `npm run lint`: executa o ESLint em todo o monorepo.
- `npm run lint:fix`: corrige automaticamente problemas suportados pelo ESLint.
- `npm run format:check`: verifica a formatação com Prettier.
- `npm run format`: aplica formatação com Prettier.
- `npm run test:unit`: executa os testes unitários de dinheiro em centavos, parcelas, projeções, score, fuso horário (backend e frontend), retirada de metas, importadores CSV/OFX/PDF malformados, interpretador determinístico de captura rápida em PT-BR e renderização de componentes críticos de UI.
- `npm run test:isolation`: executa a suíte de isolamento por `user_id` em todos os módulos e cascata de `DELETE /me`.
- `npm run test:security`: executa os testes de rate limit, proteção contra timing attack, algoritmo JWT (`HS256`) e rehash automático de senhas.
- `npm run test:session`: executa os testes de refresh token com rotação, detecção de reutilização, CSRF, logout, troca de senha, rate limit em rotas sensíveis, limpeza de tokens, exclusão de conta, recuperação de senha e verificação de e-mail.
- `npm run test:e2e`: executa os fluxos críticos ponta a ponta no Chromium via Playwright.

## Integração Contínua (GitHub Actions)

O workflow `.github/workflows/ci.yml` é executado em todo `push` e `pull_request` para `main` com três jobs:

- `quality`: executa `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm run build`.
- `integration-tests`: sobe `postgres:16-alpine`, compila `shared-types` e `api`, executa `npm run db:migrate` duas vezes (idempotência) e roda `test:unit`, `test:isolation`, `test:security` e `test:session`.
- `e2e-tests`: sobe `postgres:16-alpine`, instala o Chromium do Playwright, aplica as migrations e executa `npm run test:e2e`.

## Variáveis de Ambiente

Todas as variáveis abaixo estão documentadas em `.env.example`:

- `NODE_ENV`: ambiente de execução (`development`, `production`, `test`).
- `DATABASE_URL`: string de conexão do PostgreSQL (em `production`, a senha padrão `coreplanner` é recusada).
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`: parâmetros do container PostgreSQL em `docker-compose.yml`.
- `PORT`, `HOST`: porta e endereço de escuta da API (padrão `3001` e `0.0.0.0`).
- `CORS_ORIGIN`: origem explícita permitida para CORS com credenciais (padrão `http://localhost:5173`; `*` não é aceito).
- `TRUST_PROXY`: configuração de proxy reverso para resolução de IP no rate limit (`false` por padrão; em produção, usar número de hops como `1`, `true` ou IP/CIDR confiável).
- `JWT_SECRET`: segredo obrigatório para assinatura e validação dos tokens JWT (`HS256`).
- `ACCESS_TOKEN_EXPIRES_IN`: duração do access token em memória (padrão `15m`).
- `REFRESH_TOKEN_TTL_DAYS`: duração do refresh token em cookie `httpOnly`, em dias (padrão `7`).
- `COOKIE_SECURE`: define a flag `Secure` do cookie (`true` por padrão em `NODE_ENV=production`, `false` em dev HTTP local).
- `COOKIE_SAME_SITE`: política `SameSite` do cookie de refresh (`lax`, `strict` ou `none`; `none` exige `COOKIE_SECURE=true`).
- `APP_BASE_URL`: URL base do frontend usada nos links enviados por e-mail (padrão `CORS_ORIGIN`).
- `MAIL_PROVIDER`: provedor de e-mail (`console` em dev/testes ou `resend` em produção).
- `MAIL_FROM`: remetente usado no envio de e-mails.
- `RESEND_API_KEY`: chave de API obrigatória apenas quando `MAIL_PROVIDER=resend`.
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `SPOTIFY_TOKEN_ENCRYPTION_KEY`: variáveis opcionais para OAuth do Spotify (refresh tokens armazenados criptografados com AES-256-GCM no banco).
- `VITE_API_URL` (opcional no `apps/web`): URL base da API consumida pelo frontend (padrão `http://localhost:3001`).

## Deploy, Backup e Arquitetura

- Arquitetura e decisões técnicas: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Deploy em free tier, ajuste de CSP por provedor e backup/restauração (`pg_dump` / `pg_restore`): [docs/DEPLOY_AND_BACKUP.md](docs/DEPLOY_AND_BACKUP.md).

## Instalação como PWA

O `apps/web` inclui `public/manifest.webmanifest`, ícones (`192x192`, `512x512` e SVG) e um service worker mínimo (`public/sw.js`) registrado apenas em builds de produção (`npm run build` / `npm run preview`).

- Para instalar no celular ou desktop, acesse o build de produção servido via HTTPS (ou `localhost`) e utilize a opção de instalação do navegador.
- O service worker armazena em cache apenas assets estáticos públicos (`/assets/*`, `/icons/*`, `/manifest.webmanifest`) com versionamento (`core-planner-static-v1`), limpa caches antigos no `activate` e usa _network-first_ para navegações HTML (`request.mode === 'navigate'`).
- Requisições não-`GET`, cross-origin, com cabeçalho `Authorization`, `Accept: application/json` ou rotas `/api/*`, `/auth/*`, `/me` e `/health` passam em bypass total e nunca são armazenadas em cache offline.
