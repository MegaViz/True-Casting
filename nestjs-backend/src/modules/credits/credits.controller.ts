/** Company wallet and ledger: GET /api/v1/credits/wallet, /ledger. */
import { Controller, Get } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { AccountType } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ApiDoc, ZQuery } from "../../common/decorators/validation.decorators";
import { cursorQuery } from "../../common/dto/common.dto";
import { CreditsService } from "./credits.service";

const ledgerQuery = z.object(cursorQuery).strict();

@AccountType("COMPANY")
@Controller("api/v1/credits")
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}

  @ApiDoc({
    summary: "Wallet balance (always read from Postgres)",
    tags: ["credits"],
  })
  @Get("wallet")
  async wallet(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: await this.credits.wallet(user.companyId as string),
    };
  }

  @ApiDoc({ summary: "Credit ledger, newest first", tags: ["credits"] })
  @Get("ledger")
  async ledger(
    @CurrentUser() user: AuthUser,
    @ZQuery(ledgerQuery) query: z.infer<typeof ledgerQuery>,
  ) {
    return {
      success: true,
      data: await this.credits.ledger(
        user.companyId as string,
        query.cursor,
        query.limit,
      ),
    };
  }
}
