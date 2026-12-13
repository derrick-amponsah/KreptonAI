import { Module } from "@nestjs/common";
import { PagesController } from "./pages.controller";
import { SectionsController } from "./sections.controller";
import { PagesService } from "./pages.service";
import { SectionsService } from "./sections.service";

@Module({ controllers: [PagesController, SectionsController], providers: [PagesService, SectionsService], exports: [PagesService, SectionsService] })
export class ContentModule {}
