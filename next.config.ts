import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  turbopack: {
    // Avoid ambiguity from unrelated lockfiles in parent directories
    // (e.g. ~/package-lock.json) — pin the workspace root explicitly.
    root: __dirname,
  },
};

export default nextConfig;
