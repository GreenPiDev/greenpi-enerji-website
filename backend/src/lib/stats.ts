import { prisma } from "./prisma.js";

// Site istatistikleri: yalnızca toplam sayılar tutulur; kişisel veri, IP veya çerez yoktur.
// Her gün için alan başına tek satır vardır (`stats_counters`): `view:tr:home`, `contact:phone`, `product:detail:<id>` gibi.

export const STATS_PAGES = [
  "home",
  "about",
  "solutions",
  "products",
  "certificates",
  "contact",
  "contactForm",
  "privacy",
  "presentation",
] as const;
export const STATS_LOCALES = ["tr", "en", "ru", "ar", "az"] as const;
export const CONTACT_CHANNELS = ["phone", "email"] as const;
export const STATS_RANGES = [7, 30, 90] as const;

export type StatsEvent =
  | { type: "view"; page: (typeof STATS_PAGES)[number]; locale: (typeof STATS_LOCALES)[number] }
  | { type: "contact"; channel: (typeof CONTACT_CHANNELS)[number] }
  | { type: "download"; id: string };

export type StatsCount = { id: string; count: number };

export type StatsDay = {
  /** `YYYY-MM-DD`, Türkiye saatiyle. */
  date: string;
  views: number;
  contacts: number;
  downloads: number;
  productViews: number;
};

export type StatsProduct = { id: string; label: string; summary: number; detail: number };

export type StatsDownload = { id: string; label: string; count: number };

export type StatsReport = {
  /** Eskiden yeniye. */
  days: StatsDay[];
  pages: StatsCount[];
  locales: StatsCount[];
  contacts: StatsCount[];
  products: StatsProduct[];
  downloads: StatsDownload[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Panelin en uzun döneminden (90 gün) uzun tutulur; daha eskisi silinir. */
const RETENTION_DAYS = 400;
// `en-CA` tarihi `YYYY-MM-DD` biçiminde yazar.
const DATE_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });

const today = () => DATE_FORMAT.format(new Date());

let lastCleanup = 0;

/** Bugünün sayaçlarından verilen alanı bir artırır (tek sorguda, yarışsız). */
export async function increment(field: string): Promise<void> {
  const day = today();
  await prisma.$executeRaw`
    INSERT INTO stats_counters (day, field, count) VALUES (${day}, ${field}, 1)
    ON CONFLICT (day, field) DO UPDATE SET count = stats_counters.count + 1`;

  // Eski günler saatte en çok bir kez temizlenir.
  if (Date.now() - lastCleanup > 60 * 60 * 1000) {
    lastCleanup = Date.now();
    const cutoff = DATE_FORMAT.format(new Date(Date.now() - RETENTION_DAYS * DAY_MS));
    await prisma.statsCounter.deleteMany({ where: { day: { lt: cutoff } } }).catch(() => undefined);
  }
}

export function fieldOf(event: StatsEvent): string {
  switch (event.type) {
    case "view":
      return `view:${event.locale}:${event.page}`;
    case "contact":
      return `contact:${event.channel}`;
    case "download":
      return `download:${event.id}`;
  }
}

/** `ad:değer` biçimini ilk iki noktadan böler; değer iki nokta içerebilir. */
function split(field: string): [string, string] {
  const at = field.indexOf(":");
  return at === -1 ? [field, ""] : [field.slice(0, at), field.slice(at + 1)];
}

type Tally = Map<string, number>;

function add(tally: Tally, id: string, count: number): void {
  tally.set(id, (tally.get(id) ?? 0) + count);
}

function sorted(tally: Tally): StatsCount[] {
  return [...tally].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/** Bugün dahil son `range` günün raporu. */
export async function buildReport(range: number): Promise<StatsReport> {
  // Türkiye'de yaz saati uygulanmadığı için 24 saatlik adımlar gün atlamaz.
  const now = Date.now();
  const dates = Array.from({ length: range }, (_, index) =>
    DATE_FORMAT.format(new Date(now - (range - 1 - index) * DAY_MS)),
  );
  const rows = await prisma.statsCounter.findMany({ where: { day: { in: dates } } });

  const byDay = new Map<string, StatsDay>(
    dates.map((date) => [date, { date, views: 0, contacts: 0, downloads: 0, productViews: 0 }]),
  );
  const pages: Tally = new Map();
  const locales: Tally = new Map();
  const contacts: Tally = new Map();
  const summary: Tally = new Map();
  const detail: Tally = new Map();
  const downloads: Tally = new Map();

  for (const { day, field, count } of rows) {
    const total = byDay.get(day);
    if (!total) continue;
    const [kind, rest] = split(field);
    if (kind === "view") {
      const [locale, page] = split(rest);
      total.views += count;
      add(locales, locale, count);
      add(pages, page, count);
    } else if (kind === "contact") {
      total.contacts += count;
      add(contacts, rest, count);
    } else if (kind === "download") {
      total.downloads += count;
      add(downloads, rest, count);
    } else if (kind === "product") {
      const [view, id] = split(rest);
      total.productViews += count;
      add(view === "summary" ? summary : detail, id, count);
    }
  }

  const ids = [...new Set([...summary.keys(), ...detail.keys(), ...downloads.keys()])];
  const names = new Map(
    (await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, marka: true, urunTr: true } })).map(
      (product) => [product.id, `${product.marka} ${product.urunTr}`],
    ),
  );
  const label = (id: string) => names.get(id) ?? id;

  const products: StatsProduct[] = [...new Set([...summary.keys(), ...detail.keys()])]
    .map((id) => ({ id, label: label(id), summary: summary.get(id) ?? 0, detail: detail.get(id) ?? 0 }))
    .sort((a, b) => b.detail + b.summary - (a.detail + a.summary) || a.label.localeCompare(b.label));

  return {
    days: dates.map((date) => byDay.get(date) as StatsDay),
    pages: sorted(pages),
    locales: sorted(locales),
    contacts: sorted(contacts),
    products,
    downloads: sorted(downloads).map(({ id, count }) => ({ id, label: label(id), count })),
  };
}
