#!/bin/sh
# One-shot setup for the container stack. Safe to run again: seeding is skipped once a user exists.
set -e
cd /app/packages/db

# podman-compose does not honour depends_on conditions, so wait for PostgreSQL here.
echo "Waiting for PostgreSQL..."
i=0
until node -e "const{Client}=require('pg');const c=new Client({connectionString:process.env.DATABASE_ADMIN_URL});c.connect().then(()=>c.end()).catch(()=>process.exit(1))"; do
  i=$((i+1)); [ "$i" -ge 60 ] && { echo "PostgreSQL not reachable"; exit 1; }
  sleep 2
done

echo "Pushing schema..."
DATABASE_URL="$DATABASE_ADMIN_URL" pnpm exec prisma db push --skip-generate

echo "Applying roles and row-level security..."
pnpm exec tsx scripts/apply-rls.ts

echo "Creating storage buckets..."
NODE_PATH=/app/node_modules node /app/docker/create-buckets.cjs

USERS=$(node -e "
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
c.connect().then(() => c.query('select count(*)::int as n from users')).then(r => { console.log(r.rows[0].n); return c.end(); });
")
if [ "$USERS" = "0" ]; then
  echo "Seeding demo data..."
  pnpm exec tsx scripts/seed.ts
else
  echo "Users already exist; skipping seed."
fi
# Test accounts for each app flow. Accounts that already exist are skipped.
pnpm exec tsx scripts/seed-flow.ts
# Sites, customers, messages, discounts, orders and visits for the dashboard screens. Skipped once seeded.
pnpm exec tsx scripts/seed-dashboard.ts
echo "Setup complete."
