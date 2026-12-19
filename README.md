# TargetBud

TargetBud is a unified SaaS platform. SiteForge is its website-building module.

## Non-negotiable architecture
- One GitHub repository: `hariaahil/targetbud`
- One existing Vercel project: `siteforge-admin`
- One existing Supabase project (Mumbai region)
- Keep the existing production deployment and Supabase data intact while migrating.
- Canonical SiteForge domain: `https://siteforge.targetbud.com`
- Do not create separate public/admin applications or repositories.

## Application routes
- `/` — public SiteForge homepage
- `/templates` — template marketplace
- `/preview/:slug` — public template preview
- `/login`, `/signup` — authentication
- `/admin` — platform administration
- `/dashboard` — customer workspace
- `/builder/:siteId` — website editor

## Product modules
1. Public SiteForge marketplace and template previews.
2. Basic and Advanced website editor modes using one shared page model.
3. Shared Commerce Engine for products, variants, inventory, carts, checkout, orders, refunds, shipping and customer accounts.
4. Platform administration, tenant management, plans and analytics.

## Existing infrastructure to preserve
- Vercel project: `siteforge-admin` (Vite)
- Supabase project ref: `essqrkverkwwznymhsms` (Mumbai)
- Existing schema includes tenants, tenant_memberships, stores, products, product_variants, orders, site_pages and site_page_sections.
- Existing tenant-scoped RLS and published-site/page/section public-read policies must be reviewed before any schema change.
- Existing seeded store templates: Atelier, Volt, Daily Market, Glow, Haven and Foundry.

## Migration / safety rules
- Recover and inspect the existing source before replacing it.
- Preserve current production behavior until the replacement is built and tested.
- Never commit Supabase service-role keys, payment secrets, or customer data.
- Never store raw payment-card data; use provider tokenization and store provider references/status only.
- Make schema changes through reviewed, additive migrations; preserve tenant isolation and RLS.
- Verify build, authentication, public pages, tenant boundaries and commerce flows before production promotion.

## Recovery status (2026-12-09)
The current production deployment source tree contains:
- `src/index.html`
- `src/package.json`
- `src/src/main.jsx`
- `src/src/style.css`
- `src/vite.config.js`

The Vercel deployment file-content endpoint returned truncated contents for `main.jsx` and `style.css`. The built production JS and CSS assets are readable, but they are not a substitute for the complete editable source. Do not overwrite the existing Vercel project until the full source is recovered or a reviewed replacement is ready.
