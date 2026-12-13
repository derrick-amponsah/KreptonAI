import { Module } from "@nestjs/common";
import { AnalyticsController, PublicEventsController } from "./analytics.controller";
import { AnalyticsService } from "./analytics.service";

@Module({ controllers: [PublicEventsController, AnalyticsController], providers: [AnalyticsService], exports: [AnalyticsService] })
export class AnalyticsModule {}
