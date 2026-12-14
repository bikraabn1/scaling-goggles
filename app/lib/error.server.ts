export function redactSensitiveText(input: string): string {
  return input
    .replace(/\s*params:\s*[\s\S]*$/i, " [params redacted]")
    .replace(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
      "[jwt-redacted]"
    )
    .replace(/glpat-[A-Za-z0-9_-]+/g, "[pat-redacted]")
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[db-url-redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]");
}

function getCauseDetails(err: unknown): Record<string, string> | undefined {
  if (!err || typeof err !== "object" || !("cause" in err)) {
    return undefined;
  }
  const cause = (err as { cause?: unknown }).cause;
  if (!cause || typeof cause !== "object") {
    return undefined;
  }
  const record = cause as Record<string, unknown>;
  const details: Record<string, string> = {};
  for (const key of ["code", "detail", "constraint", "message"] as const) {
    if (typeof record[key] === "string" && record[key]) {
      details[key] = redactSensitiveText(record[key] as string);
    }
  }
  return Object.keys(details).length > 0 ? details : undefined;
}

export function logServerError(scope: string, err: unknown): void {
  if (err instanceof Error) {
    const safeMessage = redactSensitiveText(err.message);
    const cause = getCauseDetails(err);
    const safeStack = err.stack
      ? redactSensitiveText(err.stack).split("\n").slice(0, 6).join("\n")
      : undefined;

    console.error(`[${scope}]`, {
      name: err.name,
      message: safeMessage,
      ...(cause ? { cause } : {}),
      ...(safeStack ? { stack: safeStack } : {}),
    });
    return;
  }

  if (typeof err === "string") {
    console.error(`[${scope}]`, redactSensitiveText(err));
    return;
  }

  console.error(`[${scope}]`, err);
}
