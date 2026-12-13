import { Controller, Headers, HttpCode, Param, Post, Req, type RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import { paymentProvider } from "@krepton/domain";
import { DomainError } from "@krepton/shared";
import { QueueService } from "../../common/queue.service";

/**
 * Provider webhooks (PAY-03). The signature is checked on the raw bytes here; the event is
 * then queued and applied exactly once by the worker (apply-payment-event.ts).
 * We return 200 quickly so the provider doesn't retry needlessly.
 */
@Controller("webhooks/payments")
export class WebhookController {
  constructor(private readonly queues: QueueService) {}

  @Post(":provider")
  @HttpCode(200)
  async receive(@Param("provider") name: string, @Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
    const provider = paymentProvider(name);
    const raw = req.rawBody;
    if (!raw || !provider.verifyWebhook(raw, headers)) throw new DomainError("bad_signature", "Invalid signature", 401);
    const event = provider.parseWebhook(raw);
    await this.queues.add("webhooks", "apply", { provider: name, event: { ...event, amountMinor: event.amountMinor.toString() } }, `evt:${event.providerEventId}`);
    return { received: true };
  }
}
