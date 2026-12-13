import { Global, Module } from "@nestjs/common";
import { QueueService } from "./queue.service";
import { SessionGuard } from "./session.guard";
import { ProjectAccessGuard } from "./project-access.guard";

@Global()
@Module({ providers: [QueueService, SessionGuard, ProjectAccessGuard], exports: [QueueService, SessionGuard, ProjectAccessGuard] })
export class CommonModule {}
