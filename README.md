# Drakon Sport

A live sports hub in your pocket. Football, basketball, tennis and more with real-time scores, fixtures and standings, a match center with lineups and stats,
news, and live channels. English and Arabic with full right-to-left layout, switchable and animated themes, page
transitions and seasonal effects like snow. Built on Cloudflare Pages, Functions and D1 with React 19, TypeScript and Bun.

Live: https://dspn.pages.dev

## Stack

- **Frontend:** React 19, Vite, hand written CSS, English and Arabic with full RTL.
- **Edge API:** Pages Functions. The browser never talks to the data provider; every request goes through `/api`.
- **Accounts:** email and password, or GitHub and Google sign in. Sessions live in D1. The database creates itself on the first request.
- **Admin:** GitHub sign in only, locked to one GitHub account and one verified email.
- **Channels:** managed from the admin panel, stored in D1, visible only to signed in users.
- **Player:** hls.js tuned for live streams, capped to the player size, automatic recovery.

## Setup

```sh
bun install
bunx wrangler login
bunx wrangler d1 create DrakonSport
```

Copy the printed `database_id` into `wrangler.toml`, then:

```sh
bun run db:remote
bun run deploy
```

### Secrets

Set these in the Cloudflare dashboard (Pages project, Settings, Variables and Secrets) or with
`bunx wrangler pages secret put NAME --project-name dspn`. None of them live in the repository.

| Name                   | Purpose                                                |
| ---------------------- | ------------------------------------------------------ |
| `DATA_ORIGIN`          | Origin of the scores data service                      |
| `MEDIA_ORIGIN`         | Origin of the image service                            |
| `UPSTREAM_UA`          | User agent sent to the data service                    |
| `SESSION_PEPPER`       | Long random string, for example `openssl rand -hex 32` |
| `GITHUB_CLIENT_ID`     | Client ID of the GitHub OAuth app for the admin panel  |
| `GITHUB_CLIENT_SECRET` | Client secret of the same GitHub OAuth app             |
| `BREVO_API_KEY`        | Free Brevo key used to send verification codes         |
| `MAIL_FROM`            | Sender address verified in Brevo                       |

Optional: `SOURCE_UTC_OFFSET` (default `+03:00`), `SOURCE_TZ_ID`, `SOURCE_COUNTRY_ID`,
`ADMIN_GITHUB_LOGIN` (default `TheDinnx`), `ADMIN_GITHUB_EMAIL` (default `ssdcv101@gmail.com`).

### Email codes without paid tools

1. Create a free Brevo account (300 emails per day).
2. Verify one sender address under Senders and IP.
3. Create an API key and store it as `BREVO_API_KEY`; put the verified address in `MAIL_FROM`.

### Local development

Node 22.19 or newer is required by Wrangler (`nvm use` reads `.nvmrc`). Then:

```sh
bun install
bun run setup
```

`setup` creates `.dev.vars` with a random `SESSION_PEPPER` and `DEV_ECHO_CODE=1`, then prepares the local database.
Open `.dev.vars` and fill in `DATA_ORIGIN` and `MEDIA_ORIGIN`; without them the scores pages answer 503.

```sh
bun run dev:full
```

`dev:full` serves the API and the Vite app together on http://localhost:8788. With `DEV_ECHO_CODE=1` verification
codes are printed in the terminal instead of being emailed.

## Admin sign in with GitHub

1. Open GitHub, Settings, Developer settings, OAuth Apps, New OAuth App.
2. Homepage URL: your site address. Authorization callback URL: `https://YOUR-SITE/api/auth/github/callback`.
3. Store the Client ID as `GITHUB_CLIENT_ID` and a generated secret as `GITHUB_CLIENT_SECRET`.
4. Run `bun run db:remote` once so the `admin_sessions` table exists, then deploy.

Open `/#/admin` and press Continue with GitHub. Access is granted only when the GitHub login is
`TheDinnx` and `ssdcv101@gmail.com` is a verified email on that GitHub account. Any other account is
rejected. Admin sessions last 12 hours.

## Channels

Sign in to the admin panel, then add the channel name and its HLS URL. Viewers get the list after signing in and the stream
address only when they press play, behind a per user rate limit.

## Project layout

```
src/
  app/          App shell and navigation
  components/   shared pieces: MatchRow, MatchCenter, VideoPlayer, StatusView, Icon, Crest
  data/         changelog entries shown on the What is new page
  i18n/         English and Arabic dictionaries
  lib/          resource hook, auth, router, formatting, storage, themes, version
  pages/        one file per page, named XPage.tsx
  styles/       tokens, reset, layout, scores, match, tables, content, player, account, changelog, themes, responsive
functions/
  core/         env, http, security, user-session, admin-session, mail, vault, normalize, provider, playlist
  admin/        private developer page (vault-page.ts)
  api/          data proxy, auth (including GitHub), admin channels, v1 player endpoints
```

## Security notes

- Provider addresses, mail keys, session pepper and stream URLs are only read on the server.
- Passwords use PBKDF2 with a random salt. Codes are hashed, expire in ten minutes and lock after five tries.
- Sessions are random 256 bit tokens, stored hashed, delivered in an HttpOnly `__Host-` cookie.
- Anything the browser receives can be read by the user. A stream address shown to a viewer can be seen in their network tab; protect streams at the source with token authentication when you can.

## Cloudflare Pages from GitHub

Create a Pages project, not a Worker: Workers & Pages, Create, then "Looking to deploy Pages? Get started", Import an existing Git repository.

- Build command `bun run build`, output directory `dist`, leave any deploy command empty.
- Settings, Builds, Variables and secrets: `D1_DATABASE_ID` with the id printed by `bun run go`.
- Settings, Variables and secrets, Production, as Secret: `DATA_ORIGIN`, `MEDIA_ORIGIN`, `SESSION_PEPPER`, `UPSTREAM_UA`.
- Open `/api/v1/health` on the deployed site to confirm the data, database and provider are reachable.

## Commands

```sh
bun run keys      asks for the GitHub token, GitHub and Google sign in, and Brevo mail, explains each one, saves them on your computer
bun run fix       commits with clear messages, makes a release and tag, pushes to GitHub, sets up the database and deploys
bun run go        same, but Cloudflare builds from GitHub instead of deploying from your computer
bun run doctor    shows what works on the live site and what is still missing
```

Nothing is ever rewritten on GitHub. Each run only adds new commits and a new tag.
