import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import { defineConfig } from "astro/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { removeAstroAttributes } from "./scripts/remove-astro-attributes";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** GitHub Pages project URL uses a subpath; local `astro dev` should live at `/`. */
const dev = process.argv.includes("dev");
const siteBase = "/mcp-servers-directory";

export default defineConfig({
  site: "https://khasky.github.io/mcp-servers-directory",
  base: dev ? "/" : siteBase,
  integrations: [
    react(),
    tailwind({ applyBaseStyles: true }),
    sitemap({
      filter: (page) => !page.includes("/pagefind-corpus"),
    }),
    removeAstroAttributes(),
  ],
  output: "static",
  build: {
    inlineStylesheets: "auto",
  },
  vite: {
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: undefined,
        },
      },
    },
  },
});
