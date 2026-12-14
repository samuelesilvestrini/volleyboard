import type { GenderType, MatchStatusType } from "@/lib/types";

export function OrgBadge({ code }: { code: string }) {
  const upper = code.toUpperCase();
  let classes =
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
  let label = upper;

  if (upper === "CSI") {
    classes =
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800";
    label = "CSI";
  } else if (upper === "FIPAV") {
    classes =
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800";
    label = "FIPAV";
  } else if (upper === "LEGAVOLLEY") {
    classes =
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800";
    label = "Lega A";
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${classes}`}
    >
      {label}
    </span>
  );
}

export function GenderBadge({ gender }: { gender: GenderType }) {
  const label = gender === "M" ? "M" : gender === "F" ? "F" : "Misto";
  return (
    <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {label}
    </span>
  );
}

export function MatchStatusPill({
  status,
  isBye,
}: {
  status: MatchStatusType;
  isBye: boolean;
}) {
  if (isBye) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        Riposa
      </span>
    );
  }
  if (status === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
        LIVE
      </span>
    );
  }
  if (status === "POSTPONED") {
    return (
      <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:border-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
        Rinviata
      </span>
    );
  }
  if (status === "TBD") {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        TBD
      </span>
    );
  }
  if (status === "CANCELLED") {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
        Annullata
      </span>
    );
  }
  if (status === "FINISHED") {
    return (
      <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-400">
        FT
      </span>
    );
  }
  return null;
}
