import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

// Applies prisma/rls.sql with an admin connection. Safe to run repeatedly.
async function main() {
  const sql = readFileSync(join(__dirname, "../prisma/rls.sql"), "utf8");
  const client = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await client.connect();
  try {
    await client.query(sql);
    console.log("Row-level security applied.");
  } finally {
    await client.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
