import { HomeDashboard } from "@/components/HomeDashboard";
import { listMatches } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const matchesData = await listMatches({ status: "upcoming", limit: 120 });

    return (
      <HomeDashboard
        initialMatches={matchesData.matches}
        initialTotal={matchesData.total}
        initialCounts={matchesData.counts}
        filterOptions={matchesData.filterOptions}
      />
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database non ancora inizializzato";
    return (
      <div className="rounded-2xl border border-[#f59e0b]/40 bg-[#111827] p-5 text-sm text-slate-200">
        <h1 className="text-base font-extrabold text-[#f9fafb]">
          Database non pronto
        </h1>
        <p className="mt-1 text-xs text-slate-400">{message}</p>
      </div>
    );
  }
}
