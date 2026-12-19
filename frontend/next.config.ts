import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Production: a static export (`out/`) that the Rust panel serves itself on
// the server it manages. Dev: `next dev` proxies /api to the backend on :8080.
const nextConfig: NextConfig = {
  ...(isDev ? {} : { output: "export" as const }),
  images: { unoptimized: true },
  allowedDevOrigins: ["localhost", "127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isDev
    ? {
        async rewrites() {
          return [{ source: "/api/:path*", destination: "http://127.0.0.1:8080/api/:path*" }];
        },
      }
    : {}),
};

export default nextConfig;
