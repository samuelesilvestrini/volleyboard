import { VenuesMapView } from "@/components/VenuesMapView";
import { getMatchFilterOptions, listMapVenues } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function MappaPage() {
  try {
    const [initialData, filterOptions] = await Promise.all([
      listMapVenues(),
      getMatchFilterOptions(),
    ]);

    return (
      <VenuesMapView
        initialData={initialData}
        filterOptions={filterOptions}
      />
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database locale non pronto";
    return (
      <div className="rounded-2xl border border-orange-200 bg-white p-5 text-sm text-slate-700 dark:border-orange-900 dark:bg-slate-900 dark:text-slate-200">
        <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Mappa palestre non disponibile
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {message}
        </p>
      </div>
    );
  }
}
