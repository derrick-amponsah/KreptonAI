import { Module } from "@nestjs/common";
import { ReleaseHistoryController } from "./release-history.controller";

@Module({ controllers: [ReleaseHistoryController], providers: [], exports: [] })
export class AuditModule {}
