import { defineConfig } from "vite";

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  base: "./",
  build: { target: "es2022" },
  plugins: [cloudflare()]
});
