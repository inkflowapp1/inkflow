import type { NextConfig } from "next";

const isStatic = process.env.BUILD_STATIC === "1";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  output: isStatic ? "export" : "standalone",
  trailingSlash: isStatic ? true : false,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
