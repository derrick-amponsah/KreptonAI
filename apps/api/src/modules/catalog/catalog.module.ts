import { Module } from "@nestjs/common";
import { StorageService } from "../assets/storage.service";
import { ProductsController } from "./products.controller";
import { PublicStoreController } from "./public-store.controller";
import { PublicStoreService } from "./public-store.service";
import { StoreSettingsController } from "./store-settings.controller";
import { ProductsService } from "./products.service";
import { StoreSettingsService } from "./store-settings.service";

@Module({
  controllers: [ProductsController, StoreSettingsController, PublicStoreController],
  providers: [ProductsService, StoreSettingsService, PublicStoreService, StorageService],
  exports: [ProductsService, StoreSettingsService],
})
export class CatalogModule {}
