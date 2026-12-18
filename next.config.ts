import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  // The plan and migrations are read from disk at runtime. Include them in
  // the deployed server bundle so a published app can still see them.
  outputFileTracingIncludes: {
    "*": ["./plan/**/*", "./migrations/**/*"],
  },
};

export default nextConfig;
