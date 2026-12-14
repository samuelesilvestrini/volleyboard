import { HomeDashboard } from "@/components/HomeDashboard";
import { listGroups, listMatches } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const [matchesData, groups] = await Promise.all([
      listMatches({ limit: 120 }),
      listGroups(),
    ]);

    return (
      <HomeDashboard
        initialMatches={matchesData.matches}
        initialTotal={matchesData.total}
        initialCounts={matchesData.counts}
        filterOptions={matchesData.filterOptions}
        initialGroups={groups}
      />
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database non ancora inizializzato";
    return (
      <div className="rounded-2xl border border-orange-200 bg-white p-5 text-sm text-slate-700 dark:border-orange-900 dark:bg-slate-900 dark:text-slate-200">
        <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Database locale non pronto
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {message}
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100">
          .\scraper\.venv\Scripts\volleyboard-scraper.exe seed
        </pre>
      </div>
    );
  }
}
