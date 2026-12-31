import { existsSync, realpathSync } from "node:fs";

export function isMain(meta, entry = process.argv[1]) {
  if (meta.main !== undefined) return meta.main;

  // Node 22.12 resolves symlinks in import.meta.filename but keeps them in argv.
  return Boolean(entry && existsSync(entry) && realpathSync(entry) === meta.filename);
}
