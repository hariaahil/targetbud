import React from "react";
import { createRoot } from "react-dom/client";
import TargetBudHome from "./TargetBudHome.jsx";
import { getAppForHost } from "./siteforge-host-routing.js";

const root = document.getElementById("root");

if (getAppForHost(window.location.hostname) === "siteforge") {
  document.title = "SiteForge — AI Website Builder | TargetBud";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", "Create and manage websites with SiteForge's AI-powered website builder.");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", "https://site.targetbud.com/");
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", "SiteForge — AI Website Builder");
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", "Create and manage websites with SiteForge's AI-powered website builder.");
  import("./src/main.jsx").catch((error) => {
    console.error("SiteForge failed to load", error);
    createRoot(root).render(
      <main role="alert" style={{ padding: 32, fontFamily: "sans-serif" }}>
        <h1>SiteForge is temporarily unavailable</h1>
        <p>Please refresh the page. If the problem continues, try again later.</p>
      </main>
    );
  });
} else {
  createRoot(root).render(
    <React.StrictMode>
      <TargetBudHome />
    </React.StrictMode>
  );
}
