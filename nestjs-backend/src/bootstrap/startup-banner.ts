/** Console banner printed once the HTTP server is listening. */

function databaseTarget(urlStr?: string): string {
  try {
    const parsed = new URL(urlStr ?? "");
    return `${parsed.pathname.replace(/^\//, "") || "unknown"} on ${parsed.hostname}`;
  } catch {
    return "unknown";
  }
}

export function printStartupBanner(options: {
  port: number;
  appName: string;
}): void {
  const emailReady = Boolean(process.env.RESEND_API_KEY?.trim());
  const lines = [
    options.appName,
    `API base:  http://localhost:${options.port}/api/v1`,
    `Health:    http://localhost:${options.port}/health`,
    `Database:  ${databaseTarget(process.env.DATABASE_URL)}`,
    `Email:     ${emailReady ? "Resend configured" : "not configured (set RESEND_API_KEY)"}`,
  ];
  const width = Math.max(...lines.map((line) => line.length));
  const border = `+${"-".repeat(width + 2)}+`;
  // biome-ignore lint/suspicious/noConsole: Banner output
  console.log(
    [
      "\x1b[32m" + border,
      ...lines.map((l) => `| ${l.padEnd(width)} |`),
      `${border}\x1b[0m`,
    ].join("\n"),
  );
}
