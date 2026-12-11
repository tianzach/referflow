import "dotenv/config";
import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * DB-backed integration tests (`npm run test:integration`). They need DATABASE_URL pointing at a
 * migrated database, so they are kept out of `npm test`. CI runs them in the E2E job, next to
 * its Postgres service.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    // One file at a time: the files share one database.
    fileParallelism: false,
    testTimeout: 20_000,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
