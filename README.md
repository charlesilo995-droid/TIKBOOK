# TIKBOOK

TIKBOOK is a creator-first social platform with a responsive web app, API backend, relational database and externally hosted user media.

## GitHub source of truth

This repository is the source-code and documentation home for TIKBOOK.

- Frontend: `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest`, `tikbook-icon.svg`
- API backend: `worker.js` (synced from the deployed `tikbook-api` Worker on 2026-12-02)
- Exact deployed frontend Worker bundle: `web-worker.js` (contains the same frontend assets as the separate source files; regenerate it whenever those files change)
- Cloudflare deployment configuration: `wrangler.api.toml` and `wrangler.web.toml` (secret values are intentionally excluded)
- Database schema: `database/schema.sql` and `database/migrations/0001_cloudflare_current_schema.sql` (schema-only snapshots from the live D1 database on 2026-12-02)
- Ignore rules: `.gitignore` excludes local environment files, secrets and build output.

## Live architecture

| Component | Production resource | Purpose |
|---|---|---|
| Website | Cloudflare Worker `tikbook-web` | Serves the frontend files |
| API | Cloudflare Worker `tikbook-api` | Authentication, profiles, posts, social actions, messaging, marketplace and related APIs |
| Database | Cloudflare D1 `tikbook-db` | User accounts, posts, stories, messages, products, shops and other application records |
| User media | Cloudinary via the Cloudflare `CLOUDINARY_URL` secret | Uploaded profile images, photos and videos |
| Source control | GitHub `charlesilo995-droid/TIKBOOK`, branch `main` | Version history for code and documentation |

The Cloudflare Worker named `tikbook` is also present in the account. The current website URL is served by `tikbook-web`; do not assume the older `tikbook` Worker is the active website without checking its routes and deployment.

## Important backup and privacy boundary

GitHub contains the application source code and schema definitions. It does **not** contain production database records or the uploaded user-media library.

- D1 contains private and live application records. Do not commit raw production database exports to this repository.
- ImageKit stores uploaded media. The repository contains the app's media integration, not copies of every user-uploaded image/video.
- Cloudflare secrets (including the ImageKit private key and TIKBOOK 2FA key) must remain in Cloudflare secret bindings. Never copy secret values into GitHub.
- This repository is currently public. Do not add personal data, session tokens, passwords, private media, database dumps or secrets. Consider making the repository private if the source code itself should not be public.

## Rebuild and deployment notes

1. Clone this repository and use the `main` branch.
2. Configure a Cloudflare Worker named `tikbook-api` with the D1 binding `DB`, AI binding `AI`, and the required secret bindings. Keep `CLOUDINARY_URL` and `SUPABASE_SECRET_KEY` in Cloudflare secrets, never in source files.
3. Apply reviewed database migrations only to a new or intentionally migrated database. The schema snapshots are not a command to overwrite production.
4. Regenerate the frontend bundle with `node scripts/build-web-worker.mjs`, then install Wrangler and deploy separately with `npx wrangler deploy --config wrangler.api.toml` and `npx wrangler deploy --config wrangler.web.toml`. Set `CLOUDINARY_URL` and `SUPABASE_SECRET_KEY` as Cloudflare secrets before deploying the API. The frontend Worker is `tikbook-web`.
5. Keep uploaded media in ImageKit unless a separately planned media migration is performed.

## Current scope

The deployed API includes authentication and sessions, creator profiles, posts and media upload signing, follows and follow requests, likes, comments, stories, messaging, notifications, reports and moderation, referrals, marketplace shops/products/orders, creator tools and promotion request workflows. Actual feature availability depends on each API route and its current integrations.

## Security

Never commit passwords, API tokens, session secrets, private user data, database exports or uploaded customer media. Keep local secrets in ignored `.env` / `.dev.vars` files and production secrets in Cloudflare secret bindings.
