const AVATAR_PALETTES = [
  "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/80 dark:text-blue-300 dark:border-blue-800/70",
  "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/80 dark:text-orange-300 dark:border-orange-800/70",
  "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/80 dark:text-indigo-300 dark:border-indigo-800/70",
  "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800/70",
  "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-800/70",
  "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/80 dark:text-violet-300 dark:border-violet-800/70",
  "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-800/70",
  "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/80 dark:text-cyan-300 dark:border-cyan-800/70",
];

function computeHash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9À-ÖØ-öø-ÿ\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !["asd", "usd", "pol", "gs", "us", "ss"].includes(w.toLowerCase()));

  const source = words.length > 0 ? words : name.trim().split(/\s+/);
  if (source.length >= 2) {
    return `${source[0][0]}${source[1][0]}`.toUpperCase();
  }
  const single = source[0] || "VB";
  return single.slice(0, 2).toUpperCase();
}

export function TeamAvatar({
  name,
  size = "sm",
}: {
  name: string;
  size?: "xs" | "sm" | "md";
}) {
  const palette = AVATAR_PALETTES[computeHash(name.toLowerCase()) % AVATAR_PALETTES.length];
  const initials = getInitials(name);
  const sizeClass =
    size === "xs"
      ? "h-5 w-5 text-[9px] rounded-md"
      : size === "md"
        ? "h-8 w-8 text-xs rounded-xl"
        : "h-6 w-6 text-[10px] rounded-lg";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border font-extrabold tracking-tight ${sizeClass} ${palette}`}
    >
      {initials}
    </span>
  );
}
