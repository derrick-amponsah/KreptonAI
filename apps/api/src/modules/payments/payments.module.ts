import { Module } from "@nestjs/common";
import { WebhookController } from "./webhook.controller";
import { PaymentsService } from "./payments.service";

@Module({ controllers: [WebhookController], providers: [PaymentsService], exports: [PaymentsService] })
export class PaymentsModule {}
