import React from "react";

export default function SiteForgeComingSoon() {
  return (
    <>
      <div className="siteforge-coming-soon-banner" role="status">
        <span className="siteforge-coming-soon-logo">
          <img src="https://targetbud.com/favicon.svg" alt="" width="28" height="33" />
        </span>
        <span className="siteforge-coming-soon-message">
          <strong>SiteForge is coming soon</strong>
          <small>A new way to build your online presence, powered by TargetBud.</small>
        </span>
        <span className="siteforge-coming-soon-pill">COMING SOON</span>
      </div>
      <main className="siteforge-empty-slate">
        <section className="siteforge-empty-slate-content" aria-labelledby="siteforge-coming-soon-title">
          <img className="siteforge-empty-slate-mark" src="https://targetbud.com/favicon.svg" alt="TargetBud" width="54" height="62" />
          <span className="siteforge-empty-slate-eyebrow">SITEFORGE BY TARGETBUD</span>
          <h1 id="siteforge-coming-soon-title">SiteForge is coming soon.</h1>
          <p>A simpler way to create and manage beautiful websites is on its way.</p>
          <span className="siteforge-empty-slate-indicator"><i /><i /><i /></span>
        </section>
        <footer className="siteforge-empty-slate-footer">© {new Date().getFullYear()} TargetBud</footer>
      </main>
    </>
  );
}
