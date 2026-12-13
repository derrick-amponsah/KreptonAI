import { Module } from "@nestjs/common";
import { PreviewModule } from "../preview/preview.module";
import { PublishingController } from "./publishing.controller";
import { PublishingService } from "./publishing.service";

@Module({ imports: [PreviewModule], controllers: [PublishingController], providers: [PublishingService] })
export class PublishingModule {}
