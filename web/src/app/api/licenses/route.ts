import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "@/lib/paths";

/** Files that Settings → About can show: the app's license and the notices of what it is built on. */
const DOCS: Record<string, string> = { license: "LICENSE", notices: "THIRD-PARTY-NOTICES.md" };

/**
 * The license texts, as plain text (`?doc=license` | `?doc=notices`). In the
 * installed app they sit next to the engine (desktop/scripts/prepare.mjs);
 * in development, at the repository root.
 */
export async function GET(request: Request) {
  const name = DOCS[new URL(request.url).searchParams.get("doc") ?? "license"];
  if (!name) return new Response("Not found", { status: 404 });
  try {
    const text = fs.readFileSync(path.join(/* turbopackIgnore: true */ REPO_ROOT, name), "utf8");
    return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
