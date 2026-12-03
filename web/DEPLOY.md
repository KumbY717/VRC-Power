# Deploying VRC (events and places launch)

Power banks and payments are switched off by default (`lib/features.ts`). Nothing was removed; set
`NEXT_PUBLIC_FEATURE_POWERBANKS=1` / `NEXT_PUBLIC_FEATURE_PAYMENTS=1` and redeploy to turn them on.

## Environment (production)
- `DATABASE_URL`  hosted Postgres connection string (e.g. Neon; add `?sslmode=require`)
- `AUTH_SECRET`   32+ random characters
- `APP_URL` and `NEXT_PUBLIC_APP_URL`  the public https address, no trailing slash
- `EMAIL_MODE=brevo|resend`, `EMAIL_FROM`, and the matching API key (sign-up codes are emailed)
- `NEXT_PUBLIC_SHOW_DEMO=0`; leave `DEV_TOOLS` unset
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ chars) for the first admin
- Google sign-in: add `<APP_URL>/api/auth/google/callback` to the allowed redirect URIs

## Commands
- Build: `npm run build:prod`   (switches Prisma to Postgres, then `next build`)
- Start: `npm start`
- First time only, against the production DB: `npm run db:push:prod` then `npm run seed:prod`
- Health check: `/api/health`

## Notes
- Posters, covers and avatars are stored in the database; a free 1 GB database fills up with many images.
- Rate limits and sessions live in the database too, so the app works on serverless hosts.
