# TIKBOOK

A creator-first social platform foundation. This repository is separate from HelpNearby.

## Product direction
- Responsive web experience designed for mobile first
- Creator profiles and public handles
- Feed for text, photo and short-video posts
- Likes, comments, follows, discovery and notifications
- Reporting, blocking and moderation foundations
- Secure authentication and server-side authorization before production

## Architecture
- Cloudflare Workers + Workers Static Assets for the web app and API
- Cloudflare D1 for relational records
- Cloudflare R2 for user-uploaded media
- GitHub as the source of truth

## Current status
This is the initial interface and schema foundation. The current browser interactions are a front-end prototype only; authentication, uploads, feed persistence and social actions are not yet connected to a backend.

## Development roadmap
1. Establish the responsive interface and design system.
2. Add a Cloudflare Worker API and D1 schema/migrations.
3. Implement secure registration, login, sessions and profiles.
4. Implement posts, follows, likes and comments.
5. Add R2 media uploads, moderation, reporting and notifications.
6. Test, secure and deploy; then connect a custom domain.

Never commit passwords, API tokens, session secrets or private user data.
