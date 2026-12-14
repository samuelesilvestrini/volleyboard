import type { GenderType, MatchStatusType } from "@/lib/types";

export function OrgBadge({ code }: { code: string }) {
  const upper = code.toUpperCase();
  let classes = "bg-[#1f2937] text-slate-200 border-slate-700";
  let label = upper;

  if (upper === "CSI") {
    classes = "bg-[#f59e0b]/15 text-[#fbbf24] border-[#f59e0b]/35";
    label = "CSI";
  } else if (upper === "FIPAV") {
    classes = "bg-[#3b82f6]/15 text-[#60a5fa] border-[#3b82f6]/35";
    label = "FIPAV";
  } else if (upper === "LEGAVOLLEY") {
    classes = "bg-indigo-500/20 text-indigo-300 border-indigo-400/35";
    label = "LEGA";
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${classes}`}
    >
      {label}
    </span>
  );
}

export function GenderBadge({ gender }: { gender: GenderType }) {
  if (gender === "M") {
    return (
      <span className="inline-flex items-center rounded-md border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
        M
      </span>
    );
  }
  if (gender === "F") {
    return (
      <span className="inline-flex items-center rounded-md border border-fuchsia-400/35 bg-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-fuchsia-300">
        F
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-violet-400/35 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-violet-300">
      MIX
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
      <span className="inline-flex items-center rounded-full border border-[#1f2937] bg-[#1f2937]/70 px-2 py-0.5 text-[10px] font-bold text-slate-300">
        Riposa
      </span>
    );
  }
  if (status === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#f59e0b] px-2 py-0.5 text-[10px] font-extrabold text-[#090d16] shadow-sm">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#090d16]" />
        LIVE
      </span>
    );
  }
  if (status === "POSTPONED") {
    return (
      <span className="inline-flex items-center rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-bold text-[#fbbf24]">
        Rinviata
      </span>
    );
  }
  if (status === "TBD") {
    return (
      <span className="inline-flex items-center rounded-full border border-[#1f2937] bg-[#1f2937] px-2 py-0.5 text-[10px] font-bold text-slate-300">
        TBD
      </span>
    );
  }
  if (status === "CANCELLED") {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
        Annullata
      </span>
    );
  }
  if (status === "FINISHED") {
    return (
      <span className="inline-flex items-center rounded-full border border-[#3b82f6]/35 bg-[#3b82f6]/15 px-2 py-0.5 text-[10px] font-bold text-[#60a5fa]">
        FINALE
      </span>
    );
  }
  return null;
}
