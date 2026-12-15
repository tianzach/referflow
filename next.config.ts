import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The Agent SDK starts Claude Code as a native child process, so Node must load it from
  // node_modules at run time instead of Next bundling it (#50).
  serverExternalPackages: ["@anthropic-ai/claude-agent-sdk"],
  // The SDK finds that binary through a package name it builds at run time
  // (`@anthropic-ai/claude-agent-sdk-<os>-<arch>`), so file tracing can't see it and Vercel
  // deployed the page without it. Only the new-request page runs the assistant, and Vercel
  // functions run on x64 Linux with glibc. The binary is about 300 MB, so this one page deploys
  // as a Vercel large function (over the standard 250 MB limit).
  outputFileTracingIncludes: {
    "/candidate/requests/new": ["./node_modules/@anthropic-ai/claude-agent-sdk-linux-x64/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
