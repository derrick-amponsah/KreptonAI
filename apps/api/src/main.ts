import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";
import { DomainErrorFilter } from "./common/domain-error.filter";
import { env } from "./config/env";

async function bootstrap() {
  // rawBody keeps the exact webhook bytes for signature checks (PAY-03).
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.use(cookieParser());
  app.useGlobalFilters(new DomainErrorFilter());
  app.enableCors({ origin: env.WEB_PUBLIC_URL, credentials: true });
  await app.listen(Number(process.env.PORT ?? 4000));
}
bootstrap();
