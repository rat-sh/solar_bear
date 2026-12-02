import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@inngest/agent-kit", "@modelcontextprotocol/sdk"],
};

export default nextConfig;
