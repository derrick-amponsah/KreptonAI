import { Module } from "@nestjs/common";
import { PublicEnquiryController } from "./public-enquiry.controller";
import { InboxController } from "./inbox.controller";
import { EnquiriesService } from "./enquiries.service";

@Module({ controllers: [PublicEnquiryController, InboxController], providers: [EnquiriesService], exports: [EnquiriesService] })
export class EnquiriesModule {}
