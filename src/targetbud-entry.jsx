import React from "react";
import { createRoot } from "react-dom/client";
import TargetBudHome from "./TargetBudHome.jsx";
import { getAppForHost } from "./siteforge-host-routing.js";

const root = document.getElementById("root");

if (getAppForHost(window.location.hostname) === "siteforge") {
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
