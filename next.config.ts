import type { NextConfig } from "next";

const IMMUTABLE_CACHE_HEADER = [
  {
    key: "Cache-Control",
    value: "public, max-age=31536000, immutable",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/models/:path*",
        headers: IMMUTABLE_CACHE_HEADER,
      },
      {
        source: "/audio/:path*",
        headers: IMMUTABLE_CACHE_HEADER,
      },
      {
        source: "/draco/:path*",
        headers: IMMUTABLE_CACHE_HEADER,
      },
      {
        source: "/fonts/:path*",
        headers: IMMUTABLE_CACHE_HEADER,
      },
    ];
  },
};

export default nextConfig;
