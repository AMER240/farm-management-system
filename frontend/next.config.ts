import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page sits behind login and loads its data in the browser, so there is
  // nothing to cache on the server. Cache Components would also keep visited
  // pages mounted, which preserves open dialogs and form drafts across logout.
  cacheComponents: false,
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
