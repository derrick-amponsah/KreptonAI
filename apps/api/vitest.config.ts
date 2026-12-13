import { defineConfig } from "vitest/config";

// Integration tests need PostgreSQL with migrations and rls.sql applied (see CI).
export default defineConfig({ test: { include: ["test/**/*.spec.ts"], testTimeout: 30000, fileParallelism: false } });
