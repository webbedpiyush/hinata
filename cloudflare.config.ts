import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "hinata",
    compatibilityDate: "2026-12-17",
    observability: {
      enabled: true,
    },
    // A static site: every request is served from the built assets.
    assets: {
      notFoundHandling: "single-page-application",
    },
    // Cloudflare creates the DNS record and certificate for this hostname.
    domains: ["hinata.piyushtiwari.engineer"],
  },
} satisfies CloudflareConfig;
