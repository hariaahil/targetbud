# TargetBud production release checklist

This checklist is a required release gate for the production Worker.

## Required GitHub Actions secrets

Add or rotate these in **Repository → Settings → Secrets and variables → Actions**. Never paste secret values into chat, commit them, or place them in Wrangler vars.

| GitHub secret | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Deploy the Worker |
| `CLOUDFLARE_ACCOUNT_ID` | Target Cloudflare account |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase access |
| `CRON_SECRET` | Authenticate scheduled jobs |
| `OPENROUTER_API_KEY` | Server-side AI provider access |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google OAuth token exchange |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | Encrypt stored Google tokens |

## Rotate credentials previously present in tracked Wrangler configuration

The repository is private, but the old credential values remain in Git history. Treat them as exposed and rotate them before production deployment:

1. Rotate the Supabase service-role credential in the Supabase project and update `SUPABASE_SERVICE_ROLE_KEY`.
2. Rotate the Google OAuth client secret in Google Cloud and update `GOOGLE_OAUTH_CLIENT_SECRET`.
3. Revoke the old OpenRouter key, create a new one, and update `OPENROUTER_API_KEY`.
4. Generate a new high-entropy `CRON_SECRET`.
5. Generate a new high-entropy `GOOGLE_TOKEN_ENCRYPTION_KEY`. Existing Google tokens encrypted with the old key may no longer decrypt; plan to invalidate and reconnect those Google integrations after rotation.

Do not deploy the release until all seven secrets exist in GitHub Actions. The production workflow validates them and binds them as Cloudflare Worker secrets. The current Cloudflare secret-binding inventory was empty when this checklist was prepared.

## Release sequence

1. Restore GitHub Actions billing/spending-limit eligibility so validation workflows can start.
2. Add/rotate the secrets listed above.
3. Confirm PR validation and the Cloudflare Workers Build check pass.
4. Merge the production cleanup PR to `main`; the production workflow runs on the main-branch push.
5. Confirm the Worker health endpoint reports `ready: true` and an empty `missingSecrets` list.
6. Browser-test `https://targetbud.com` and `https://insights.targetbud.com`, including Projects, Dashboard, Site Audit and On-page tools.

The production workflow's manual dispatch requires the confirmation value `DEPLOY`. Never bypass its tests, audit, dry-run, secret preflight or post-deploy health check.
