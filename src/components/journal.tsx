import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Minus,
  NotebookPen,
  Pencil,
  Plus,
  Shield,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeStats,
  loadCapital,
  loadTrades,
  newId,
  saveCapital,
  saveTrades,
  type Direction,
  type Trade,
} from "@/lib/journal";
import { TraderRadar } from "@/components/trader-radar";

function formatPnl(num: number) {
  const abs = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num > 0) return `+${abs}`;
  if (num < 0) return `-${abs}`;
  return abs;
}

function formatFillDate(iso: string) {
  const parts = iso.split("-");
  if (parts.length < 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function formatMoney(num: number) {
  const abs = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = num > 0 ? "+" : num < 0 ? "-" : "";
  return `${sign}$${abs}`;
}

function formatShortMoney(num: number) {
  const abs = Math.round(Math.abs(num)).toLocaleString("en-US");
  const sign = num > 0 ? "+" : num < 0 ? "-" : "";
  return `${sign}$${abs}`;
}

function formatPct(num: number) {
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatCurrentMonth() {
  const name = new Date().toLocaleDateString("es-ES", { month: "long" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function formatShortDay(iso: string) {
  const parts = iso.split("-");
  if (parts.length < 3) return iso;
  const d = Number(parts[2]);
  const m = new Date(Number(parts[0]), Number(parts[1]) - 1, 1)
    .toLocaleDateString("es-ES", { month: "short" })
    .replace(".", "");
  return `${d} ${m}`;
}

function formatRange(open: string, close?: string) {
  const end = close ?? open;
  if (end === open) return `${formatShortDay(open)} → ${formatShortDay(open)}`;
  return `${formatShortDay(open)} → ${formatShortDay(end)}`;
}

const COIN_DIR: { code: string; name: string }[] = [
  { code: "BTC", name: "Bitcoin" },
  { code: "ETH", name: "Ethereum" },
  { code: "USDT", name: "Tether" },
  { code: "SOL", name: "Solana" },
  { code: "BNB", name: "BNB" },
  { code: "XRP", name: "XRP" },
  { code: "DOGE", name: "Dogecoin" },
  { code: "ADA", name: "Cardano" },
  { code: "TRX", name: "Tron" },
  { code: "AVAX", name: "Avalanche" },
  { code: "LINK", name: "Chainlink" },
  { code: "NEAR", name: "Near" },
  { code: "DOT", name: "Polkadot" },
  { code: "LTC", name: "Litecoin" },
  { code: "BCH", name: "Bitcoin Cash" },
  { code: "UNI", name: "Uniswap" },
  { code: "ATOM", name: "Cosmos" },
  { code: "FIL", name: "Filecoin" },
  { code: "ARB", name: "Arbitrum" },
  { code: "OP", name: "Optimism" },
  { code: "INJ", name: "Injective" },
  { code: "SUI", name: "Sui" },
  { code: "APT", name: "Aptos" },
  { code: "SEI", name: "Sei" },
  { code: "HYPE", name: "Hyperliquid" },
  { code: "TON", name: "Toncoin" },
  { code: "PEPE", name: "Pepe" },
  { code: "SHIB", name: "Shiba Inu" },
  { code: "ETC", name: "Ethereum Classic" },
  { code: "XLM", name: "Stellar" },
  { code: "HBAR", name: "Hedera" },
  { code: "AAVE", name: "Aave" },
  { code: "GRT", name: "The Graph" },
  { code: "PONS", name: "Pons" },
  { code: "FARTCOIN", name: "Fartcoin" },
  { code: "XAU", name: "Oro" },
  { code: "XAG", name: "Plata" },
  { code: "EURUSD", name: "Euro / Dólar" },
];
const POPULAR_ASSETS = ["BTC", "ETH", "SOL", "BNB", "XAU", "XAG"];
const ASSET_NAMES: Record<string, string> = Object.fromEntries(
  COIN_DIR.map((c) => [c.code, c.name]),
);
const KNOWN_ASSETS = new Set(COIN_DIR.map((c) => c.code));

// Lingotes blancos sobre fondo de color estilo TradingView.
function ingotIcon(bg1: string, bg2: string) {
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs><circle cx="16" cy="16" r="16" fill="url(#g)"/><g fill="#ffffff"><polygon points="12.2,9.6 19.8,9.6 22.4,15.4 9.6,15.4"/><polygon points="6.4,17.6 13.4,17.6 16,24 3.8,24"/><polygon points="18.6,17.6 25.6,17.6 28.2,24 16,24"/></g></svg>`,
    )
  );
}

const ASSET_ICON_OVERRIDES: Record<string, string> = {
  XAU: ingotIcon("#f7b731", "#e08e0b"),
  XAG: ingotIcon("#9aa3ad", "#5d646d"),
  // No están en CoinCap ni cryptocurrency-icons: logo directo de CoinGecko.
  FARTCOIN: "https://coin-images.coingecko.com/coins/images/50891/large/fart.jpg",
  PONS: "https://coin-images.coingecko.com/coins/images/102174571/large/jhitvkisdq8fhxvimdkpcw7y3dx5.",
};
const BAR_GREEN = "#b9f641";
const BAR_RED = "#ff5c5c";
const BAR_MUTED = "#3d4a5c";
const ASSET_COLORS = [
  "#b9f641",
  "#5ac8fa",
  "#ff9f0a",
  "#ff6482",
  "#bf5af2",
  "#64d2ff",
  "#ffd60a",
  "#30d158",
  "#ff5c5c",
  "#ac8e68",
];

type FormState = {
  date: string;
  asset: string;
  direction: Direction;
  pnl: string;
  notes: string;
  isOpen: boolean;
  entry: string;
  timeframe: string;
  risk: string;
  be: boolean;
};

const EMPTY_FORM: FormState = {
  date: todayIso(),
  asset: "BTC",
  direction: "long",
  pnl: "",
  notes: "",
  isOpen: false,
  entry: "",
  timeframe: "H1",
  risk: "",
  be: false,
};

const TIMEFRAMES = ["M1", "M3", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];

function AssetIcon({ asset, size = 18, icon }: { asset: string; size?: number; icon?: string }) {
  const trimmed = asset.trim();
  const code = trimmed.toLowerCase();
  // Fuentes en orden de prioridad: logo de CoinGecko (si viene), override
  // propio (lingotes XAU/XAG), CoinCap (cubre monedas nuevas como PEPE, SHIB,
  // HYPE…) y por último cryptocurrency-icons. Se avanza a la siguiente si la
  // anterior devuelve 404.
  const sources = useMemo(() => {
    const list: string[] = [];
    if (icon) list.push(icon);
    const override = ASSET_ICON_OVERRIDES[trimmed.toUpperCase()];
    if (override) {
      list.push(override);
    } else if (code) {
      list.push(`https://assets.coincap.io/assets/icons/${code}@2x.png`);
      list.push(`https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/32/color/${code}.png`);
    }
    return list;
  }, [code, trimmed, icon]);
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [code, icon, trimmed]);
  const src = sources[idx];
  if (!code || !src) {
    return (
      <span
        className="asset-icon-fallback"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
        aria-hidden="true"
      >
        {(trimmed.charAt(0) || "?").toUpperCase()}
      </span>
    );
  }
  return (
    <img
      key={src}
      src={src}
      width={size}
      height={size}
      alt={asset}
      loading="lazy"
      className="asset-icon"
      onError={() => setIdx((i) => i + 1)}
    />
  );
}

type OpsTab = "abiertas" | "historial";
type BitacoraView = "resumen" | "operaciones" | "calendario";

export function Journal() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [capital, setCapital] = useState("200");
  const [ready, setReady] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [customAsset, setCustomAsset] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [opsTab, setOpsTab] = useState<OpsTab>("abiertas");
  const [view, setView] = useState<BitacoraView>("operaciones");
  const [closingTrade, setClosingTrade] = useState<Trade | null>(null);
  const [closePnl, setClosePnl] = useState("");
  const [assetDropOpen, setAssetDropOpen] = useState(false);
  const [assetQuery, setAssetQuery] = useState("");
  const [cgIcon, setCgIcon] = useState<string | null>(null);
  const [cgResults, setCgResults] = useState<
    { id: string; symbol: string; name: string; thumb: string }[]
  >([]);
  const [cgLoading, setCgLoading] = useState(false);
  const cgCache = useRef(new Map<string, { id: string; symbol: string; name: string; thumb: string }[]>());

  type LocalHit = { code: string; name: string };
  const q = assetQuery.trim().toLowerCase();
  const localHits: LocalHit[] =
    q === ""
      ? POPULAR_ASSETS.map((code) => ({ code, name: ASSET_NAMES[code] ?? "" }))
      : COIN_DIR.filter(
          (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
        );

  // CoinGecko solo si no hay match local (ahorra cuota).
  useEffect(() => {
    if (!assetDropOpen || q === "" || localHits.length > 0) {
      setCgResults([]);
      setCgLoading(false);
      return;
    }
    const cached = cgCache.current.get(q);
    if (cached) {
      setCgResults(cached);
      return;
    }
    setCgLoading(true);
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`,
        );
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as {
          coins?: { id: string; symbol: string; name: string; thumb: string }[];
        };
        const coins = (json.coins ?? []).slice(0, 6);
        cgCache.current.set(q, coins);
        setCgResults(coins);
      } catch {
        setCgResults([]);
      } finally {
        setCgLoading(false);
      }
    }, 450);
    return () => window.clearTimeout(id);
  }, [assetDropOpen, q, localHits.length]);
  const [calOffset, setCalOffset] = useState(0);
  const [selDay, setSelDay] = useState<string | null>(null);

  useEffect(() => {
    setTrades(loadTrades());
    setCapital(String(loadCapital()));
    setReady(true);
    const onUpdated = () => setTrades(loadTrades());
    window.addEventListener("tt-trades-updated", onUpdated);
    return () => window.removeEventListener("tt-trades-updated", onUpdated);
  }, []);

  useEffect(() => {
    if (ready) saveTrades(trades);
  }, [trades, ready]);

  const capNum = parseFloat(capital) || 0;
  const monthKey = todayIso().slice(0, 7);
  const monthTrades = useMemo(
    () =>
      trades.filter(
        (t) => t.date.startsWith(monthKey) && (t.status ?? "closed") === "closed",
      ),
    [trades, monthKey],
  );
  // Resumen solo del mes actual: en un mes nuevo no se arrastra lo pasado.
  const stats = useMemo(() => computeStats(monthTrades, capNum), [monthTrades, capNum]);
  const openTrades = useMemo(
    () =>
      trades
        .filter((t) => (t.status ?? "closed") === "open")
        .map((t, i) => ({ t, i }))
        .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
        .map((x) => x.t),
    [trades],
  );
  const closedTrades = useMemo(
    () =>
      trades
        .filter((t) => (t.status ?? "closed") === "closed")
        .map((t, i) => ({ t, i }))
        .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
        .map((x) => x.t),
    [trades],
  );
  // Historial solo del mes actual: no arrastra operaciones de meses pasados.
  // Se usa la misma regla que el Resumen (fecha de apertura en el mes actual)
  // para que ambas vistas coincidan. El Calendario sigue usando closedTrades
  // completo para poder navegar a meses anteriores.
  // Orden: primero la cerrada más recientemente (closedAt), luego apertura más
  // reciente y por último la última registrada. Así una operación abierta el 17
  // y cerrada el 19 queda por encima de las del 17 cerradas el mismo día.
  const historyTrades = useMemo(
    () =>
      trades
        .filter(
          (t) =>
            (t.status ?? "closed") === "closed" && t.date.startsWith(monthKey),
        )
        .map((t, i) => ({ t, i }))
        .sort((a, b) => {
          const closeA = a.t.closedAt ?? a.t.date;
          const closeB = b.t.closedAt ?? b.t.date;
          return (
            closeB.localeCompare(closeA) ||
            b.t.date.localeCompare(a.t.date) ||
            b.i - a.i
          );
        })
        .map((x) => x.t),
    [trades, monthKey],
  );

  const totalAssetOps = stats.byAsset.reduce((s, a) => s + a.count, 0);

  // Dominio del eje Y: siempre incluye el capital inicial (línea de referencia)
  // y se redondea a pasos "redondos". Antes el rango se recortaba al mínimo de
  // la curva, así que un drawdown normal parecía una cuenta liquidándose.
  const curveDomain = useMemo<[number, number]>(() => {
    const vals = stats.curve.map((p) => p.equity);
    if (vals.length === 0) return [0, 1];
    const low = Math.min(...vals, capNum);
    const high = Math.max(...vals, capNum);
    const span = Math.max(high - low, Math.abs(capNum) * 0.02, 1);
    const pad = span * 0.12;
    const lo = low - pad;
    const hi = high + pad;
    const rawStep = (hi - lo) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const multiplier = [1, 2, 2.5, 5, 10].find((m) => rawStep <= m * magnitude) ?? 10;
    const step = multiplier * magnitude;
    return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
  }, [stats.curve, capNum]);

  // Varias operaciones pueden caer el mismo día: mostramos la fecha una sola
  // vez en el eje X (el resto de puntos se mantiene para la línea y el tooltip).
  const curveTicks = useMemo(() => {
    const seen = new Set<string>();
    const ticks: string[] = [];
    for (const point of stats.curve) {
      if (seen.has(point.label)) continue;
      seen.add(point.label);
      ticks.push(point.label);
    }
    return ticks;
  }, [stats.curve]);

  const exposure = useMemo(() => {
    let risk = 0;
    let longs = 0;
    let shorts = 0;
    let protectedCount = 0;
    for (const t of openTrades) {
      if (t.direction === "long") longs += 1;
      else shorts += 1;
      if (t.be) {
        protectedCount += 1;
        continue;
      }
      if (t.risk != null) risk += t.risk;
    }
    return { risk, longs, shorts, protectedCount };
  }, [openTrades]);

  function persistCapital(value: string) {
    setCapital(value);
    const n = parseFloat(value);
    if (Number.isFinite(n) && n > 0) saveCapital(n);
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, date: todayIso() });
    setCustomAsset("");
    setCgIcon(null);
    setFormOpen(true);
  }

  function openEdit(trade: Trade) {
    setEditingId(trade.id);
    setForm({
      date: trade.date,
      asset: KNOWN_ASSETS.has(trade.asset) ? trade.asset : "OTRO",
      direction: trade.direction,
      pnl: String(trade.pnl),
      notes: trade.notes,
      isOpen: (trade.status ?? "closed") === "open",
      entry: trade.entry != null ? String(trade.entry) : "",
      timeframe: trade.timeframe ?? "H1",
      risk: trade.risk != null ? String(trade.risk) : "",
      be: trade.be ?? false,
    });
    setCustomAsset(KNOWN_ASSETS.has(trade.asset) ? "" : trade.asset);
    setCgIcon(trade.icon ?? null);
    setFormOpen(true);
  }

  function submitForm(e: FormEvent) {
    e.preventDefault();
    if (!form.date) return;
    const asset =
      form.asset === "OTRO" ? customAsset.trim().toUpperCase() || "OTRO" : form.asset;
    const entryNum = parseFloat(form.entry);
    const riskNum = parseFloat(form.risk);
    const timeframe = form.timeframe || undefined;
    const risk = Number.isFinite(riskNum) && riskNum > 0 ? riskNum : undefined;
    if (form.isOpen) {
      const prev = editingId ? trades.find((t) => t.id === editingId) : undefined;
      const next: Trade = {
        id: editingId ?? newId(),
        date: form.date,
        asset,
        direction: form.direction,
        pnl: 0,
        notes: form.notes.trim(),
        status: "open",
        ...(Number.isFinite(entryNum) ? { entry: entryNum } : {}),
        ...(timeframe ? { timeframe } : {}),
        ...(risk != null ? { risk } : {}),
        ...(form.be ? { be: true } : {}),
        ...(cgIcon ? { icon: cgIcon } : {}),
      };
      // Si se estaba editando una cerrada y se marca abierta, se conserva como abierta.
      void prev;
      setTrades((prevList) => {
        if (editingId) return prevList.map((t) => (t.id === editingId ? next : t));
        return [...prevList, next];
      });
      setFormOpen(false);
      setOpsTab("abiertas");
      return;
    }
    const pnl = parseFloat(form.pnl);
    if (!Number.isFinite(pnl)) return;
    const prevClosedAt = editingId
      ? trades.find((x) => x.id === editingId)?.closedAt
      : undefined;
    const next: Trade = {
      id: editingId ?? newId(),
      date: form.date,
      asset,
      direction: form.direction,
      pnl,
      notes: form.notes.trim(),
      status: "closed",
      closedAt: prevClosedAt ?? form.date,
      ...(Number.isFinite(entryNum) ? { entry: entryNum } : {}),
      ...(timeframe ? { timeframe } : {}),
      ...(risk != null ? { risk } : {}),
      ...(cgIcon ? { icon: cgIcon } : {}),
    };
    setTrades((prev) => {
      if (editingId) return prev.map((t) => (t.id === editingId ? next : t));
      return [...prev, next];
    });
    setFormOpen(false);
  }

  function closeTrade(id: string) {
    const t = trades.find((x) => x.id === id);
    if (!t) return;
    setClosingTrade(t);
    setClosePnl("");
  }

  function confirmClose(e: FormEvent) {
    e.preventDefault();
    if (!closingTrade) return;
    const pnl = parseFloat(closePnl);
    if (!Number.isFinite(pnl)) return;
    const id = closingTrade.id;
    const closedAt = todayIso();
    setTrades((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, pnl, status: "closed" as const, closedAt } : t,
      ),
    );
    setClosingTrade(null);
    setOpsTab("historial");
  }

  function toggleBE(id: string) {
    setTrades((prev) =>
      prev.map((t) => (t.id === id ? { ...t, be: !t.be } : t)),
    );
  }

  function removeTrade(id: string) {
    setTrades((prev) => prev.filter((t) => t.id !== id));
  }

  const rentTone =
    stats.rentabilidad > 0 ? "positive" : stats.rentabilidad < 0 ? "negative" : "";

  const monthPnl = useMemo(() => monthTrades.reduce((s, t) => s + t.pnl, 0), [monthTrades]);
  const monthRent = capNum > 0 ? (monthPnl / capNum) * 100 : 0;

  // P&L día a día del mes actual: alimenta la tira de barras del hero.
  const dailyPnl = useMemo(() => {
    const [year, month] = monthKey.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const byDay = new Map<string, number>();
    for (const t of monthTrades) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.pnl);
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const iso = `${monthKey}-${String(day).padStart(2, "0")}`;
      return { day, iso, pnl: byDay.get(iso) ?? 0 };
    });
  }, [monthKey, monthTrades]);

  const dailyMax = useMemo(
    () => Math.max(...dailyPnl.map((d) => Math.abs(d.pnl)), 1),
    [dailyPnl],
  );

  const bestDay = useMemo(() => {
    const best = dailyPnl.reduce((acc, d) => (d.pnl > acc.pnl ? d : acc), dailyPnl[0]);
    return best && best.pnl > 0 ? best : null;
  }, [dailyPnl]);

  const worstDay = useMemo(() => {
    const worst = dailyPnl.reduce((acc, d) => (d.pnl < acc.pnl ? d : acc), dailyPnl[0]);
    return worst && worst.pnl < 0 ? worst : null;
  }, [dailyPnl]);

  const activeDays = useMemo(() => dailyPnl.filter((d) => d.pnl !== 0).length, [dailyPnl]);

  const streak = useMemo(() => {
    const sorted = [...monthTrades].sort((a, b) => a.date.localeCompare(b.date));
    let s = 0;
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].pnl > 0) s++;
      else break;
    }
    return s;
  }, [monthTrades]);

  const calMonthKey = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + calOffset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }, [calOffset]);

  const calMonthName = useMemo(() => {
    const [y, m] = calMonthKey.split("-").map(Number);
    const n = new Date(y, m - 1, 1).toLocaleDateString("es-ES", {
      month: "long",
      year: "numeric",
    });
    return n.charAt(0).toUpperCase() + n.slice(1);
  }, [calMonthKey]);

  const selDayTrades = useMemo(
    () => (selDay ? closedTrades.filter((t) => t.date === selDay) : []),
    [closedTrades, selDay],
  );

  const calData = useMemo(() => {
    const byDay = new Map<string, { count: number; pnl: number }>();
    for (const t of closedTrades) {
      if (!t.date.startsWith(calMonthKey)) continue;
      const prev = byDay.get(t.date) ?? { count: 0, pnl: 0 };
      prev.count += 1;
      prev.pnl += t.pnl;
      byDay.set(t.date, prev);
    }
    const [y, m] = calMonthKey.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    // Lunes = 0 … Domingo = 6
    const lead = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: ({ iso: string; day: number; count: number; pnl: number } | null)[] = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calMonthKey}-${String(d).padStart(2, "0")}`;
      const v = byDay.get(iso) ?? { count: 0, pnl: 0 };
      cells.push({ iso, day: d, ...v });
    }
    const maxAbs = Math.max(1, ...cells.map((c) => Math.abs(c?.pnl ?? 0)));
    let bestIso: string | null = null;
    let worstIso: string | null = null;
    let best = -Infinity;
    let worst = Infinity;
    for (const c of cells) {
      if (!c || c.count === 0) continue;
      if (c.pnl > best) {
        best = c.pnl;
        bestIso = c.iso;
      }
      if (c.pnl < worst) {
        worst = c.pnl;
        worstIso = c.iso;
      }
    }
    // Peor día solo si realmente fue negativo; si coincide con el mejor, manda el rojo.
    const finalWorst = worst < 0 ? worstIso : null;
    const finalBest = bestIso === finalWorst ? null : bestIso;
    return { cells, maxAbs, bestIso: finalBest, worstIso: finalWorst };
  }, [closedTrades, calMonthKey]);

  const pnlTone = monthPnl > 0 ? "up" : monthPnl < 0 ? "down" : "";
  const monthLabel = new Date().toLocaleDateString("es-ES", { month: "long" });
  const monthName = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  if (!ready) return null;

  return (
    <div className="journal-page">
      <div className="page-header journal-header">
        <div>
          <h1>
            <NotebookPen size={26} /> Bitácora
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="pnl-hero-eyebrow">
            <span className={`pnl-hero-dot ${pnlTone || "flat"}`} aria-hidden="true" />
            {monthName} · {monthKey.slice(0, 4)}
          </span>
          {streak >= 2 && (
            <span className="streak-pill">
              <Flame size={14} /> En racha · {streak} wins
            </span>
          )}
          <button className="btn btn-primary" type="button" onClick={openCreate}>
            <Plus size={16} /> Nueva operación
          </button>
        </div>
      </div>

      <div className="bitacora-tabs" role="tablist" aria-label="Vista de bitácora">
        <button
          type="button"
          role="tab"
          aria-selected={view === "resumen"}
          className={`bitacora-tab${view === "resumen" ? " active" : ""}`}
          onClick={() => setView("resumen")}
        >
          Resumen
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "operaciones"}
          className={`bitacora-tab${view === "operaciones" ? " active" : ""}`}
          onClick={() => setView("operaciones")}
        >
          Operaciones
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "calendario"}
          className={`bitacora-tab${view === "calendario" ? " active" : ""}`}
          onClick={() => setView("calendario")}
        >
          Calendario
        </button>
      </div>

      {view === "calendario" ? (
        <div className="card ops-calendar-card">
          <div className="cal-head">
            <button
              type="button"
              className="cal-nav"
              aria-label="Mes anterior"
              onClick={() => {
                setCalOffset((v) => v - 1);
                setSelDay(null);
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <div className="cal-title">
              <span className="cal-month">{calMonthName}</span>
            </div>
            <button
              type="button"
              className="cal-nav"
              aria-label="Mes siguiente"
              disabled={calOffset >= 0}
              onClick={() => {
                setCalOffset((v) => Math.min(0, v + 1));
                setSelDay(null);
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="ops-calendar large">
            <div className="ops-cal-week">
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="ops-cal-grid">
              {calData.cells.map((c, i) => {
                if (c == null) return <span key={`e-${i}`} className="ops-cal-empty" />;
                const heat = c.count > 0 ? Math.min(0.22, (Math.abs(c.pnl) / calData.maxAbs) * 0.22) : 0;
                const bg =
                  c.count === 0
                    ? undefined
                    : c.pnl > 0
                      ? `rgba(185, 246, 65, ${heat.toFixed(3)})`
                      : c.pnl < 0
                        ? `rgba(255, 92, 92, ${heat.toFixed(3)})`
                        : undefined;
                return (
                  <button
                    key={c.iso}
                    type="button"
                    style={bg ? { background: bg } : undefined}
                    className={`ops-cal-day${c.count > 0 ? " has" : ""} ${c.pnl > 0 ? "up" : c.pnl < 0 ? "down" : ""}${c.iso === calData.bestIso ? " best" : ""}${c.iso === calData.worstIso ? " worst" : ""}${c.iso === selDay ? " sel" : ""}`}
                    title={`${c.iso}: ${c.count} ops · ${formatMoney(c.pnl)}`}
                    onClick={() => setSelDay((prev) => (prev === c.iso ? null : c.iso))}
                  >
                    <span className="ops-cal-num">{c.day}</span>
                    {c.count > 0 && (
                      <>
                        <span className="ops-cal-pnl">{formatMoney(c.pnl)}</span>
                        <span className="ops-cal-pnl short">{formatShortMoney(c.pnl)}</span>
                        <span className="ops-cal-count">
                          {c.count}{" "}
                          <span className="ops-cal-count-label">
                            {c.count === 1 ? "op" : "ops"}
                          </span>
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {selDay && (
            <div className="cal-detail">
              <div className="cal-detail-title">
                {selDay} · {formatMoney(selDayTrades.reduce((s, t) => s + t.pnl, 0))}
              </div>
              {selDayTrades.length === 0 ? (
                <div className="journal-empty">Sin operaciones ese día.</div>
              ) : (
                <ul className="cal-detail-list">
                  {selDayTrades.map((t) => (
                    <li key={t.id}>
                      <span className={`cal-side ${t.direction}`}>
                        {t.direction === "long" ? "LONG" : "SHORT"}
                      </span>
                      <AssetIcon asset={t.asset} size={16} icon={t.icon} />
                      <span className="fills-asset">${t.asset}</span>
                      {t.timeframe && <span className="tf-badge">{t.timeframe}</span>}
                      <span
                        className={`cal-result ${t.pnl > 0 ? "win" : t.pnl < 0 ? "loss" : "flat"}`}
                        title={t.pnl > 0 ? "Cerrada en positivo" : t.pnl < 0 ? "Cerrada en negativo" : "Break even"}
                      >
                        {t.pnl > 0 ? (
                          <CheckCheck size={15} />
                        ) : t.pnl < 0 ? (
                          <X size={15} />
                        ) : (
                          <Minus size={15} />
                        )}
                      </span>
                      <span className={`fills-pnl ${t.pnl > 0 ? "up" : t.pnl < 0 ? "down" : ""}`}>
                        {formatPnl(t.pnl)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {openTrades.length > 0 && (
            <div className="journal-empty">
              Tienes {openTrades.length} {openTrades.length === 1 ? "abierta" : "abiertas"} — vuelve a Operaciones para cerrarlas.
            </div>
          )}
        </div>
      ) : (
        <>
      {view === "resumen" && (<>
      <div className={`pnl-hero${pnlTone === "down" ? " down" : ""}`}>
        <div className="pnl-hero-main">
          <div className="pnl-hero-left">
            <div className="pnl-hero-head" style={{ marginBottom: 4 }}>
              <div className="pnl-hero-label" style={{ marginBottom: 0 }}>P&L DEL MES</div>
              <span className={`pnl-hero-chip ${pnlTone}`}>
                {monthRent > 0 ? "↑" : monthRent < 0 ? "↓" : "·"}{" "}
                {Math.abs(monthRent).toLocaleString("en-US", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                %
              </span>
            </div>
            <div className="pnl-hero-amount-row">
              <div className={`pnl-hero-amount ${pnlTone}`}>
                {monthPnl >= 0 ? "+" : "-"}${Math.abs(monthPnl).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="pnl-hero-meta">
              <span>Capital</span>
              <strong>
                ${capNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
              <span className="pnl-hero-arrow" aria-hidden="true">
                →
              </span>
              <strong className={pnlTone || "light"}>
                ${stats.equity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </div>
          </div>

          <div className="pnl-hero-tiles">
            <div className="pnl-tile tile-up">
              <div className="pnl-tile-head">
                <span className="pnl-tile-icon" aria-hidden="true">
                  <TrendingUp size={13} />
                </span>
                <span className="pnl-tile-label">Mejor día</span>
              </div>
              <span className={`pnl-tile-value${bestDay ? " up" : " muted"}`}>
                {bestDay ? formatMoney(bestDay.pnl) : "—"}
              </span>
              <span className="pnl-tile-sub">
                {bestDay ? `${bestDay.day}/${monthKey.slice(5, 7)}` : "sin datos"}
              </span>
            </div>
            <div className="pnl-tile tile-down">
              <div className="pnl-tile-head">
                <span className="pnl-tile-icon" aria-hidden="true">
                  <TrendingDown size={13} />
                </span>
                <span className="pnl-tile-label">Peor día</span>
              </div>
              <span className={`pnl-tile-value${worstDay ? " down" : " muted"}`}>
                {worstDay ? formatMoney(worstDay.pnl) : "—"}
              </span>
              <span className="pnl-tile-sub">
                {worstDay ? `${worstDay.day}/${monthKey.slice(5, 7)}` : "sin datos"}
              </span>
            </div>
            <div className="pnl-tile tile-days">
              <div className="pnl-tile-head">
                <span className="pnl-tile-icon" aria-hidden="true">
                  <CalendarDays size={13} />
                </span>
                <span className="pnl-tile-label">Días operados</span>
              </div>
              <span className="pnl-tile-value light">{activeDays}</span>
              <span className="pnl-tile-sub">de {dailyPnl.length} días</span>
              <span className="pnl-tile-meter" aria-hidden="true">
                <span
                  style={{
                    width: `${
                      dailyPnl.length > 0
                        ? Math.min(100, Math.round((activeDays / dailyPnl.length) * 100))
                        : 0
                    }%`,
                  }}
                />
              </span>
            </div>
          </div>
        </div>
      </div>


      <div className="journal-kpis">
        <div className="kpi-card kpi-ops">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Target size={16} />
            </span>
            <span className="kpi-title">Total ops</span>
          </div>
          <div className="kpi-value">{stats.total}</div>
          <div className="kpi-sub">
            {stats.wins}W · {stats.losses}L · {stats.be}BE
          </div>
        </div>
        <div className="kpi-card kpi-wr">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Trophy size={16} />
            </span>
            <span className="kpi-title">Winrate</span>
          </div>
          <div className="kpi-value">{stats.winrate.toFixed(1)}%</div>
          <div className="kpi-sub">
            {stats.wins} wins / {stats.wins + stats.losses} con resultado
          </div>
        </div>
        <div className="kpi-card kpi-pf">
          <div className="kpi-top">
            <span className="kpi-icon">
              <TrendingUp size={16} />
            </span>
            <span className="kpi-title">Profit Factor</span>
          </div>
          <div className="kpi-value">
            {Number.isFinite(stats.profitFactor) ? stats.profitFactor.toFixed(2) : "∞"}
          </div>
          <div className="kpi-sub">Ganancia / Pérdida bruta</div>
        </div>
        <div className="kpi-card kpi-rent">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Zap size={16} />
            </span>
            <span className="kpi-title">Rentabilidad</span>
          </div>
          <div className={`kpi-value ${rentTone}`}>
            {formatPct(stats.rentabilidad)}
          </div>
          <div className="kpi-sub">Equity / Capital inicial</div>
        </div>
      </div>
      </>)}

      <div className={`journal-main-row${view === "operaciones" ? " single" : ""}`}>
      {view === "resumen" && (
      <>
      <div className="card journal-chart-card">
        <div className="journal-chart-head">
          <div className="card-title">Curva de Capital</div>
          <div className="journal-chart-legend">
            <span className="legend-item">
              <span className="legend-line" /> Equity
            </span>
            <span className="legend-item">
              <span className="legend-dash" /> Capital inicial
            </span>
          </div>
        </div>
        <div className="journal-chart">
          {stats.curve.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.curve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BAR_GREEN} stopOpacity={0.2} />
                    <stop offset="100%" stopColor={BAR_GREEN} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis
                  dataKey="label"
                  ticks={curveTicks}
                  tick={{ fill: "#5a6575", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: "#5a6575", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  domain={curveDomain}
                  tickFormatter={(v: number) => `${Math.round(v)}`}
                />
                <Tooltip
                  contentStyle={{
                    background: "#151b24",
                    border: "1px solid #1e2633",
                    borderRadius: 10,
                    color: "#f0f2f5",
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "#f0f2f5" }}
                  itemStyle={{ color: "#f0f2f5" }}
                  labelFormatter={(label, payload) => {
                    const first = payload?.[0] as { payload?: { label?: string } } | undefined;
                    return first?.payload?.label ?? label;
                  }}
                  formatter={(value) => `$${Number(value ?? 0).toFixed(2)}`}
                />
                <ReferenceLine
                  y={capNum}
                  stroke="#7d8798"
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  name="Equity"
                  animationDuration={700}
                  stroke={BAR_GREEN}
                  strokeWidth={2}
                  fill="url(#eqFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="journal-empty">Aún no hay operaciones para graficar.</div>
          )}
        </div>
      </div>
      <div className="card journal-chart-card wr-card">
        <TraderRadar trades={closedTrades} capital={capNum} />
      </div>
      </>
      )}

      {view === "operaciones" && (
      <div className="card journal-ops-card standalone">
        <div className="fills-head">
          <span className="fills-title">Operaciones</span>
          <div className="fills-meta">
            <span>{formatCurrentMonth()}</span>
            <label className="capital-edit">
              Capital
              <span>$</span>
              <input
                type="number"
                min={1}
                step={10}
                value={capital}
                onChange={(e) => persistCapital(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="ops-tabs" role="tablist" aria-label="Operaciones">
          <button
            type="button"
            role="tab"
            aria-selected={opsTab === "abiertas"}
            className={`ops-tab${opsTab === "abiertas" ? " active" : ""}`}
            onClick={() => setOpsTab("abiertas")}
          >
            Abiertas{openTrades.length > 0 ? ` (${openTrades.length})` : ""}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={opsTab === "historial"}
            className={`ops-tab${opsTab === "historial" ? " active" : ""}`}
            onClick={() => setOpsTab("historial")}
          >
            Historial{historyTrades.length > 0 ? ` (${historyTrades.length})` : ""}
          </button>
        </div>
        {opsTab === "abiertas" ? (
          openTrades.length === 0 ? (
            <div className="journal-empty">
              Sin abiertas. Pulsa <strong>Nueva operación</strong> y marca “Operación abierta”.
            </div>
          ) : (
            <>
              <div className="exposure-strip">
                <span className="exposure-pill risk">
                  En riesgo {exposure.risk.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%
                </span>
                <span className="exposure-pill up">▲ {exposure.longs} long</span>
                <span className="exposure-pill down">▼ {exposure.shorts} short</span>
                {exposure.protectedCount > 0 && (
                  <span className="exposure-pill be">
                    <Shield size={12} /> {exposure.protectedCount} BE
                  </span>
                )}
              </div>
            <ul className="fills-list">
              {openTrades.map((t) => (
                <li
                  key={t.id}
                  className={`fills-row open ${t.direction}${t.be ? " be" : ""}`}
                  title={t.notes || undefined}
                >
                  <span className="fills-date">{formatFillDate(t.date)}</span>
                  <span className="open-pill">ABIERTA</span>
                  <span className="fills-asset"><AssetIcon asset={t.asset} size={16} icon={t.icon} />${t.asset}</span>
                  <span className="pill-group">
                    <span className={`fills-side ${t.direction}`}>
                      {t.direction === "long" ? "LONG" : "SHORT"}
                    </span>
                    {t.be && (
                      <span className="be-pill" title="Break even (protegida)">
                        <Shield size={11} />
                      </span>
                    )}
                  </span>
                  <span className="fills-note">
                    {[
                      t.timeframe ?? null,
                      t.entry != null ? `Entrada $${t.entry}` : null,
                      t.risk != null ? `Riesgo ${t.risk}%` : null,
                      t.notes || null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </span>
                  <span className="fills-actions always">
                    <button
                      type="button"
                      className={`be-btn${t.be ? " active" : ""}`}
                      title={t.be ? "Quitar break even" : "Marcar break even (protegida)"}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBE(t.id);
                      }}
                    >
                      <Shield size={12} /> {t.be ? "Desactivar" : "BE"}
                    </button>
                    <button
                      type="button"
                      className="close-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTrade(t.id);
                      }}
                    >
                      Cerrar
                    </button>
                    <button
                      type="button"
                      aria-label="Editar"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(t);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Eliminar"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeTrade(t.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            </>
          )
        ) : (
          historyTrades.length === 0 ? (
            <div className="journal-empty">
              Sin operaciones este mes ({formatCurrentMonth()}). Pulsa <strong>Nueva operación</strong> para registrar la primera.
            </div>
          ) : (
            <ul className="fills-list">
              {historyTrades.map((t) => (
                <li
                  key={t.id}
                  className={`fills-row${expandedId === t.id ? " expanded" : ""}`}
                  title={t.notes || undefined}
                  onClick={() =>
                    setExpandedId((prev) => (prev === t.id ? null : t.id))
                  }
                >
                  <span className="fills-date range" title={`${t.date}${t.closedAt && t.closedAt !== t.date ? ` → ${t.closedAt}` : ""}`}>
                    {formatRange(t.date, t.closedAt)}
                  </span>
                  <span className="fills-asset"><AssetIcon asset={t.asset} size={16} icon={t.icon} />${t.asset}</span>
                  <span className={`fills-side ${t.direction}`}>
                    {t.direction === "long" ? "LONG" : "SHORT"}
                  </span>
                  <span className="fills-tf">{t.timeframe && <span className="tf-badge" title={`Temporalidad ${t.timeframe}`}>{t.timeframe}</span>}</span>
                  <span
                    className="fills-risk"
                    title={t.risk != null ? `Riesgo ${t.risk}%` : "Sin riesgo registrado"}
                  >
                    {t.risk != null ? `Riesgo ${t.risk}%` : "—"}
                  </span>
                  <span
                    className={`fills-pnl ${t.pnl > 0 ? "up" : t.pnl < 0 ? "down" : ""}`}
                  >
                    {formatPnl(t.pnl)}
                  </span>
                  {t.notes && <span className="fills-note">{t.notes}</span>}
                  <span className="fills-actions">
                    <button
                      type="button"
                      aria-label="Editar"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(t);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Eliminar"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeTrade(t.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
      )}
      </div>

      {view === "resumen" && (
      <div className="journal-split">
        <div className="card">
          <div className="card-title">Distribución por activo</div>
          {stats.byAsset.length === 0 ? (
            <div className="journal-empty">Sin datos</div>
          ) : (
            <div className="asset-donut-wrap">
              <div className="asset-donut-chart">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={stats.byAsset}
                      dataKey="count"
                      nameKey="asset"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {stats.byAsset.map((a, i) => (
                        <Cell
                          key={a.asset}
                          fill={ASSET_COLORS[i % ASSET_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "#151b24",
                        border: "1px solid #1e2633",
                        borderRadius: 10,
                        color: "#f0f2f5",
                        fontSize: 12,
                      }}
                      labelStyle={{ color: "#f0f2f5" }}
                      itemStyle={{ color: "#f0f2f5" }}
                      formatter={(_value, _name, props) => {
                        const p = props?.payload as
                          | { asset: string; count: number; pnl: number }
                          | undefined;
                        if (!p) return ["", ""];
                        return [
                          `${p.count} ops · ${formatMoney(p.pnl)}`,
                          `$${p.asset}`,
                        ];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="asset-donut-center">
                  <span className="asset-donut-total">{totalAssetOps}</span>
                  <span className="asset-donut-label">ops</span>
                </div>
              </div>
              <ul className="asset-legend">
                {stats.byAsset.map((a, i) => (
                  <li key={a.asset}>
                    <span
                      className="asset-dot"
                      style={{ background: ASSET_COLORS[i % ASSET_COLORS.length] }}
                    />
                    <AssetIcon
                      asset={a.asset}
                      size={16}
                      icon={trades.find((t) => t.asset === a.asset)?.icon}
                    />
                    <span className="asset-name">{a.asset}</span>
                    <span className="asset-legend-count">
                      {totalAssetOps > 0
                        ? Math.round((a.count / totalAssetOps) * 100)
                        : 0}
                      %
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-title">P&L por día de semana</div>
          <div className="journal-chart journal-chart-sm">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={stats.byWeekday} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#5a6575", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#5a6575", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                  domain={[
                    (dataMin: number) => Math.min(0, Math.floor(dataMin)),
                    (dataMax: number) => Math.max(0, Math.ceil(dataMax)),
                  ]}
                />
                <Tooltip
                  contentStyle={{
                    background: "#151b24",
                    border: "1px solid #1e2633",
                    borderRadius: 10,
                    color: "#f0f2f5",
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "#f0f2f5" }}
                  itemStyle={{ color: "#f0f2f5" }}
                  cursor={{ fill: "transparent" }}
                  formatter={(value) => [formatMoney(Number(value ?? 0)), "P&L"]}
                />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {stats.byWeekday.map((d) => (
                    <Cell
                      key={d.day}
                      fill={d.pnl > 0 ? BAR_GREEN : d.pnl < 0 ? BAR_RED : BAR_MUTED}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      )}
        </>
      )}

      {formOpen && (
        <div className="journal-modal" onClick={() => setFormOpen(false)}>
          <form
            className="card journal-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitForm}
          >
            <div className="card-title">
              {editingId ? "Editar operación" : "Nueva operación"}
              <button
                type="button"
                className="copy-btn"
                aria-label="Cerrar"
                onClick={() => setFormOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Fecha</label>
                <input
                  type="date"
                  className="form-control"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label>Activo</label>
                <div className="asset-select">
                  <button
                    type="button"
                    className="form-control asset-select-btn"
                    onClick={() => {
                      setAssetQuery("");
                      setAssetDropOpen((v) => !v);
                    }}
                  >
                    <AssetIcon
                      asset={form.asset === "OTRO" ? customAsset || "?" : form.asset}
                      size={20}
                      icon={form.asset === "OTRO" ? (cgIcon ?? undefined) : undefined}
                    />
                    <span>{form.asset === "OTRO" ? customAsset || "Otro…" : form.asset}</span>
                    <span className="asset-caret">▾</span>
                  </button>
                  {assetDropOpen && (
                    <>
                      <div
                        className="asset-drop-backdrop"
                        onClick={() => setAssetDropOpen(false)}
                      />
                      <ul className="asset-drop">
                        <li className="asset-search-row">
                          <input
                            autoFocus
                            className="form-control asset-search"
                            value={assetQuery}
                            onChange={(e) => setAssetQuery(e.target.value)}
                            placeholder="Buscar… ej. btc"
                          />
                        </li>
                        {(() => {
                          const exact = KNOWN_ASSETS.has(q.toUpperCase());
                          return (
                            <>
                              {localHits.map(({ code, name }) => (
                                <li key={code}>
                                  <button
                                    type="button"
                                    className={`asset-option${form.asset === code ? " selected" : ""}`}
                                    onClick={() => {
                                      setCustomAsset("");
                                      setCgIcon(null);
                                      setForm((f) => ({ ...f, asset: code }));
                                      setAssetDropOpen(false);
                                    }}
                                  >
                                    <AssetIcon asset={code} size={20} />
                                    <span className="asset-code">{code}</span>
                                    <span className="asset-fullname">{name}</span>
                                  </button>
                                </li>
                              ))}
                              {cgLoading && (
                                <li className="asset-no-match">Buscando en CoinGecko…</li>
                              )}
                              {!cgLoading &&
                                cgResults.map((c) => (
                                  <li key={c.id}>
                                    <button
                                      type="button"
                                      className="asset-option"
                                      onClick={() => {
                                        setCustomAsset(c.symbol.toUpperCase());
                                        setCgIcon(c.thumb);
                                        setForm((f) => ({ ...f, asset: "OTRO" }));
                                        setAssetDropOpen(false);
                                      }}
                                    >
                                      <AssetIcon
                                        asset={c.symbol}
                                        size={20}
                                        icon={c.thumb}
                                      />
                                      <span className="asset-code">
                                        {c.symbol.toUpperCase()}
                                      </span>
                                      <span className="asset-fullname">{c.name}</span>
                                    </button>
                                  </li>
                                ))}
                              {q !== "" && !exact && (
                                <li>
                                  <button
                                    type="button"
                                    className="asset-option asset-use-custom"
                                    onClick={() => {
                                      const custom = q.toUpperCase();
                                      setCustomAsset(custom);
                                      setCgIcon(null);
                                      setForm((f) => ({ ...f, asset: "OTRO" }));
                                      setAssetDropOpen(false);
                                    }}
                                  >
                                    <AssetIcon asset={q.toUpperCase()} size={20} />
                                    <span>Usar “{q.toUpperCase()}”</span>
                                  </button>
                                </li>
                              )}
                              {localHits.length === 0 &&
                                !cgLoading &&
                                cgResults.length === 0 &&
                                q !== "" &&
                                exact && (
                                  <li className="asset-no-match">Sin resultados</li>
                                )}
                            </>
                          );
                        })()}
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </div>
            {form.asset === "OTRO" && (
              <div className="form-group">
                <label>Nombre del activo</label>
                <div className="custom-asset-row">
                  <AssetIcon asset={customAsset || "?"} size={22} icon={cgIcon ?? undefined} />
                  <input
                    className="form-control"
                    value={customAsset}
                    onChange={(e) => setCustomAsset(e.target.value)}
                    placeholder="Ej. DOGE"
                  />
                </div>
              </div>
            )}
            <div className="form-group">
              <label>Dirección</label>
              <div className="direction-toggle">
                <button
                  type="button"
                  className={`dir-btn long${form.direction === "long" ? " active" : ""}`}
                  onClick={() => setForm((f) => ({ ...f, direction: "long" }))}
                >
                  Long ↑
                </button>
                <button
                  type="button"
                  className={`dir-btn short${form.direction === "short" ? " active" : ""}`}
                  onClick={() => setForm((f) => ({ ...f, direction: "short" }))}
                >
                  Short ↓
                </button>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Temporalidad</label>
                <select
                  className="form-control"
                  value={form.timeframe}
                  onChange={(e) => setForm((f) => ({ ...f, timeframe: e.target.value }))}
                >
                  {TIMEFRAMES.map((tf) => (
                    <option key={tf} value={tf}>
                      {tf}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Riesgo (%)</label>
                <div className="input-wrapper">
                  <span className="prefix">%</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    className="form-control has-prefix"
                    value={form.risk}
                    onChange={(e) => setForm((f) => ({ ...f, risk: e.target.value }))}
                    placeholder="Ej. 2"
                  />
                </div>
              </div>
            </div>
            <div className="form-group">
              <label className="open-check">
                <input
                  type="checkbox"
                  checked={form.isOpen}
                  onChange={(e) => setForm((f) => ({ ...f, isOpen: e.target.checked }))}
                />
                Operación abierta (aún sin cerrar)
              </label>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Precio entrada (opcional)</label>
                <div className="input-wrapper">
                  <span className="prefix">$</span>
                  <input
                    type="number"
                    step="0.01"
                    className="form-control has-prefix"
                    value={form.entry}
                    onChange={(e) => setForm((f) => ({ ...f, entry: e.target.value }))}
                    placeholder="Ej. 67250"
                  />
                </div>
              </div>
              {!form.isOpen && (
                <div className="form-group">
                  <label>P&L ($)</label>
                  <div className="input-wrapper">
                    <span className="prefix">$</span>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control has-prefix"
                      value={form.pnl}
                      onChange={(e) => setForm((f) => ({ ...f, pnl: e.target.value }))}
                      placeholder="12.50  o  -8.00"
                      required={!form.isOpen}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="form-group">
              <label>Notas</label>
              <input
                className="form-control"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Setup, error, sesión…"
              />
            </div>
            <div className="btn-group">
              <button className="btn btn-primary" type="submit">
                {editingId ? "Guardar cambios" : "Registrar"}
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {closingTrade && (
        <div className="journal-modal" onClick={() => setClosingTrade(null)}>
          <form
            className="card journal-form close-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={confirmClose}
          >
            <div className="card-title">
              Cerrar operación
              <button
                type="button"
                className="copy-btn"
                aria-label="Cerrar"
                onClick={() => setClosingTrade(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="close-summary">
              <span className="fills-date">{formatFillDate(closingTrade.date)}</span>
              <span className={`fills-side ${closingTrade.direction}`}>
                {closingTrade.direction === "long" ? "▲ BUY" : "▼ SELL"}
              </span>
              <span className="fills-asset"><AssetIcon asset={closingTrade.asset} size={16} icon={closingTrade.icon} />${closingTrade.asset}</span>
              {closingTrade.timeframe && (
                <span className="fills-note">{closingTrade.timeframe}</span>
              )}
              {closingTrade.entry != null && (
                <span className="fills-note">Entrada ${closingTrade.entry}</span>
              )}
              {closingTrade.risk != null && (
                <span className="fills-note">Riesgo {closingTrade.risk}%</span>
              )}
            </div>
            <div className="form-group">
              <label>P&L final ($)</label>
              <div className="input-wrapper">
                <span className="prefix">$</span>
                <input
                  autoFocus
                  type="number"
                  step="0.01"
                  className="form-control has-prefix"
                  value={closePnl}
                  onChange={(e) => setClosePnl(e.target.value)}
                  placeholder="12.50  o  -8.00"
                  required
                />
              </div>
            </div>
            <div className="btn-group">
              <button className="btn btn-primary" type="submit">
                Cerrar
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setClosingTrade(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
