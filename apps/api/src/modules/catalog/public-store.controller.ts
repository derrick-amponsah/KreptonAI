import { Controller, Get, Param } from "@nestjs/common";
import { PublicStoreService } from "./public-store.service";

/** Public storefront data for a live site, by its hosted subdomain. No sign-in. */
@Controller("public/sites")
export class PublicStoreController {
  constructor(private readonly svc: PublicStoreService) {}

  @Get(":subdomain/store")
  store(@Param("subdomain") subdomain: string) {
    return this.svc.store(subdomain);
  }
}
