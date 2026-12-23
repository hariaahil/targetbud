import React from "react";

export default function SeoComingSoon() {
  return (
    <>
      <div className="siteforge-coming-soon-banner" role="status">
        <span className="siteforge-coming-soon-logo">
          <img src="https://targetbud.com/favicon.svg" alt="" width="28" height="33" />
        </span>
        <span className="siteforge-coming-soon-message">
          <strong>TargetBud SEO is coming soon</strong>
          <small>Clearer website audits and practical SEO insights, powered by TargetBud.</small>
        </span>
        <span className="siteforge-coming-soon-pill">COMING SOON</span>
      </div>
      <main className="siteforge-empty-slate">
        <section className="siteforge-empty-slate-content" aria-labelledby="seo-coming-soon-title">
          <img className="siteforge-empty-slate-mark" src="https://targetbud.com/favicon.svg" alt="TargetBud" width="54" height="62" />
          <span className="siteforge-empty-slate-eyebrow">SEO TOOLS BY TARGETBUD</span>
          <h1 id="seo-coming-soon-title">SEO tools are coming soon.</h1>
          <p>Website audits, technical SEO checks and actionable insights are on their way.</p>
          <span className="siteforge-empty-slate-indicator"><i /><i /><i /></span>
        </section>
        <footer className="siteforge-empty-slate-footer">© {new Date().getFullYear()} TargetBud</footer>
      </main>
    </>
  );
}
