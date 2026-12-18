import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  // Dev is bound to 0.0.0.0, which allows localhost but not 127.0.0.1.
  // Without this, opening the documented URL never hydrates.
  allowedDevOrigins: ["127.0.0.1"],
  // The plan and migrations are read from disk at runtime. Include them in
  // the deployed server bundle so a published app can still see them.
  outputFileTracingIncludes: {
    "*": ["./plan/**/*", "./migrations/**/*"],
  },
};

export default nextConfig;
