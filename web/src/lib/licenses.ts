import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./paths";

/** Texts Settings → About can show: the app's license and the notices of what it is built on. */
export const LICENSE_DOCS = { license: "LICENSE", notices: "THIRD-PARTY-NOTICES.md" } as const;
export type LicenseDoc = keyof typeof LICENSE_DOCS;

export const isLicenseDoc = (v: unknown): v is LicenseDoc => typeof v === "string" && Object.hasOwn(LICENSE_DOCS, v);

/**
 * The text of one of them, or null when the file is not there. In the
 * installed app they sit next to the engine (desktop/scripts/prepare.mjs);
 * in development, at the repository root.
 */
export function licenseText(doc: LicenseDoc): string | null {
  try {
    return fs.readFileSync(path.join(/* turbopackIgnore: true */ REPO_ROOT, LICENSE_DOCS[doc]), "utf8");
  } catch {
    return null;
  }
}
