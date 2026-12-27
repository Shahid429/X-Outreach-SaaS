import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  // Loads its own .wasm file from disk, which bundling would break.
  serverExternalPackages: ["@xdevplatform/chat-xdk-server"],
};

export default nextConfig;
