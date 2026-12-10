

## Preview build retry (2026-12-10)
- Cloudflare Workers Builds preview configuration now runs `bun run build` before `npx wrangler preview` from `/src`.
- PR #5 branch `fix/cloudflare-worker-config` is the preview candidate. Trigger and verify a preview build only; do not deploy production or change DNS.
