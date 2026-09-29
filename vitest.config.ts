import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// 테스트는 항상 로컬 .env를 로드 (DATABASE_URL 등)
try {
  process.loadEnvFile?.(fileURLToPath(new URL(".env", import.meta.url)));
} catch {
  /* .env 없으면 환경변수 그대로 사용 */
}

export default defineConfig({
  oxc: {
    jsx: { runtime: "automatic" },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    testTimeout: 20000,
  },
});
