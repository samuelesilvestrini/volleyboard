import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pg"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
