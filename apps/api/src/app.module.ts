import { Module } from "@nestjs/common";
import { HealthController } from "./common/health.controller";
import { IdentityModule } from "./modules/identity/identity.module";
import { WorkspacesModule } from "./modules/workspaces/workspaces.module";
import { ProjectsModule } from "./modules/projects/projects.module";
import { RolesModule } from "./modules/roles/roles.module";
import { BriefsModule } from "./modules/briefs/briefs.module";
import { ContentModule } from "./modules/content/content.module";
import { AssetsModule } from "./modules/assets/assets.module";
import { AiModule } from "./modules/ai/ai.module";
import { ClaimsModule } from "./modules/claims/claims.module";
import { PreviewModule } from "./modules/preview/preview.module";
import { PublishingModule } from "./modules/publishing/publishing.module";
import { DomainsModule } from "./modules/domains/domains.module";
import { EnquiriesModule } from "./modules/enquiries/enquiries.module";
import { ContactModule } from "./modules/contact/contact.module";
import { CatalogModule } from "./modules/catalog/catalog.module";
import { CheckoutModule } from "./modules/checkout/checkout.module";
import { PaymentsModule } from "./modules/payments/payments.module";
import { OrdersModule } from "./modules/orders/orders.module";
import { AuditModule } from "./modules/audit/audit.module";
import { CustomersModule } from "./modules/customers/customers.module";
import { DiscountsModule } from "./modules/discounts/discounts.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import { CollectionsModule } from "./modules/collections/collections.module";
import { CommonModule } from "./common/common.module";

@Module({
  imports: [
    CommonModule, IdentityModule, WorkspacesModule, ProjectsModule, RolesModule, BriefsModule, ContentModule,
    AssetsModule, AiModule, ClaimsModule, PreviewModule, PublishingModule, DomainsModule, EnquiriesModule,
    ContactModule, CatalogModule, CheckoutModule, PaymentsModule, OrdersModule, AuditModule,
    CustomersModule, DiscountsModule, AnalyticsModule, CollectionsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
