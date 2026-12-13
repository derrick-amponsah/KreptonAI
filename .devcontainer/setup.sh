#!/usr/bin/env bash
# Runs once when the cloud workspace is created. Everything happens in GitHub's cloud machine, not on your PC.
set -e
corepack enable
corepack prepare pnpm@9.12.0 --activate
# .env is not in git. Start from the example, with the ports this project's compose file uses.
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i 's#^REDIS_URL=.*#REDIS_URL=redis://localhost:6380#; s#^API_PUBLIC_URL=.*#API_PUBLIC_URL=http://localhost:4100#; s#^WEB_PUBLIC_URL=.*#WEB_PUBLIC_URL=http://localhost:3100#' .env
fi
pnpm install --frozen-lockfile
