# Deploy e Backup (Free Tier)

Guia objetivo para publicar o Core Planner em hospedagem free tier mantendo as garantias de segurança (sessão em memória, refresh cookie `httpOnly`, CSRF, isolamento por `user_id` e CSP sem `'unsafe-inline'` em scripts).

## 1. Variáveis de ambiente obrigatórias em produção (API)

Configure no provedor da API (ex.: Render, Fly.io, Railway ou Koyeb):

- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL gerenciado com TLS, ex.: Neon ou Supabase; **nunca** usar a senha padrão `coreplanner`)
- `JWT_SECRET` (segredo aleatório com no mínimo 32 caracteres)
- `CORS_ORIGIN` (URL exata do frontend em HTTPS, sem barra final e sem `*`, ex.: `https://core-planner.pages.dev`)
- `APP_BASE_URL` (mesma URL do frontend para links de verificação e recuperação de senha)
- `TRUST_PROXY=1` (ajuste conforme o número de proxies reversos do provedor para que o rate-limit use o IP real)
- `COOKIE_SECURE=true`
- `COOKIE_SAME_SITE=none` se API e frontend estiverem em domínios distintos (ou `lax` se estiverem no mesmo domínio/subdomínio com proxy reverso)
- E-mail opcional em produção: `MAIL_PROVIDER=resend`, `RESEND_API_KEY`, `MAIL_FROM`
- Spotify opcional em produção: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `SPOTIFY_TOKEN_ENCRYPTION_KEY`

Antes de liberar um novo build da API, rode as migrations:

```bash
npm run db:migrate
```

## 2. CSP no frontend estático (sem `'unsafe-inline'` em scripts)

O script de inicialização de tema foi extraído para `apps/web/public/theme-init.js`, permitindo `script-src 'self'` sem `'unsafe-inline'`.

O arquivo `apps/web/public/_headers` (Cloudflare Pages / Netlify) e `apps/web/vercel.json` (Vercel) aplicam a CSP base sem `'unsafe-inline'` em `script-src`, preservando a allowlist de imagens das integrações externas (Spotify, capas de livros/mídia e biblioteca de exercícios):

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.scdn.co https://*.spotifycdn.com https://books.google.com https://books.googleusercontent.com https://covers.openlibrary.org https://*.mzstatic.com https://static.tvmaze.com https://*.steamstatic.com https://m.media-amazon.com https://raw.githubusercontent.com; font-src 'self'; connect-src 'self' https://sua-api.exemplo.com; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

### Ajuste recomendado por provedor

Substitua `connect-src 'self' https:` pelo domínio exato da sua API (ex.: `connect-src 'self' https://api.seudominio.com`):

- **Cloudflare Pages / Netlify**: edite `apps/web/public/_headers` com a origem exata da API.
- **Vercel**: adicione a mesma diretiva na seção `headers` do `vercel.json` do frontend (`source: "/(.*)"`).
- **Nginx**: adicione `add_header Content-Security-Policy "..." always;` no bloco `server`.

Configure também `VITE_API_URL` no build do frontend apontando para a URL HTTPS da API.

## 3. Limpeza periódica de `refresh_tokens` expirados

O comando abaixo remove apenas tokens com `expires_at <= NOW()`, preservando tokens revogados ainda não expirados (necessários para a detecção de reuso):

```bash
npm run db:cleanup-tokens
```

É idempotente e pode ser agendado diariamente (GitHub Actions cron, cron do provedor ou job do banco).

## 4. Backup e restauração do PostgreSQL

### Gerar backup (`pg_dump`)

Requer `postgresql-client` (`pg_dump` / `pg_restore`) instalado:

```bash
export DATABASE_URL="postgres://usuario:senha@host:5432/coreplanner?sslmode=require"
bash scripts/backup-db.sh
```

O arquivo é gravado em `./backups/core-planner-YYYYMMDDTHHMMSSZ.dump` (formato customizado `-Fc`). Não versione a pasta `backups/`.

### Restaurar backup (`pg_restore`)

Em um banco vazio de destino:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$TARGET_DATABASE_URL" ./backups/core-planner-YYYYMMDDTHHMMSSZ.dump
```

Após restaurar, valide com `npm run db:migrate` (deve apenas pular migrations já aplicadas) e teste o login em uma conta de verificação.
