import { Worker } from "bullmq";
import { QUEUES, connection } from "./queues";
import { aiGenerationJob } from "./jobs/ai-generation.job";
import { publishBuildJob } from "./jobs/publish-build.job";
import { domainVerifyJob } from "./jobs/domain-verify.job";
import { webhookJob } from "./jobs/webhook.job";
import { notificationJob } from "./jobs/notification.job";
import { startOutboxRelay } from "./loops/outbox-relay.loop";
import { startReconciliation } from "./loops/reconciliation.loop";
import { startStockRelease } from "./loops/stock-release.loop";

// Each queue has its own concurrency limit so a slow provider can't starve the others.
const workers = [
  new Worker(QUEUES.ai, aiGenerationJob, { connection, concurrency: 4 }),
  new Worker(QUEUES.publish, publishBuildJob, { connection, concurrency: 2 }),
  new Worker(QUEUES.domains, domainVerifyJob, { connection, concurrency: 4 }),
  new Worker(QUEUES.webhooks, webhookJob, { connection, concurrency: 8 }),
  new Worker(QUEUES.notify, notificationJob, { connection, concurrency: 8 }),
];
for (const w of workers) w.on("failed", (job, err) => console.error(`[${w.name}] job ${job?.id} failed:`, err.message));

startOutboxRelay();
startReconciliation();
startStockRelease();
console.log("Krepton worker running");
