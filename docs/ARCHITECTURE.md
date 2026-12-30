# Arquitetura do Core Planner

Documento técnico de referência sobre a organização do monorepo, modelo de dados, garantias de segurança e decisões arquiteturais.

## 1. Stack e Organização do Monorepo

O projeto utiliza **npm workspaces** com três pacotes principais:

- `packages/shared-types`: interfaces e DTOs TypeScript compartilhados (compilado antes de `apps/api` e `apps/web`).
- `apps/api`: servidor HTTP em **Fastify 5** + TypeScript + **PostgreSQL 16** usando `pg` com SQL parametrizado e validação de entrada com **Zod** (mensagens em pt-BR).
- `apps/web`: SPA mobile-first em **React 19** + **Vite 6** + **Tailwind CSS v4** + `lucide-react`, com cache leve em memória (`memoryCache.ts`) invalidado após mutações e na troca de fuso horário.

## 2. Modelo de Dados e Migrations (`001` a `015`)

Todas as migrations em `apps/api/src/db/migrations/` são idempotentes e controladas pela tabela `schema_migrations`:

- `001_schema.sql` / `008_users_security.sql` / `010_user_preferences.sql`: tabela `users` (`plan_tier`, `timezone`, `onboarding_*`, trigger de `updated_at`).
- `009_refresh_tokens.sql` e `011_email_actions.sql`: sessões rotativas (`refresh_tokens` com `token_hash` SHA-256, `family_id`, `expires_at`, `revoked_at`) e tokens de uso único (`email_action_tokens` para recuperação de senha e verificação de e-mail).
- `002_habits.sql`: `habits` (`days_mask` em bitmask de 7 dias) e `habit_logs`.
- `003_finance.sql`, `012_finance_planning.sql` e `015_finance_advanced_and_personalization.sql`: `transactions` (`amount_cents BIGINT`, parcelamento com `installment_group_id`/`installment_number`/`installment_total`), `finance_category_limits`, `finance_goals`, `finance_goal_entries`, `finance_bills`, `finance_investments` e `users.accent_color`.
- `004_shopping.sql`: `shopping_lists` e `shopping_items`.
- `005_reading.sql`: `books` e `book_quotes`.
- `006_meals.sql`: `meal_entries` (cardápio semanal por dia e refeição).
- `007_personal.sql`: `personal_notes` (motivações, afirmações, forças, fraquezas e gratidão).
- `013_focus_routine.sql`: `focus_sessions`, `urgent_tasks` e `daily_checkins`.
- `014_wellness_personal.sql`: `workout_logs`, `fasting_sessions` (índice único parcial garantindo no máximo um jejum ativo por usuário), `daily_health_logs`, `medication_items` e `medication_logs`.

Regra estrutural: toda tabela de domínio possui `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE` e índices compostos iniciados por `user_id`.

## 3. Segurança e Isolamento Multi-tenant

- **Isolamento por `user_id`**: nenhuma rota aceita `user_id` via body ou query. O middleware `authenticate` valida o JWT (`HS256` fixo) e confere `token_version` no banco; exclusão de conta ou revogação resulta em `401` imediato. Operações em recursos de outro usuário retornam `404`.
- **Senhas**: `scrypt` versionado seguindo recomendações OWASP (`N=131072, r=8, p=1`), com rehash automático no login para hashes legados e verificação contra hash falso pré-calculado quando o e-mail não existe (mitigação de enumeração por timing).
- **Sessões e Refresh Rotativo**:
  - Access token curto (`15m`) mantido exclusivamente em memória no cliente (`apps/web/src/shared/api/http.ts`).
  - Refresh token opaco em cookie `httpOnly` (`SameSite`, `Secure` em produção), rotacionado a cada `POST /auth/refresh`. A reapresentação de um token já revogado derruba toda a `family_id`.
  - No frontend, `refreshSession()` usa Web Locks (`navigator.locks`) + `BroadcastChannel` para serializar renovações entre abas e sincronizar estado de sessão/logout no React.
- **CSRF e Cabeçalhos**: rotas mutáveis exigem o cabeçalho customizado `X-Requested-With: CorePlanner` combinado com `CORS_ORIGIN` explícito e `credentials: true`. A API aplica `@fastify/helmet` e `@fastify/rate-limit` (global e limites específicos em auth, `POST /me/password` e `DELETE /me`). O frontend aplica CSP sem `'unsafe-inline'` em scripts (`apps/web/public/_headers` + `theme-init.js`).

## 4. Decisões Principais

- **SQL parametrizado sem ORM**: uso direto de `pg` para manter previsibilidade nas transações (`FOR UPDATE` em metas, refresh tokens e reset de senha), consultas agregadas financeiras e leitura controlada de datas (`TO_CHAR(..., 'YYYY-MM-DD')`).
- **Dinheiro em centavos inteiros (`BIGINT`)**: evita erros de ponto flutuante; valores vindos do `pg` como string são validados com `Number.isSafeInteger` (`toSafeCents`) e parcelamentos aplicam o resto na 1ª parcela para soma exata.
- **Datas sensíveis ao fuso horário**: `users.timezone` (padrão `America/Sao_Paulo`) governa cálculos de dia atual, projeções mensais, heatmap e frase do dia, evitando virada prematura por UTC.
- **PWA sem cache de dados autenticados**: `apps/web/public/sw.js` armazena apenas assets estáticos versionados e aplica bypass obrigatório para rotas de API, autenticação e requisições não-`GET`.
