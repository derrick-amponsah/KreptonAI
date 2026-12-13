import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import { env } from "../config/env";

export const QUEUES = {
  ai: "ai-generation",
  publish: "publish-build",
  domains: "domain-verify",
  webhooks: "payment-webhooks",
  notify: "notifications",
} as const;

/** Producers for background jobs. Workers live in apps/worker. */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly connection = { url: env.REDIS_URL };
  private readonly queues = new Map<string, Queue>();

  private q(name: string) {
    if (!this.queues.has(name)) this.queues.set(name, new Queue(name, { connection: this.connection }));
    return this.queues.get(name)!;
  }

  add(queue: keyof typeof QUEUES, name: string, data: object, jobId?: string) {
    return this.q(QUEUES[queue]).add(name, data, {
      jobId, attempts: 5, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: 1000,
    });
  }

  async onModuleDestroy() {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
  }
}
