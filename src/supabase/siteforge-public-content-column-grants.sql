-- Applied to the SiteForge production database in migration
-- 20261213190610_siteforge_public_content_column_grants.
--
-- Public storefront reads are constrained by existing RLS policies:
-- only published stores/pages and active products are visible.
-- Grant only the display/query columns required by the public storefront.
-- Do not grant internal product cost or other merchant-only fields.

GRANT SELECT (id, tenant_id, name, slug, status, theme_config)
ON TABLE public.stores TO anon;

GRANT SELECT (id, tenant_id, store_id, title, description, images, seo, status)
ON TABLE public.products TO anon;

GRANT SELECT (id, tenant_id, product_id, title, price_minor, is_default)
ON TABLE public.product_variants TO anon;
