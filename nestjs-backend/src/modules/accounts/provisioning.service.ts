/**
 * Creates the account-type profile (and wallet for companies) in the same
 * transaction that creates the member, so every marketplace member always
 * has exactly one profile row.
 */
import { Injectable } from "@nestjs/common";
import type { AccountType } from "@prisma/client";
import type { Tx } from "../../core/prisma/prisma.service";
import { CompanyService } from "../company/company.service";
import { TalentService } from "../talent/talent.service";

export interface ProvisionSeed {
  name?: string;
  workEmail?: string;
}

export function splitFullName(name?: string): {
  firstName: string;
  lastName: string;
} {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

@Injectable()
export class ProvisioningService {
  constructor(
    private readonly talent: TalentService,
    private readonly company: CompanyService,
  ) {}

  async provision(
    tx: Tx,
    memberId: string,
    accountType: AccountType,
    seed?: ProvisionSeed,
  ): Promise<string> {
    return accountType === "TALENT"
      ? this.talent.createProfile(tx, memberId, seed)
      : this.company.createProfile(tx, memberId, seed);
  }
}
