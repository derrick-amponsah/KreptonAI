import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module";
import { PublicCheckoutController } from "./public-checkout.controller";
import { CheckoutService } from "./checkout.service";

@Module({ imports: [PaymentsModule], controllers: [PublicCheckoutController], providers: [CheckoutService] })
export class CheckoutModule {}
