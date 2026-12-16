/**
 * Loads an optional integration from `src/integrations/<name>/`.
 *
 * Integrations are required lazily so that deleting the folder (and its npm
 * package) keeps the build green: the loader returns `null` and the core falls
 * back to its built-in behaviour. Any other load error (for example the folder
 * exists but its npm package was uninstalled) is rethrown so a broken
 * integration never fails silently.
 */
export function loadIntegration<T>(
  name: string,
  load: () => unknown,
): T | null {
  try {
    return load() as T;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    // Only the first line names the module that could not be resolved; the
    // rest is the require stack, which may mention the integration folder
    // even when a dependency *inside* it is what is missing.
    const firstLine = String(err?.message ?? "").split("\n")[0];
    const missingSelf =
      err?.code === "MODULE_NOT_FOUND" &&
      new RegExp(`integrations[\\\\/]${name}['/\\\\]`).test(`${firstLine}'`);
    if (missingSelf) return null;
    throw error;
  }
}
