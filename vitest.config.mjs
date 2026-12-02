import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));
for (const file of [".env.local", ".env"]) {
  if (existsSync(path.join(root, file))) loadEnvFile(path.join(root, file));
}

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${root}/` },
      { find: "server-only", replacement: path.join(root, "tests/stubs/server-only.js") },
    ],
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.js"],
    globalSetup: ["tests/global-setup.mjs"],
    setupFiles: ["tests/setup.mjs"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      MAIL_TRANSPORT: "memory",
      REDIS_URL: "",
      TRUST_PROXY: "false",
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: ".storage-test",
      MALWARE_SCANNER: "builtin",
      RECEIPT_PROCESSING: "inline",
      OCR_ENGINE: "tesseract",
    },
  },
});
