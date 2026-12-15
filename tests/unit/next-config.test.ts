import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

/**
 * #50: the Agent SDK finds Claude Code's native binary through a package name it builds at run
 * time, which file tracing can't follow. Without these settings, Vercel deploys the new-request
 * page without the binary, and every assistant run on the live site fails.
 */
describe("next.config: the assistant's Claude Code binary is deployed", () => {
  it("traces the Linux x64 binary package into the new-request page", () => {
    expect(nextConfig.outputFileTracingIncludes?.["/candidate/requests/new"]).toContain(
      "./node_modules/@anthropic-ai/claude-agent-sdk-linux-x64/**/*",
    );
  });

  it("keeps the SDK out of the bundle, so it can find the binary in node_modules", () => {
    expect(nextConfig.serverExternalPackages).toContain("@anthropic-ai/claude-agent-sdk");
  });
});
