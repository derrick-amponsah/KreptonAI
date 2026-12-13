# Running Krepton AI in the cloud (GitHub Codespaces)

Nothing runs on your PC: the database, containers, builds and dev servers all run on a GitHub machine.

## Start
1. Open https://github.com/derrick-amponsah/KreptonAI
2. Click **Code › Codespaces › Create codespace on main**. Choose the **4-core** machine.
3. Wait a few minutes. The first start installs packages and builds the images in the cloud.
4. When the **Ports** tab shows port 3100, open it. Sign in with `ama@example.com` / `demo-password-1`.

Other ports: 8025 (test emails), 9101 (file storage console), 4100 (API).

## Stop (so you don't use up the free hours)
- Close the browser tab, then in GitHub go to **Codespaces** and press **Stop codespace**. A stopped codespace keeps its data.
- Codespaces stop by themselves after 30 minutes idle.

## Notes
- Free allowance: personal GitHub accounts get a monthly quota of core-hours and storage. A 4-core machine uses it twice as fast as a 2-core one. Check GitHub's current limits under Settings › Billing.
- Test accounts are listed in packages/db/scripts/seed-flow.ts (password `demo-password-1`).
- Email links in test emails point at localhost; open the Mailpit port and copy the link path onto your codespace address.
