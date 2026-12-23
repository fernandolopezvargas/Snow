export type Direction = "long" | "short";

export type Trade = {
  id: string;
  date: string;
  asset: string;
  direction: Direction;
  pnl: number;
  notes: string;
  status?: "open" | "closed";
  entry?: number;
  timeframe?: string;
  risk?: number;
  be?: boolean;
  closedAt?: string;
  icon?: string;
};

export type JournalStats = {
  total: number;
  wins: number;
  losses: number;
  be: number;
  winrate: number;
  profitFactor: number;
  rentabilidad: number;
  equity: number;
  grossWin: number;
  grossLoss: number;
  curve: { label: string; equity: number }[];
  byAsset: { asset: string; count: number; pnl: number }[];
  byWeekday: { day: string; pnl: number }[];
};

export const JOURNAL_KEY = "tradetools-journal-v2";
export const JOURNAL_CAPITAL_KEY = "tradetools-journal-capital";
export const DEFAULT_CAPITAL = 200;

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const SEED: Trade[] = [
  { id: "t01", date: "2026-09-18", asset: "BTC", direction: "short", pnl: -4.82, notes: "" },
  { id: "t02", date: "2026-09-18", asset: "BTC", direction: "short", pnl: -4.79, notes: "" },
  { id: "t03", date: "2026-09-18", asset: "BTC", direction: "long", pnl: 9.44, notes: "" },
  { id: "t04", date: "2026-09-17", asset: "PONS", direction: "long", pnl: 14.01, notes: "" },
  { id: "t05", date: "2026-09-17", asset: "ETH", direction: "long", pnl: 7.66, notes: "" },
  { id: "t06", date: "2026-09-15", asset: "BTC", direction: "short", pnl: 17.53, notes: "" },
  { id: "t07", date: "2026-09-15", asset: "BTC", direction: "long", pnl: 10.02, notes: "" },
  { id: "t08", date: "2026-09-15", asset: "BTC", direction: "long", pnl: -2.28, notes: "" },
  { id: "t09", date: "2026-09-15", asset: "BTC", direction: "short", pnl: 20.53, notes: "" },
  { id: "t10", date: "2026-09-13", asset: "FARTCOIN", direction: "long", pnl: -5.15, notes: "" },
  { id: "t11", date: "2026-09-13", asset: "PONS", direction: "long", pnl: -10.04, notes: "" },
  { id: "t12", date: "2026-09-11", asset: "BTC", direction: "long", pnl: -9.75, notes: "" },
  { id: "t13", date: "2026-09-11", asset: "UNI", direction: "long", pnl: 20.05, notes: "" },
  { id: "t14", date: "2026-09-11", asset: "BTC", direction: "short", pnl: -10.06, notes: "" },
  { id: "t15", date: "2026-09-10", asset: "BTC", direction: "short", pnl: 87.29, notes: "" },
  { id: "t16", date: "2026-09-10", asset: "BTC", direction: "long", pnl: -9.52, notes: "" },
  { id: "t17", date: "2026-09-09", asset: "BNB", direction: "short", pnl: 27.39, notes: "" },
  { id: "t18", date: "2026-09-09", asset: "ETH", direction: "long", pnl: -0.19, notes: "" },
  { id: "t19", date: "2026-09-08", asset: "HYPE", direction: "long", pnl: -10.1, notes: "" },
  { id: "t20", date: "2026-09-07", asset: "UNI", direction: "long", pnl: -10.76, notes: "" },
  { id: "t21", date: "2026-09-06", asset: "ETH", direction: "short", pnl: -4.48, notes: "" },
  { id: "t22", date: "2026-09-06", asset: "BTC", direction: "long", pnl: -2.67, notes: "" },
  { id: "t23", date: "2026-09-06", asset: "BTC", direction: "short", pnl: -6.68, notes: "" },
  { id: "t24", date: "2026-09-06", asset: "BTC", direction: "long", pnl: -10.08, notes: "" },
  { id: "t25", date: "2026-09-06", asset: "BTC", direction: "long", pnl: 1.81, notes: "" },
  { id: "t26", date: "2026-09-06", asset: "BTC", direction: "short", pnl: -9.87, notes: "" },
  { id: "t27", date: "2026-09-06", asset: "BTC", direction: "long", pnl: -6.21, notes: "" },
  { id: "t28", date: "2026-09-06", asset: "BTC", direction: "long", pnl: -1.77, notes: "" },
  { id: "t29", date: "2026-09-05", asset: "BTC", direction: "long", pnl: -5.2, notes: "" },
  { id: "t30", date: "2026-09-03", asset: "BTC", direction: "short", pnl: -9.55, notes: "" },
  { id: "t31", date: "2026-09-03", asset: "BTC", direction: "long", pnl: 11.12, notes: "" },
  { id: "t32", date: "2026-09-02", asset: "BTC", direction: "long", pnl: -1.2, notes: "" },
  { id: "t33", date: "2026-09-02", asset: "BTC", direction: "short", pnl: 2.42, notes: "" },
];

export function loadTrades(): Trade[] {
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    if (raw) return JSON.parse(raw) as Trade[];
  } catch {
    /* ignore */
  }
  localStorage.setItem(JOURNAL_KEY, JSON.stringify(SEED));
  return SEED;
}

export function saveTrades(trades: Trade[]) {
  localStorage.setItem(JOURNAL_KEY, JSON.stringify(trades));
}

export function loadCapital(): number {
  try {
    const raw = localStorage.getItem(JOURNAL_CAPITAL_KEY);
    if (raw) {
      const n = parseFloat(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_CAPITAL;
}

export function saveCapital(value: number) {
  localStorage.setItem(JOURNAL_CAPITAL_KEY, String(value));
}

export function newId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `t-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function outcomeOf(pnl: number): "win" | "loss" | "be" {
  if (pnl > 0) return "win";
  if (pnl < 0) return "loss";
  return "be";
}

export function computeStats(trades: Trade[], capital: number): JournalStats {
  // Solo cerradas alimentan las stats: las abiertas (status open) no tienen resultado aún.
  const closed = trades.filter((t) => (t.status ?? "closed") === "closed");
  // Solo por fecha (sort estable): en el mismo día se respeta el orden de carga.
  // Usar el id como desempate rompía la curva para ids UUID nuevos vs "t01".
  const sorted = [...closed].sort((a, b) => a.date.localeCompare(b.date));
  let wins = 0;
  let losses = 0;
  let be = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let equity = capital;
  const curve: { label: string; equity: number }[] = [{ label: "Inicio", equity: capital }];
  const assetMap = new Map<string, { count: number; pnl: number }>();
  const byWeekday = WEEKDAYS.map((day) => ({ day, pnl: 0 }));

  for (const t of sorted) {
    equity += t.pnl;
    curve.push({
      label: t.date.slice(8) + "/" + t.date.slice(5, 7),
      equity: Math.round(equity * 100) / 100,
    });
    if (t.pnl > 0) {
      wins += 1;
      grossWin += t.pnl;
    } else if (t.pnl < 0) {
      losses += 1;
      grossLoss += Math.abs(t.pnl);
    } else {
      be += 1;
    }
    const prev = assetMap.get(t.asset) ?? { count: 0, pnl: 0 };
    prev.count += 1;
    prev.pnl += t.pnl;
    assetMap.set(t.asset, prev);
    const d = new Date(`${t.date}T12:00:00`);
    if (!Number.isNaN(d.getTime())) byWeekday[d.getDay()].pnl += t.pnl;
  }

  const winrate = wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0;
  const rentabilidad = capital > 0 ? ((equity - capital) / capital) * 100 : 0;
  const byAsset = [...assetMap.entries()]
    .map(([asset, v]) => ({ asset, ...v }))
    .sort((a, b) => b.count - a.count);

  return {
    total: closed.length,
    wins,
    losses,
    be,
    winrate,
    profitFactor,
    rentabilidad,
    equity,
    grossWin,
    grossLoss,
    curve,
    byAsset,
    byWeekday,
  };
}
