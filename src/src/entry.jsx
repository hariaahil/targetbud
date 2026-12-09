import React from "react";
import { createRoot } from "react-dom/client";

const isDigitalMarketing = location.hostname === "digitalmarketing.targetbud.com" || location.pathname.startsWith("/digital-marketing");
if (isDigitalMarketing) {
  document.documentElement.lang = "en";
  import("./DigitalMarketing.jsx").then(({ default: DigitalMarketing }) => {
    createRoot(document.getElementById("root")).render(<DigitalMarketing />);
  });
} else {
  import("./main.jsx");
}
