import { isLicenseDoc, licenseText } from "@/lib/licenses";

/** The license texts as plain text (`?doc=license` | `?doc=notices`); the app shows them in /settings/licenses. */
export async function GET(request: Request) {
  const doc = new URL(request.url).searchParams.get("doc") ?? "license";
  const text = isLicenseDoc(doc) ? licenseText(doc) : null;
  if (text === null) return new Response("Not found", { status: 404 });
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
