import { Body, Controller, Get, Headers, HttpCode, Param, Post } from "@nestjs/common";
import { ZodPipe } from "../../common/zod.pipe";
import { PaymentsService } from "../payments/payments.service";
import { CheckoutService } from "./checkout.service";
import { CheckoutSchema, PaySchema, QuoteSchema, type CheckoutInput, type PayInput, type QuoteInput } from "./checkout.schema";

/** Public shopper endpoints, reached through the published site. */
@Controller("public/checkout")
export class PublicCheckoutController {
  constructor(private readonly checkout: CheckoutService, private readonly payments: PaymentsService) {}

  @Post()
  create(@Headers("x-site-host") host: string, @Body(new ZodPipe(CheckoutSchema)) body: CheckoutInput) {
    return this.checkout.createOrder(host, body);
  }

  /** Totals for a basket before an order is created (declared before :orderId routes). */
  @Post("quote")
  @HttpCode(200)
  quote(@Headers("x-site-host") host: string, @Body(new ZodPipe(QuoteSchema)) body: QuoteInput) {
    return this.checkout.quote(host, body);
  }

  @Post(":orderId/pay")
  pay(@Param("orderId") orderId: string, @Body(new ZodPipe(PaySchema)) body: PayInput) {
    return this.payments.startAttempt(orderId, body);
  }

  @Get(":orderId")
  status(@Param("orderId") orderId: string) {
    return this.checkout.summary(orderId);
  }
}
