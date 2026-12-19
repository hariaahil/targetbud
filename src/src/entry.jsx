import React from "react";
import { createRoot } from "react-dom/client";

const isDigitalMarketing = location.hostname === "digitalmarketing.targetbud.com" || location.pathname.startsWith("/digital-marketing");
if (isDigitalMarketing) {
  document.documentElement.lang = "en";
  document.title = "Free Digital Marketing Tools & Guides | TargetBud";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = "Free SEO tools, practical digital marketing guides and resources to help small businesses grow online.";
  import("./DigitalMarketing.jsx").then(({ default: DigitalMarketing }) => {
    createRoot(document.getElementById("root")).render(<DigitalMarketing />);
  });
} else {
  import("./main.jsx");
}
