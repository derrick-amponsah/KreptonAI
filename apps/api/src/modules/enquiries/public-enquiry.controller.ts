import { Body, Controller, Headers, HttpCode, Post } from "@nestjs/common";
import { ZodPipe } from "../../common/zod.pipe";
import { EnquiriesService } from "./enquiries.service";
import { EnquirySchema, type EnquiryInput } from "./enquiry.schema";

/** Called by published sites (through the edge). No sign-in; the site is found by host. */
@Controller("public/enquiries")
export class PublicEnquiryController {
  constructor(private readonly svc: EnquiriesService) {}

  @Post()
  @HttpCode(201)
  submit(@Headers("x-site-host") host: string, @Body(new ZodPipe(EnquirySchema)) body: EnquiryInput) {
    return this.svc.submit(host, body);
  }
}
