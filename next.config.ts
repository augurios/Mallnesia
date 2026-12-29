import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import { version } from "./package.json";

// The build's stamp for bug reports (src/app/bug-report.ts): version and short commit, "+dirty" with uncommitted changes.
const commit = (() => {
  try {
    return execSync("git rev-parse --short HEAD").toString().trim() + (execSync("git status --porcelain").toString().trim() ? "+dirty" : "");
  } catch {
    return "nogit";
  }
})();

const nextConfig: NextConfig = {
  output: "export",
  env: { NEXT_PUBLIC_BUILD: `${version}-${commit}` },
  images: { unoptimized: true },
  trailingSlash: true,
  // Relative URLs so the exported folder works from any subpath (itch.io). Dev serves from "/".
  assetPrefix: process.env.NODE_ENV === "production" ? "./" : undefined,
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
};

export default nextConfig;
