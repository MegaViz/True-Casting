import {
  forwardRef,
  Injectable,
  Module,
  type OnModuleInit,
} from "@nestjs/common";
import { JobRegistry } from "../../core/queue/job-registry";
import { ChatCoreModule } from "../chat/chat.module";
import { CompanyModule } from "../company/company.module";
import { E2eeController } from "./e2ee.controller";
import { E2eeService } from "./e2ee.service";

/** E2EE Delivery Service logic, shared by the api (controller, gateway) and the worker. */
@Module({
  // forwardRef: chat.module.ts imports this file too (the gateway needs E2eeService).
  imports: [forwardRef(() => ChatCoreModule), CompanyModule],
  providers: [E2eeService],
  exports: [E2eeService],
})
export class E2eeCoreModule {}

@Module({
  imports: [E2eeCoreModule],
  controllers: [E2eeController],
})
export class E2eeModule {}

/** Worker: daily cleanup of acked handshakes and claimed key packages. */
@Injectable()
export class E2eeProcessor implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly e2ee: E2eeService,
  ) {}

  onModuleInit(): void {
    this.registry.register("e2ee.cleanup", async () => {
      await this.e2ee.cleanup();
    });
  }
}
