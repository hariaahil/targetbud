import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import {fileURLToPath} from "node:url";
export default defineConfig({plugins:[react()],build:{rolldownOptions:{input:{main:fileURLToPath(new URL("./index.html",import.meta.url)),seoAnalyzer:fileURLToPath(new URL("./seo-analyzer.html",import.meta.url))}}}});
