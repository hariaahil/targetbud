-- Restrict direct access to SEO feature tables.
-- User-facing reads are owner-scoped by RLS. All writes are performed by
-- authenticated server endpoints using the service_role key.
revoke all privileges on table
  public.seo_agencies,
  public.seo_agency_clients,
  public.seo_backlink_projects,
  public.seo_backlink_snapshots,
  public.seo_competitor_projects,
  public.seo_competitor_snapshots,
  public.seo_crawl_jobs,
  public.seo_crawl_schedules
from anon, authenticated;

grant select on table
  public.seo_backlink_projects,
  public.seo_backlink_snapshots,
  public.seo_competitor_projects,
  public.seo_competitor_snapshots,
  public.seo_crawl_jobs,
  public.seo_crawl_schedules
to authenticated;
