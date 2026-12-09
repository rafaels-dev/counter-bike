import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageLoading } from "@/app/_shell/page-loading";
import { isLicenseDoc, licenseText } from "@/lib/licenses";
import { BUTTON } from "@/lib/ui";

/**
 * The license (or the third-party notices) read inside the app. A link with
 * target="_blank" would leave the window: Electron hands every new window to
 * the default browser, which then opened 127.0.0.1.
 */
export default function LicensesPage(props: PageProps<"/settings/licenses">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/settings/licenses">["searchParams"] }) {
  await connection();
  const doc = (await searchParams).doc ?? "license";
  const text = isLicenseDoc(doc) ? licenseText(doc) : null;
  if (!isLicenseDoc(doc) || text === null) notFound();
  const t = await getTranslations("settings");
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/settings" className={BUTTON.secondary}>
          {t("about.back")}
        </Link>
        <h1 className="font-display text-xl font-semibold">{t(`about.${doc}`)}</h1>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-line bg-panel p-4 font-mono text-xs leading-relaxed" data-testid="license-text">
        {text}
      </pre>
    </div>
  );
}
