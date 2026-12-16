/** Usage: npm run openapi:generate → writes openapi.json (CI artifact, client generation). */
import fs from "node:fs";
import path from "node:path";
import { DiscoveryService, NestFactory, Reflector } from "@nestjs/core";
import { AppModule } from "../app.module";
import { buildOpenApiDocument } from "../core/openapi/openapi";

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  try {
    const document = buildOpenApiDocument(
      app.get(DiscoveryService),
      app.get(Reflector),
    );
    const target = path.resolve(
      process.cwd(),
      process.argv[2] ?? "openapi.json",
    );
    fs.writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log(
      `Wrote ${Object.keys(document.paths).length} paths to ${target}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.error(error);
  process.exitCode = 1;
});
