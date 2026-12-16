import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page sits behind login and loads its data in the browser, so there is
  // nothing to cache on the server. Cache Components would also keep visited
  // pages mounted, which preserves open dialogs and form drafts across logout.
  cacheComponents: false,
  // A streamed notFound() inside AuthGate can still send HTTP 200.
  rewrites() {
    return {
      beforeFiles:
        process.env.NODE_ENV === "production" ? [{ source: "/ui-kit", destination: "/404" }] : [],
      afterFiles: [],
      fallback: [],
    };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
