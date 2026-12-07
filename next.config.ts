import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the Postgres driver out of the bundler; it runs in the Node runtime.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
