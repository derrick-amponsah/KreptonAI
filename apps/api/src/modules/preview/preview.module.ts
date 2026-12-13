import { Module } from "@nestjs/common";
import { PreviewController } from "./preview.controller";
import { PrepublishChecksService } from "./prepublish-checks.service";
import { PreviewLinksService } from "./preview-links.service";

@Module({ controllers: [PreviewController], providers: [PrepublishChecksService, PreviewLinksService], exports: [PrepublishChecksService, PreviewLinksService] })
export class PreviewModule {}
