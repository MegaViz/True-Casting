/**
 * Starts PostgreSQL 16 for the e2e suite (embedded binaries, random port)
 * unless E2E_DATABASE_URL points at one (CI service container), applies every
 * migration from zero and seeds reference data.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

declare global {
  var __E2E_PG__: EmbeddedPostgres | undefined;
}

async function startEmbedded(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tc-e2e-pg-"));
  const port = 55_000 + Math.floor(Math.random() * 5_000);
  const instance = new EmbeddedPostgres({
    databaseDir: dir,
    user: "tc",
    password: "tc",
    port,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => undefined,
  });
  await instance.initialise();
  await instance.start();
  await instance.createDatabase("tc_e2e");
  globalThis.__E2E_PG__ = instance;
  return `postgresql://tc:tc@127.0.0.1:${port}/tc_e2e`;
}

export default async function globalSetup(): Promise<void> {
  const url = process.env.E2E_DATABASE_URL ?? (await startEmbedded());
  process.env.E2E_DATABASE_URL = url;

  // Migrations from zero, exactly as production applies them.
  execFileSync(
    process.execPath,
    [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
    {
      cwd: path.resolve(__dirname, ".."),
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
    },
  );

  const client = new pg.Client(url);
  await client.connect();
  const { rows } = await client.query<{ count: string }>(
    "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL",
  );
  await client.end();
  if (Number(rows[0]?.count) < 5) throw new Error("Migrations did not apply");
}
