import { Queue } from "bullmq";

export const connection = { url: process.env.REDIS_URL ?? "redis://localhost:6379" };

export const QUEUES = {
  ai: "ai-generation",
  publish: "publish-build",
  domains: "domain-verify",
  webhooks: "payment-webhooks",
  notify: "notifications",
} as const;

export const notifyQueue = new Queue(QUEUES.notify, { connection });
