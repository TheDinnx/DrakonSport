Private tools. This folder is ignored by git and is never uploaded.

Create `.env` in the project root:

GITHUB_TOKEN=your_token

Commands (run from the project root):

bun run go                  everything in one command: env, check, commit, release, GitHub, database; Cloudflare builds from GitHub
bun run go --direct         same, but also deploys from this machine with wrangler instead of waiting for the Cloudflare build
bun run go "feat(x): text"  same, with your own commit message (flags: --skip-deploy --skip-check --public)
bun tools/fresh.ts          wipe all old commits, tags and releases; one conventional commit per file; force push
bun tools/fresh.ts --push-only  force push the already rebuilt history without rewriting again
bun tools/fresh.ts --no-push  same, local only (a backup bundle is saved next to the project first)
bun run check:data          test the scores data service and image service from your machine
bun tools/ship.ts           check, release, build, push to GitHub
bun tools/ship.ts --dry     everything except the push
bun tools/ship.ts --public  make the main repository public
bun tools/release.ts        only bump the version and write the changelog

Commit messages use type(scope): message. feat gives a minor version, fix/perf/refactor/style a patch,
type! or a BREAKING CHANGE line gives a major. A body line "ar: ..." adds the Arabic text of the entry.

Private developer page at /admin/
---------------------------------
It has no link anywhere. Without the right sign-in, /admin/ returns exactly what any unknown address returns.

Set these two as Cloudflare secrets first (sign in with the GitHub admin account, nothing else is needed for access):

bunx wrangler pages secret put DEV_PASSPHRASE --project-name drakonsport    a long passphrase only you know
bunx wrangler pages secret put VAULT_KEY --project-name drakonsport         32+ random characters, for example: openssl rand -hex 32

Then run the schema again so the new tables exist: bun run db:remote

Use: sign in with GitHub at /#/admin, open /admin/, enter the passphrase.
Save the Cloudflare API token (Pages edit permission) under Cloudflare, add your Account ID and project name
(drakonsport), press Send to Cloudflare, then redeploy. Values are encrypted with AES-256-GCM, are never shown
again, and the page locks itself after 30 minutes. Keep VAULT_KEY safe: without it saved values cannot be read.
VAULT_KEY, DEV_PASSPHRASE, GITHUB_CLIENT_SECRET, ADMIN_GITHUB_LOGIN, ADMIN_GITHUB_EMAIL and SESSION_PEPPER are never sent by the panel.
