# Drakon Sport

A live sports hub in your pocket. Real-time scores, fixtures and standings for football, basketball, tennis and more, a
match center with lineups and stats, news, a full featured live channel player, favorites, and accounts with two step
verification. English and Arabic with full right-to-left layout, static and animated themes, page transitions and
seasonal effects like snow. Built on Cloudflare Pages, Functions and D1 with React 19, TypeScript and Bun.

Live: https://dspn.pages.dev

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Accounts and sign in](#accounts-and-sign-in)
- [Admin](#admin)
- [Channels](#channels)
- [Watch](#watch)
- [API](#api)
- [Themes and settings](#themes-and-settings)
- [Project layout](#project-layout)
- [Security](#security)
- [Commands](#commands)

## Features

- **Scores:** pick a sport (football, basketball, tennis, handball, American football, ice hockey, baseball, volleyball,
  rugby, or all sports), a day, and filter by live, finished, upcoming, on TV or favorites. Games that have not started
  count down to kickoff by the second once they are within 45 minutes, using the server clock so every device agrees, and
  switch to "Started" and refresh on their own when the whistle goes.
- **Match center:** overview, lineups on a pitch, statistics and a forecast. Sports without draws hide the draw column.
- **News:** a clean feed with a full screen reader on phones.
- **Watch:** a custom player and a fast channel list. See [Watch](#watch).
- **Favorites:** star channels (one by one or many at once) and matches. Everything you starred is managed from Settings.
- **Accounts:** email and password with emailed codes, or GitHub and Google. Optional two step verification with an
  authenticator app and recovery codes. The account page shows your profile once, your sign in details, and what each
  linked provider shares.
- **Settings:** language, clock, themes, accent color, backdrop, motion, refresh, favorites, version and developer card.
- **Admin:** channels (import, schedule, bulk actions) and users, behind GitHub sign in.

## Tech stack

- **Frontend:** React 19, Vite, hand written CSS, English and Arabic with full RTL.
- **Edge API:** Pages Functions. The browser never talks to the data provider; every request goes through `/api`.
- **Accounts:** email and password, or GitHub and Google sign in. Sessions live in D1. The database creates itself, and
  adds missing columns, on the first request.
- **Admin:** GitHub sign in only, locked to one GitHub account and one verified email.
- **Channels:** managed from the admin panel, stored in D1, visible only to signed in users.
- **Player:** hls.js for HLS, mpegts.js for raw MPEG-TS, the native element for MP4 and WebM.

## Getting started

### Local development

Node 22.19 or newer is required by Wrangler (`nvm use` reads `.nvmrc`).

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

### First deploy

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

Add the secrets from [Configuration](#configuration) before you open the site.

### Deploy from GitHub

Create a Pages project, not a Worker: Workers & Pages, Create, then "Looking to deploy Pages? Get started", Import an
existing Git repository.

1. Build command `bun run build`, output directory `dist`.
2. Deploy command: leave it empty, or use `npx wrangler pages deploy dist --project-name dspn`. Never `wrangler deploy`.
3. Settings, Builds, Variables and secrets: `D1_DATABASE_ID` with the id printed by `bun run go`.
4. Settings, Variables and secrets, Production, as Secret: the variables from the table below.
5. Open `/api/v1/health` on the deployed site to confirm the data, database and provider are reachable.

## Configuration

### Secrets

Set these in the Cloudflare dashboard (Pages project, Settings, Variables and Secrets) or with
`bunx wrangler pages secret put NAME --project-name dspn`. None of them live in the repository.

| Name                   | Purpose                                                |
| ---------------------- | ------------------------------------------------------ |
| `DATA_ORIGIN`          | Origin of the scores data service                      |
| `DATA_ORIGIN_FALLBACK` | Backup origin used when the first one fails            |
| `MEDIA_ORIGIN`         | Origin of the image service                            |
| `UPSTREAM_UA`          | User agent sent to the data service                    |
| `SESSION_PEPPER`       | Long random string, for example `openssl rand -hex 32` |
| `GITHUB_CLIENT_ID`     | Client ID of the GitHub OAuth app                      |
| `GITHUB_CLIENT_SECRET` | Client secret of the same GitHub OAuth app             |
| `GOOGLE_CLIENT_ID`     | Client ID of the Google OAuth client                   |
| `GOOGLE_CLIENT_SECRET` | Client secret of the same Google OAuth client          |

### Optional variables

- `SOURCE_UTC_OFFSET` (default `+03:00`, also decides which weekday channel schedules use)
- `SOURCE_TZ_ID` and `SOURCE_COUNTRY_ID`
- `ADMIN_GITHUB_LOGIN` (default `TheDinnx`) and `ADMIN_GITHUB_EMAIL` (default `ssdcv101@gmail.com`)
- `DEVELOPER_GITHUB`, the GitHub user shown in About (default `TheDinnx`)

### Email codes

Verification codes need no mail provider account, no sender address to verify and no API key, so there is nothing to add
to the secrets table for them. See [How verification works](#how-verification-works).

## Accounts and sign in

### Email and password

Sign up with a display name, email and a password of at least eight characters. A six digit code is sent to the address
to confirm it. Forgotten passwords use the same code flow.

### How verification works

There are two separate checks, and each one is used where it fits:

1. **Email code.** Signing up and resetting a password send a six digit code to the address. The code is stored hashed,
   expires in ten minutes and locks after five wrong tries.
2. **Authenticator app.** When two step verification is on, signing in asks for the app code after the password. A
   recovery code works once in its place. See [Two step verification](#two-step-verification).

While developing locally, `DEV_ECHO_CODE=1` prints the codes in the terminal instead of sending them.

### GitHub and Google

Both are OAuth sign in. Create the apps and set the callbacks to:

- GitHub: `https://YOUR-SITE/api/auth/github/callback` (Settings, Developer settings, OAuth Apps)
- Google: `https://YOUR-SITE/api/auth/google/callback` (Google Cloud Console, Credentials, OAuth client)

Store the client IDs and secrets as the variables in the secrets table. The account page then shows what each provider
shared with the site, such as name, verified email, followers and recent repositories for GitHub.

### Two step verification

Open the account page, Security, and turn on two step verification:

1. Scan the QR code with any authenticator app (6 digit codes that change every 30 seconds), or type the key by hand.
2. Enter the current code to confirm. Eight one time recovery codes are shown once; keep them somewhere safe.
3. From then on, signing in asks for the app code after the password. A recovery code works once in its place.

You can generate new recovery codes or turn the feature off from the same card. Secrets are stored encrypted with
AES-GCM and never leave the server after setup.

## Admin

1. The panel uses the same GitHub OAuth app as sign in, see [GitHub and Google](#github-and-google).
2. Run `bun run db:remote` once so the `admin_sessions` table exists, then deploy.
3. Open `/#/admin` and press Continue with GitHub.

Access is granted only when the GitHub login is `TheDinnx` and `ssdcv101@gmail.com` is a verified email on that GitHub
account. Any other account is rejected. Admin sessions last 12 hours.

The Users tab lists accounts with their sign in method and lets you remove one.

## Channels

### Importing

In Admin, Channels, Import a playlist, pick one or many files. Supported formats:

- **M3U and M3U8** with `#EXTINF` lines (`tvg-name`, `tvg-logo`, `group-title`).
- **JSON** in any of these shapes: categories with channel lists, a flat list, or an object with a `channels` array. Names,
  links, logos and groups are read from common keys (`name`, `title`, `url`, `stream`, `logo`, `icon`, `group`,
  `category`, and similar). A channel can carry extra servers in `servers`, `sources` or `urls`.
- **TXT and CSV** lines such as `Name, https://link` or `Name | https://link`.

```json
{
  "categories": {
    "Sports": [
      {
        "name": "Channel one",
        "url": "https://example.com/1.m3u8",
        "logo": "https://example.com/1.png"
      }
    ]
  }
}
```

If a file is not recognised as M3U or JSON but contains links, the panel asks whether to convert it to JSON in the same
layout as above, or to M3U. It imports the converted channels right away and offers the converted file to download.

Large files are parsed in the browser and uploaded in batches with a progress bar, up to 30,000 channels per import.
Links already in the database are skipped.

### Duration and weekdays

Every channel can have a duration in days (0 means no limit) and a set of weekdays on which it shows. Expired channels and
channels outside their weekdays disappear for viewers and can no longer be played. Set these when importing, when editing
one channel, or in bulk for all channels, one group, or the expired ones.

### Managing

The table pages through results with search, group and state filters (all, active, hidden, timed, expired). Bulk actions
set duration, set weekdays, show or hide, and delete a group, delete expired channels, or delete everything (the last one
asks you to type a confirmation word).

### Servers

A channel has a main link and up to seven more servers. Add them one per line in the channel form, as a link or as
`name | link`.

## Watch

- Channels list that stays fast with thousands of entries, search, group filter, and favorites.
- Select mode to add or remove many channels from favorites at once.
- Channel logos are shown with transparent backgrounds, and also as a faint watermark on the video.
- Volume slider with a live level meter, mute, quality levels for HLS, server switching, picture in picture,
  fullscreen, and a Live button that jumps back to the live edge.
- Zoom and fit: fit, fill, stretch, and zoom up to 4x with pinch, mouse wheel in fullscreen, a slider, and drag to pan.
- Each server shows its ping and whether it works. The check runs from the server, separately from the playing stream,
  so it never interrupts playback.
- If a server fails the player retries through the relay and then moves to the next server by itself.
- Keyboard: Space or K play and pause, M mute, F fullscreen, up and down volume, plus and minus zoom, 0 reset,
  N and P next and previous channel, L live, I picture in picture.

### Streams and the relay

`.m3u8` links play with hls.js, `.mp4` and `.webm` natively, and anything else (for example raw `.ts` live links) with
mpegts.js. A page served over HTTPS cannot load plain HTTP streams, so those go through `/api/v1/relay`, which streams
them through the site. The relay rewrites HLS playlists so segments also pass through it, signs every rewritten link, and
refuses private and local addresses. Only signed in users can use it.

## API

| Route                  | What it does                                                       |
| ---------------------- | ------------------------------------------------------------------ |
| `/api/v1/feed`         | Games for a day and sport                                          |
| `/api/v1/time`         | Server time, used to sync kickoff countdowns                       |
| `/api/v1/channels`     | Visible channels (signed in users)                                 |
| `/api/v1/play?id=`     | The servers of one channel                                         |
| `/api/v1/ping?id=&s=`  | Reachability and response time of one server                       |
| `/api/v1/relay?id=&s=` | Stream through the site when a link cannot be loaded directly      |
| `/api/v1/developer`    | Public GitHub profile shown in About                               |
| `/api/v1/health`       | Checks the data service, database and provider                     |
| `/api/auth/*`          | Sessions, sign in, codes, GitHub, Google and two step verification |
| `/api/admin/*`         | Channels and users (admin only)                                    |

## Themes and settings

Static themes: Drakon, Ocean, Rose, Gold, Frost, Emerald, Sunset, Violet, Crimson, Royal, Mint, Lime, Aqua, Lava, Plum,
Graphite, Latte and Sky (Frost, Latte and Sky are light). Animated themes: Chroma, Aurora, Neon, Ember, Tide and Nebula,
which slowly shift the colors of the whole site. Animated themes pause when the device asks for reduced motion. You can
also pick any accent color, a backdrop (floodlights, aurora, pitch or off) and a page transition.

## Project layout

```
src/
  app/          App shell, navigation, auto-hiding tab bar
  components/   MatchRow, MatchCenter, VideoPlayer, AccountProfile, TwoFactor, AdminUsers, NewsList, Avatar, Icon, Crest
  data/         changelog entries shown on the What is new page
  i18n/         English and Arabic dictionaries
  lib/          resource hook, auth, router, clock, channels, favorites, sports, themes, storage, hscroll, formatting
  pages/        one file per page, named XPage.tsx
  scripts/      go, fix, keys, doctor, release, ship and checks
  styles/       tokens, layout, scores, match, tables, content, player, watch, admin, account, themes, motion, responsive
functions/
  core/         env, http, security, sessions, totp, twofactor, oauth, profile, mail, provider, normalize,
                playlist, schedule, streams, boot
  admin/        private developer page
  api/          data proxy, auth, admin, v1 endpoints (channels, play, relay, ping, time, developer)
```

## Security

- Provider addresses, session pepper and stream URLs are only read on the server.
- Passwords use PBKDF2 with a random salt. Codes are hashed, expire in ten minutes and lock after five tries.
- Sessions are random 256 bit tokens, stored hashed, delivered in an HttpOnly `__Host-` cookie.
- Two step verification secrets are encrypted at rest; recovery codes are stored hashed and work once.
- The relay and ping endpoints require a session, are rate limited, only reach public hosts, and the relay only follows
  links it signed itself.
- Anything the browser receives can be read by the user. A direct stream address shown to a viewer can be seen in their
  network tab; protect streams at the source with token authentication when you can.

## Commands

```sh
bun run keys      asks for the GitHub token and the GitHub and Google sign in, explains each one, saves them on your computer
bun run fix       commits with clear messages, makes a release and tag, pushes to GitHub, sets up the database and deploys
bun run go        same, but Cloudflare builds from GitHub instead of deploying from your computer
bun run doctor    shows what works on the live site and what is still missing
```

Nothing is ever rewritten on GitHub. Each run only adds new commits and a new tag.
