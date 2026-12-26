import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const backend = (process.env.FACTORY_API_ORIGIN || "http://127.0.0.1:5000").replace(/\/$/, "");
    return [{ source: "/api/factory/:path*", destination: `${backend}/api/factory/:path*` }];
  },
};

export default nextConfig;
