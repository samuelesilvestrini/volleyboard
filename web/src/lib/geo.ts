/**
 * Mappatura territori/comitati/province italiane -> Regione e helper di ordinamento/pulizia UI.
 */

export const TERRITORY_TO_REGION: Record<string, string> = {
  // Piemonte
  alba: "Piemonte",
  alessandria: "Piemonte",
  asti: "Piemonte",
  biella: "Piemonte",
  cuneo: "Piemonte",
  novara: "Piemonte",
  subalpino: "Piemonte",
  torino: "Piemonte",
  verbania: "Piemonte",
  vercelli: "Piemonte",
  // Lombardia
  bergamo: "Lombardia",
  brescia: "Lombardia",
  como: "Lombardia",
  crema: "Lombardia",
  cremona: "Lombardia",
  lecco: "Lombardia",
  lodi: "Lombardia",
  mantova: "Lombardia",
  milano: "Lombardia",
  monza: "Lombardia",
  pavia: "Lombardia",
  sondrio: "Lombardia",
  vallecamonica: "Lombardia",
  varese: "Lombardia",
  // Trentino-Alto Adige
  bolzano: "Trentino-Alto Adige",
  trento: "Trentino-Alto Adige",
  // Veneto
  belluno: "Veneto",
  legnago: "Veneto",
  padova: "Veneto",
  rovigo: "Veneto",
  treviso: "Veneto",
  venezia: "Veneto",
  verona: "Veneto",
  vicenza: "Veneto",
  // Friuli-Venezia Giulia
  gorizia: "Friuli-Venezia Giulia",
  pordenone: "Friuli-Venezia Giulia",
  trieste: "Friuli-Venezia Giulia",
  udine: "Friuli-Venezia Giulia",
  // Liguria
  genova: "Liguria",
  imperia: "Liguria",
  "la spezia": "Liguria",
  savona: "Liguria",
  // Emilia-Romagna
  bologna: "Emilia-Romagna",
  carpi: "Emilia-Romagna",
  cesena: "Emilia-Romagna",
  "emilia romagna": "Emilia-Romagna",
  "emilia-romagna": "Emilia-Romagna",
  faenza: "Emilia-Romagna",
  ferrara: "Emilia-Romagna",
  forli: "Emilia-Romagna",
  "forlì": "Emilia-Romagna",
  imola: "Emilia-Romagna",
  modena: "Emilia-Romagna",
  parma: "Emilia-Romagna",
  piacenza: "Emilia-Romagna",
  ravenna: "Emilia-Romagna",
  "reggio emilia": "Emilia-Romagna",
  rimini: "Emilia-Romagna",
  // Toscana
  arezzo: "Toscana",
  firenze: "Toscana",
  grosseto: "Toscana",
  livorno: "Toscana",
  lucca: "Toscana",
  "massa carrara": "Toscana",
  pisa: "Toscana",
  pistoia: "Toscana",
  prato: "Toscana",
  siena: "Toscana",
  toscana: "Toscana",
  // Umbria
  gubbio: "Umbria",
  perugia: "Umbria",
  terni: "Umbria",
  // Marche
  ancona: "Marche",
  "ascoli piceno": "Marche",
  fermo: "Marche",
  macerata: "Marche",
  "pesaro urbino": "Marche",
  // Lazio
  cassino: "Lazio",
  frosinone: "Lazio",
  latina: "Lazio",
  rieti: "Lazio",
  roma: "Lazio",
  viterbo: "Lazio",
  // Abruzzo
  chieti: "Abruzzo",
  "l'aquila": "Abruzzo",
  "l aquila": "Abruzzo",
  "lanciano-ortona": "Abruzzo",
  pescara: "Abruzzo",
  teramo: "Abruzzo",
  // Molise
  campobasso: "Molise",
  isernia: "Molise",
  // Campania
  avellino: "Campania",
  benevento: "Campania",
  caserta: "Campania",
  "cava dei tirreni": "Campania",
  napoli: "Campania",
  salerno: "Campania",
  // Puglia
  bari: "Puglia",
  "barletta a.t.": "Puglia",
  brindisi: "Puglia",
  foggia: "Puglia",
  lecce: "Puglia",
  ostuni: "Puglia",
  taranto: "Puglia",
  // Basilicata
  matera: "Basilicata",
  melfi: "Basilicata",
  potenza: "Basilicata",
  // Calabria
  catanzaro: "Calabria",
  cosenza: "Calabria",
  crotone: "Calabria",
  "reggio calabria": "Calabria",
  "vibo valentia": "Calabria",
  // Sicilia
  acireale: "Sicilia",
  agrigento: "Sicilia",
  caltagirone: "Sicilia",
  caltanissetta: "Sicilia",
  catania: "Sicilia",
  enna: "Sicilia",
  messina: "Sicilia",
  palermo: "Sicilia",
  ragusa: "Sicilia",
  siracusa: "Sicilia",
  trapani: "Sicilia",
  // Sardegna
  cagliari: "Sardegna",
  nuoro: "Sardegna",
  oristano: "Sardegna",
  sassari: "Sardegna",
  // Nazionale
  nazionale: "Nazionale",
};

export function getRegionForTerritory(territory: string | null | undefined): string {
  if (!territory) return "Altro";
  const key = territory.trim().toLowerCase();
  return TERRITORY_TO_REGION[key] ?? "Altro";
}

export function getTerritoriesForRegions(
  regions: string[],
  availableTerritories?: string[]
): string[] {
  const regionSet = new Set(regions.map((r) => r.trim().toLowerCase()));
  if (availableTerritories && availableTerritories.length > 0) {
    return availableTerritories.filter((t) =>
      regionSet.has(getRegionForTerritory(t).toLowerCase())
    );
  }
  const out: string[] = [];
  for (const [terr, reg] of Object.entries(TERRITORY_TO_REGION)) {
    if (regionSet.has(reg.toLowerCase())) {
      out.push(terr);
    }
  }
  return out;
}

export function isYouthCategory(category: string): boolean {
  const lower = category.toLowerCase();
  return (
    lower.includes("under") ||
    /\bu1\d\b|\bu2\d\b/.test(lower) ||
    lower.includes("giovan") ||
    lower.includes("alliev") ||
    lower.includes("ragazz") ||
    lower.includes("junior") ||
    lower.includes("esordient") ||
    /\b(?:12|13|14|15|16|17|18|19|21)\s*(?:m|f)\b/.test(lower)
  );
}

export function classifyCategoryBucket(category: string, orgCode: string): string {
  const upperOrg = orgCode.toUpperCase();
  const lower = category.toLowerCase();
  if (upperOrg === "LEGAVOLLEY") {
    if (lower.includes("superlega")) return "SuperLega";
    if (lower.includes("a2")) return "Serie A2";
    if (lower.includes("a3")) return "Serie A3";
    return category;
  }
  if (isYouthCategory(category)) return "__giovanili__";
  if (lower.startsWith("serie b")) return "__serie_b__";
  if (lower.includes("divisione")) return "__divisioni__";
  return "__open__";
}

export const CATEGORY_BUCKET_META: {
  value: string;
  label: string;
  orgCode: string;
  order: number;
}[] = [
  { value: "SuperLega", label: "SuperLega", orgCode: "LEGAVOLLEY", order: 1 },
  { value: "Serie A2", label: "Serie A2", orgCode: "LEGAVOLLEY", order: 2 },
  { value: "Serie A3", label: "Serie A3", orgCode: "LEGAVOLLEY", order: 3 },
  { value: "__serie_b__", label: "Serie B", orgCode: "FIPAV", order: 4 },
  { value: "__divisioni__", label: "Divisioni (1ª / 2ª / 3ª)", orgCode: "FIPAV", order: 5 },
  { value: "__open__", label: "Open / Senior", orgCode: "CSI", order: 6 },
  { value: "__giovanili__", label: "Giovanili / Under", orgCode: "ALL", order: 7 },
];

export function getCategoryBucketLabel(key: string): string {
  return CATEGORY_BUCKET_META.find((m) => m.value === key)?.label ?? key;
}

/**
 * Priorità di ordinamento di default per Classifiche (/gironi):
 * 0: Lega Volley (SuperLega -> A2 -> A3)
 * 1: FIPAV Serie B
 * 2: FIPAV Divisioni Senior
 * 3: CSI Open / Senior
 * 4: Giovanili / Under (FIPAV & CSI)
 */
export function getCompetitionSortRank(
  orgCode: string,
  category: string,
  competitionName: string
): number {
  const upper = orgCode.toUpperCase();
  const lower = `${category} ${competitionName}`.toLowerCase();

  if (upper === "LEGAVOLLEY") {
    if (lower.includes("superlega")) return 0;
    if (lower.includes("a2")) return 1;
    return 2;
  }
  if (isYouthCategory(category) || isYouthCategory(competitionName)) {
    return upper === "FIPAV" ? 40 : 50;
  }
  if (upper === "FIPAV") {
    if (lower.includes("serie b")) return 10;
    if (lower.includes("serie c") || lower.includes("serie d")) return 15;
    return 20;
  }
  if (upper === "CSI") {
    if (lower.includes("eccellen") || lower.includes("open") || lower.includes("misto")) {
      return 30;
    }
    return 35;
  }
  return 60;
}

/**
 * Pulisce il titolo della competizione rimuovendo prefissi grezzi residui e deduplicando col nome girone.
 */
export function formatCleanCompetitionTitle(
  competitionName: string,
  category: string,
  groupName: string
): { title: string; subtitle: string } {
  const cleanTitle = competitionName
    .replace(/^(?:PVO|Naz\.?\s*PVO|Camp\.?\s*Pvo|Pallavolo(?:\s*--)?)\s*\/\s*/i, "")
    .replace(/\bFemm\.?\b/gi, "Femminile")
    .replace(/\bFem\.?\b/gi, "Femminile")
    .replace(/\bMasch\.?\b/gi, "Maschile")
    .trim();

  const normTitle = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, "");
  const cleanGroup = groupName
    .replace(/\bFemm\.?\b/gi, "Femminile")
    .replace(/\bFem\.?\b/gi, "Femminile")
    .replace(/\bMasch\.?\b/gi, "Maschile")
    .trim();
  const normGroup = cleanGroup.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (
    !cleanGroup ||
    normGroup === normTitle ||
    normTitle.includes(normGroup) ||
    normGroup.includes(normTitle)
  ) {
    // Se il girone ripete il titolo (es. "Open Femminile" / "Open Femm."), mostra solo Girone Unico se identico o il più completo
    const bestTitle = cleanGroup.length > cleanTitle.length ? cleanGroup : cleanTitle;
    return { title: bestTitle || category, subtitle: "" };
  }

  return { title: cleanTitle || category, subtitle: cleanGroup };
}
