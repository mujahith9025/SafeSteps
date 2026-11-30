import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    // -------------------------------------------------------------------------
    // Content Security Policy (CSP) Sources:
    // - Next.js: 'self', 'unsafe-inline', 'unsafe-eval' (hydration & runtime scripts)
    // - Supabase: https://*.supabase.co, wss://*.supabase.co (REST, Auth, Realtime)
    // - Fonts: https://fonts.googleapis.com, https://fonts.gstatic.com, data:
    // - AI Services: https://generativelanguage.googleapis.com, https://api.groq.com
    // - Strict isolation: frame-ancestors 'none', form-action 'self', base-uri 'self'
    // -------------------------------------------------------------------------
    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://generativelanguage.googleapis.com https://api.groq.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    // Start in Report-Only mode by default per Level 3 requirement; toggle to enforced via CSP_MODE=enforced
    const isEnforced = process.env.CSP_MODE === "enforced";
    const cspHeaderName = isEnforced ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";

    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "microphone=(self), camera=(), geolocation=(), browsing-topics=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: cspHeaderName,
            value: cspDirectives,
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
