import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Brain,
  Calculator,
  Check,
  CircleStop,
  Copy,
  Crown,
  FlaskConical,
  Lightbulb,
  NotebookPen,
  PanelLeft,
  Percent,
  Scale,
  Shield,
  X,
  Zap,
} from "lucide-react";
import { Journal } from "@/components/journal";
import { loadTrades, saveTrades, type Trade } from "@/lib/journal";

type Section = "bitacora" | "consejos" | "formula";
type Direction = "long" | "short";

function formatNumber(num: number, decimals = 2) {
  if (!Number.isFinite(num)) return "—";
  return num.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatCurrency(num: number) {
  if (!Number.isFinite(num)) return "—";
  return "$" + formatNumber(num, 2);
}

// Precios: conserva la precisión en activos de precio bajo (p. ej. BTC, PEPE...)
function formatPrice(num: number) {
  if (!Number.isFinite(num)) return "—";
  const abs = Math.abs(num);
  const decimals =
    abs > 0 && abs < 1
      ? Math.min(12, Math.max(2, 4 - Math.floor(Math.log10(abs))))
      : 2;
  return (
    "$" +
    num.toLocaleString("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals,
    })
  );
}

function formatSize(num: number) {
  if (!Number.isFinite(num)) return "—";
  const decimals = Math.abs(num) >= 1_000_000 ? 0 : 4;
  return formatNumber(num, decimals);
}

function toInputPrice(num: number) {
  if (!Number.isFinite(num)) return "";
  const abs = Math.abs(num);
  const decimals =
    abs > 0 && abs < 1
      ? Math.min(12, Math.max(2, 4 - Math.floor(Math.log10(abs))))
      : 2;
  return num.toFixed(decimals).replace(/\.?0+$/, "");
}

function ttLoad(key: string, fallback: string): string {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function TradeTools() {
  const [section, setSection] = useState<Section>("bitacora");
  const [calcOpen, setCalcOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [direction, setDirection] = useState<Direction>(() => {
    const v = ttLoad("tt-direction", "long");
    return v === "short" ? "short" : "long";
  });
  const [capital, setCapital] = useState(() => ttLoad("tt-capital", "1000"));
  const [riesgoPct, setRiesgoPct] = useState(() => ttLoad("tt-riesgo", "1"));
  const [entrada, setEntrada] = useState(() => ttLoad("tt-entrada", "45235"));
  const [stopLossPct, setStopLossPct] = useState(() => ttLoad("tt-sl-pct", "5"));
  const [takeProfit, setTakeProfit] = useState(() => ttLoad("tt-tp", "47500"));
  const [leverage, setLeverage] = useState(() => ttLoad("tt-lev", "10"));
  const [feePct, setFeePct] = useState(() => ttLoad("tt-fee", "0.05"));
  const [copied, setCopied] = useState(false);
  const [copiedSl, setCopiedSl] = useState(false);
  const [calculado, setCalculado] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimer = useRef<number | null>(null);

  const markTyping = useCallback(() => {
    setIsTyping(true);
    if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setIsTyping(false), 1200);
  }, []);

  useEffect(() => {
    return () => {
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("tt-capital", capital);
      localStorage.setItem("tt-riesgo", riesgoPct);
      localStorage.setItem("tt-entrada", entrada);
      localStorage.setItem("tt-sl-pct", stopLossPct);
      localStorage.setItem("tt-tp", takeProfit);
      localStorage.setItem("tt-lev", leverage);
      localStorage.setItem("tt-fee", feePct);
      localStorage.setItem("tt-direction", direction);
    } catch {
      /* ignore */
    }
  }, [capital, riesgoPct, entrada, stopLossPct, takeProfit, leverage, feePct, direction]);

  useEffect(() => {
    const saved = localStorage.getItem("tradetools-nav-collapsed");
    if (saved === "1") setCollapsed(true);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("tradetools-nav-collapsed", next ? "1" : "0");
      return next;
    });
  }

  function goSection(next: Section) {
    setSection(next);
    setMobileOpen(false);
  }

  function switchDirection(next: Direction) {
    setDirection(next);
    const entry = parseFloat(entrada) || 0;
    const tp = parseFloat(takeProfit) || 0;
    if (entry <= 0) return;
    // El Stop Loss es porcentual, así que se recalcula solo al cambiar de dirección.
    // Solo ajustamos el TP si queda en el lado equivocado.
    if (next === "long" && !(tp > entry)) setTakeProfit(toInputPrice(entry * 1.15));
    if (next === "short" && !(tp > 0 && tp < entry)) setTakeProfit(toInputPrice(entry * 0.85));
  }

  // Precio de Stop Loss derivado (sin redondear) a partir de la entrada y el %
  const slPrice = useMemo(() => {
    const entry = parseFloat(entrada) || 0;
    const pct = parseFloat(stopLossPct) || 0;
    if (entry <= 0 || pct <= 0) return 0;
    return direction === "long" ? entry * (1 - pct / 100) : entry * (1 + pct / 100);
  }, [entrada, stopLossPct, direction]);

  function resetForm() {
    setCapital("1000");
    setRiesgoPct("1");
    setEntrada("45235");
    setStopLossPct("5");
    setTakeProfit("47500");
    setLeverage("10");
    setFeePct("0.05");
    setDirection("long");
    setCalculado(false);
  }

  const errors = useMemo(() => {
    const list: string[] = [];
    const cap = parseFloat(capital) || 0;
    const risk = parseFloat(riesgoPct) || 0;
    const entry = parseFloat(entrada) || 0;
    const slPct = parseFloat(stopLossPct) || 0;
    const lev = parseFloat(leverage) || 0;
    if (cap <= 0) list.push("Introduce un capital válido mayor que 0.");
    if (!(risk > 0 && risk <= 100))
      list.push("El riesgo debe estar entre 0.1% y 100%.");
    if (entry <= 0) list.push("Introduce un precio de entrada válido.");
    if (!(slPct > 0 && slPct < 100))
      list.push("El Stop Loss debe estar entre 0.01% y 99%.");
    if (!(lev >= 1 && lev <= 125))
      list.push("El apalancamiento debe estar entre 1x y 125x.");
    return list;
  }, [capital, riesgoPct, entrada, stopLossPct, leverage]);

  const tpWarning = useMemo(() => {
    const entry = parseFloat(entrada) || 0;
    const tp = parseFloat(takeProfit) || 0;
    if (!(tp > 0) || !(entry > 0)) return null;
    if (direction === "long" && tp <= entry)
      return "En Long el Take Profit debería estar por encima de la entrada.";
    if (direction === "short" && tp >= entry)
      return "En Short el Take Profit debería estar por debajo de la entrada.";
    return null;
  }, [entrada, takeProfit, direction]);

  const liqWarning = useMemo(() => {
    const lev = parseFloat(leverage) || 1;
    const entry = parseFloat(entrada) || 0;
    if (!(entry > 0) || !(slPrice > 0) || !(lev > 0)) return null;
    const liq = direction === "long" ? entry * (1 - 1 / lev) : entry * (1 + 1 / lev);
    if (direction === "long" && liq >= slPrice) return "La liquidación llega antes que el stop loss.";
    if (direction === "short" && liq <= slPrice) return "La liquidación llega antes que el stop loss.";
    return null;
  }, [entrada, slPrice, leverage, direction]);

  const result = useMemo(() => {
    const cap = parseFloat(capital) || 0;
    const risk = parseFloat(riesgoPct) || 0;
    const entry = parseFloat(entrada) || 0;
    const slPct = parseFloat(stopLossPct) || 0;
    const tp = parseFloat(takeProfit) || 0;
    const lev = parseFloat(leverage) || 1;
    const fee = parseFloat(feePct) || 0;

    if (errors.length > 0) return null;
    if (cap <= 0 || risk <= 0 || entry <= 0 || slPrice <= 0) return null;

    const capitalRiesgo = cap * (risk / 100);
    // Distancia al SL desde el % exacto (sin redondear el precio del SL)
    const distanciaSL = entry * (slPct / 100);
    if (!(distanciaSL > 0)) return null;

    const posicionSize = capitalRiesgo / distanciaSL;
    const valorPosicion = posicionSize * entry;
    const margen = valorPosicion / Math.max(lev, 1);
    const margenPct = (margen / cap) * 100;
    const feeCost = valorPosicion * (fee / 100) * 2;
    const liqPrice =
      direction === "long"
        ? entry * (1 - 1 / Math.max(lev, 1))
        : entry * (1 + 1 / Math.max(lev, 1));

    let ratioRR: number | null = null;
    let gananciaTP: number | null = null;
    let gananciaNeta: number | null = null;
    if (tp > 0 && tp !== entry) {
      const distanciaTP = direction === "long" ? tp - entry : entry - tp;
      // Solo hay ganancia si el TP está del lado correcto
      if (distanciaTP > 0) {
        ratioRR = distanciaTP / distanciaSL;
        gananciaTP = posicionSize * distanciaTP;
        gananciaNeta = gananciaTP - feeCost;
      }
    }

    return {
      posicionSize,
      capitalRiesgo,
      riesgoPct: risk,
      slPrice,
      slPct,
      distanciaSL,
      valorPosicion,
      margen,
      margenPct,
      leverage: lev,
      ratioRR,
      gananciaTP,
      gananciaNeta,
      feeCost,
      feePct: fee,
      liqPrice,
    };
  }, [capital, riesgoPct, entrada, stopLossPct, takeProfit, leverage, feePct, direction, errors, slPrice]);

  const rrTone =
    result?.ratioRR == null
      ? ""
      : result.ratioRR >= 2
        ? "positive"
        : result.ratioRR >= 1
          ? "warning"
          : "negative";

  const rrLabel =
    result?.ratioRR == null
      ? "Introduce Take Profit"
      : result.ratioRR >= 2
        ? "Excelente (≥1:2)"
        : result.ratioRR >= 1
          ? "Aceptable"
          : "Bajo (<1:1)";

  const rewardFlex = Math.max(result?.ratioRR ?? 2.4, 0.3);

  const profitPct =
    result?.gananciaTP != null && parseFloat(capital) > 0
      ? (result.gananciaTP / parseFloat(capital)) * 100
      : null;

  async function copyPositionValue() {
    if (!result) return;
    const lines = [
      `Plan ${direction.toUpperCase()} · ${formatPrice(parseFloat(entrada) || 0)}`,
      `Valor: ${formatCurrency(result.valorPosicion)}`,
      `Margen: ${formatCurrency(result.margen)} (${formatNumber(result.margenPct, 2)}% · ${formatNumber(result.leverage, 0)}x)`,
      `Riesgo: ${formatCurrency(result.capitalRiesgo)} (${formatNumber(result.riesgoPct, 2)}%)`,
      `SL: ${formatPrice(result.slPrice)} (${formatNumber(result.slPct, 2)}%) · dist ${formatPrice(result.distanciaSL)}`,
      result.ratioRR != null
        ? `TP: ${formatPrice(parseFloat(takeProfit) || 0)} · R:R 1:${formatNumber(result.ratioRR, 2)} · +${formatCurrency(result.gananciaTP ?? 0)} (neta +${formatCurrency(result.gananciaNeta ?? 0)})`
        : `TP: —`,
      `Fees est: ${formatCurrency(result.feeCost)} (${formatNumber(result.feePct, 3)}%/lado)`,
      `Liq aprox: ${formatPrice(result.liqPrice)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  }

  async function copySlPrice() {
    if (!slPrice) return;
    try {
      // Usamos formatPrice para evitar decimales extra de punto flotante
      const formatted = formatPrice(slPrice).replace("$", "");
      await navigator.clipboard.writeText(formatted);
      setCopiedSl(true);
      window.setTimeout(() => setCopiedSl(false), 1400);
    } catch {
      /* ignore */
    }
  }

  function openTradeFromCalc() {
    if (!result) return;
    const newTrade: Trade = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      date: new Date().toISOString().slice(0, 10),
      asset: "BTC",
      direction,
      status: "open",
      risk: Number(result.capitalRiesgo.toFixed(2)),
      pnl: 0,
      entry: parseFloat(entrada) || 0,
      timeframe: "H1",
      notes: "",
    };
    saveTrades([newTrade, ...loadTrades()]);
    window.dispatchEvent(new Event("tt-trades-updated"));
    setSection("bitacora");
    setCalcOpen(false);
  }

  function handleCalculate() {
    setCalculado(true);
  }

  return (
    <div className="app-shell">
      <button
        className="menu-toggle"
        aria-label="Menú"
        onClick={() => setMobileOpen((v) => !v)}
      >
        <PanelLeft size={20} />
      </button>
      <div className={`overlay${mobileOpen ? " open" : ""}`} onClick={() => setMobileOpen(false)} />

      <aside className={`sidebar${mobileOpen ? " open" : ""}`}>
        <div className="sidebar-header">
          <div className="logo">
            <Shield size={20} strokeWidth={2.2} />
          </div>
          <div className="logo-text">Trade<span>Tools</span></div>
        </div>

        <nav className="nav-menu">
          <button className={`nav-item${section === "bitacora" ? " active" : ""}`} onClick={() => goSection("bitacora")}>
            <NotebookPen size={16} /> <span>Bitácora</span> <span className="vip-badge"><Crown size={11} /> VIP</span>
          </button>
          <button className={`nav-item${section === "consejos" ? " active" : ""}`} onClick={() => goSection("consejos")}>
            <Lightbulb size={16} /> <span>Consejos</span>
          </button>
          <button className={`nav-item${section === "formula" ? " active" : ""}`} onClick={() => goSection("formula")}>
            <FlaskConical size={16} /> <span>Fórmulas</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`calc-trigger-btn${calcOpen ? " active" : ""}`}
            onClick={() => { setCalcOpen(true); setMobileOpen(false); }}
          >
            <Calculator size={16} /> <span>Calculadora</span>
          </button>
          <div className="direction-picker">
            <button className={`dir-btn long${direction === "long" ? " active" : ""}`} onClick={() => switchDirection("long")}>
              <ArrowUp size={14} /> Long
            </button>
            <button className={`dir-btn short${direction === "short" ? " active" : ""}`} onClick={() => switchDirection("short")}>
              <ArrowDown size={14} /> Short
            </button>
          </div>
          <div className="version">v1.0</div>
        </div>
      </aside>

      <main className="main-content">
        {calcOpen && (
          <div className="calc-modal-overlay" onClick={() => setCalcOpen(false)}>
            <div className="calc-modal ios-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Calculadora">
              <header className="ios-titlebar">
                <div className="ios-traffic-lights">
                  <button type="button" className="tl tl-red" aria-label="Cerrar calculadora" onClick={() => setCalcOpen(false)} />
                  <span className="tl tl-yellow" />
                  <span className="tl tl-green" />
                </div>
                <h1 className="ios-title">Calculadora</h1>
                <div className="ios-seg-dir">
                  <button
                    type="button"
                    className={`ios-seg-btn${direction === "long" ? " active-long" : ""}`}
                    onClick={() => { switchDirection("long"); markTyping(); }}
                  >
                    ↑ Long
                  </button>
                  <button
                    type="button"
                    className={`ios-seg-btn${direction === "short" ? " active-short" : ""}`}
                    onClick={() => { switchDirection("short"); markTyping(); }}
                  >
                    ↓ Short
                  </button>
                </div>
              </header>

              <div className="ios-body">
                <div className="ios-col">
                  <div className="ios-section-label">Capital y riesgo</div>
                  <div className="ios-group">
                    <div className="ios-row">
                      <span className="ios-row-label ios-blue">Capital</span>
                      <div className="ios-row-input">
                        <input
                          type="number"
                          value={capital}
                          min={0}
                          step={100}
                          onChange={(e) => { setCapital(e.target.value); markTyping(); }}
                          onFocus={markTyping}
                        />
                        <span className="ios-unit">$</span>
                      </div>
                    </div>

                    <div className="ios-row ios-row-col">
                      <div className="ios-row-top">
                        <span className="ios-row-label">Riesgo por operación</span>
                        <div className="ios-row-input">
                          <input
                            type="number"
                            value={riesgoPct}
                            min={0.1}
                            max={100}
                            step={0.1}
                            onChange={(e) => { setRiesgoPct(e.target.value); markTyping(); }}
                            onFocus={markTyping}
                          />
                          <span className="ios-unit">%</span>
                        </div>
                      </div>
                      <div className="ios-segmented">
                        {["0.5", "1", "2", "5"].map((v) => (
                          <button
                            key={v}
                            type="button"
                            className={`ios-seg-item${riesgoPct === v ? " active" : ""}`}
                            onClick={() => { setRiesgoPct(v); markTyping(); }}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ios-row ios-row-col">
                      <div className="ios-row-top">
                        <span className="ios-row-label">Apalancamiento</span>
                        <div className="ios-row-input">
                          <input
                            type="number"
                            value={leverage}
                            min={1}
                            max={125}
                            step={1}
                            onChange={(e) => { setLeverage(e.target.value); markTyping(); }}
                            onFocus={markTyping}
                          />
                          <span className="ios-unit">x</span>
                        </div>
                      </div>
                      <div className="ios-segmented">
                        {["10", "20", "40", "125"].map((v) => (
                          <button
                            key={v}
                            type="button"
                            className={`ios-seg-item${leverage === v ? " active" : ""}`}
                            onClick={() => { setLeverage(v); markTyping(); }}
                          >
                            {v}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="ios-section-label">Niveles</div>
                  <div className="ios-group">
                    <div className="ios-row">
                      <span className="ios-row-label ios-blue">Entrada</span>
                      <div className="ios-row-input">
                        <input
                          type="number"
                          value={entrada}
                          min={0}
                          step="any"
                          onChange={(e) => { setEntrada(e.target.value); markTyping(); }}
                          onFocus={markTyping}
                        />
                        <span className="ios-unit">$</span>
                      </div>
                    </div>

                    <div className="ios-row">
                      <div className="ios-row-meta">
                        <span className="ios-row-label">Stop loss</span>
                        <span className="ios-row-sub">Precio SL: {formatPrice(slPrice)}</span>
                      </div>
                      <div className="ios-row-input">
                        <input
                          type="number"
                          value={stopLossPct}
                          min={0.01}
                          max={99}
                          step={0.1}
                          onChange={(e) => { setStopLossPct(e.target.value); markTyping(); }}
                          onFocus={markTyping}
                        />
                        <span className="ios-unit">%</span>
                      </div>
                    </div>

                    <div className="ios-row">
                      <span className="ios-row-label">Take profit</span>
                      <div className="ios-row-input">
                        <input
                          type="number"
                          value={takeProfit}
                          min={0}
                          step="any"
                          placeholder="Opcional"
                          onChange={(e) => { setTakeProfit(e.target.value); markTyping(); }}
                          onFocus={markTyping}
                        />
                        <span className="ios-unit">$</span>
                      </div>
                    </div>

                    <div className="ios-row">
                      <div className="ios-row-meta">
                        <span className="ios-row-label">Fee por lado</span>
                        <span className="ios-row-sub">0.05% es lo habitual en futuros</span>
                      </div>
                      <div className="ios-row-input">
                        <input
                          type="number"
                          value={feePct}
                          min={0}
                          max={5}
                          step={0.01}
                          onChange={(e) => { setFeePct(e.target.value); markTyping(); }}
                          onFocus={markTyping}
                        />
                        <span className="ios-unit">%</span>
                      </div>
                    </div>
                  </div>

                  {errors.length > 0 && (
                    <div className="error-box" role="alert">
                      <strong>Revisa:</strong>
                      <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
                    </div>
                  )}

                  <div className="ios-actions">
                    <button
                      type="button"
                      className="ios-open-btn"
                      onClick={openTradeFromCalc}
                      disabled={!result || errors.length > 0}
                    >
                      Abrir
                    </button>
                    <button
                      type="button"
                      className="ios-reset-btn"
                      aria-label="Copiar precio SL"
                      onClick={copySlPrice}
                      disabled={!slPrice}
                    >
                      {copiedSl ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                    <button type="button" className="ios-reset-btn" onClick={resetForm}>
                      Restablecer parámetros
                    </button>
                  </div>

                  {(() => {
                    const r = parseFloat(riesgoPct) || 0;
                    const msg =
                      r > 5
                        ? `Riesgo elevado (${r}%): arriesgar más del 5% puede comprometer tu cuenta.`
                        : r > 2
                          ? `Riesgo moderado-alto (${r}%): cuida tu racha de pérdidas.`
                          : "Se guarda automáticamente. Gestión conservadora: arriesga entre 0.5% y 2% por operación.";
                    return <p className={`ios-footnote${r > 5 ? " danger" : r > 2 ? " warn" : ""}`}>{msg}</p>;
                  })()}
                </div>

                <div className="ios-col">
                  <div className="ios-section-label">Resultado · {direction === "long" ? "Long" : "Short"}</div>

                  {errors.length > 0 ? (
                    <div className="empty-state">
                      <span className="empty-icon">⚠</span>
                      <p>Corrige los errores para ver resultados.</p>
                    </div>
                  ) : (
                    <>
                      <div className="ios-hero">
                        <div className="ios-hero-top">
                          <div className="ios-hero-label">Ganancia potencial al TP</div>
                          <span className="ios-lev-tag">{formatNumber(result?.leverage ?? (parseFloat(leverage) || 1), 0)}x</span>
                        </div>
                        <div className="ios-hero-value">
                          {result?.gananciaTP != null ? "+" + formatCurrency(result.gananciaTP) : "—"}
                        </div>
                        <div className="ios-hero-sub">
                          {profitPct != null ? (
                            <>
                              <span className="ios-lev-tag">+{formatNumber(profitPct, 2)}%</span>
                              <span>del capital{result?.gananciaNeta != null ? ` · Neta: +${formatCurrency(result.gananciaNeta)}` : ""}</span>
                            </>
                          ) : (
                            "Define Take Profit"
                          )}
                        </div>
                      </div>

                      {liqWarning && (
                        <div className="ios-alert" role="status">{liqWarning}</div>
                      )}
                      {tpWarning && (
                        <div className="ios-alert" role="status">{tpWarning}</div>
                      )}

                      <div className="ios-group">
                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Riesgo</span>
                            <span className="ios-row-sub">{result ? result.riesgoPct + "% del capital" : "—"}</span>
                          </div>
                          <span className="ios-metric neg">{result ? formatCurrency(result.capitalRiesgo) : "—"}</span>
                        </div>

                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Ratio R:R</span>
                            <span className="ios-row-sub">{rrLabel}</span>
                          </div>
                          <span className={`ios-metric ${rrTone}`}>
                            {result?.ratioRR != null ? "1 : " + formatNumber(result.ratioRR, 2) : "—"}
                          </span>
                        </div>

                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Margen</span>
                            <span className="ios-row-sub">
                              {result ? formatNumber(result.margenPct, 2) + "% del capital · " + formatNumber(result.leverage, 0) + "x" : "—"}
                            </span>
                          </div>
                          <span className="ios-metric">{result ? formatCurrency(result.margen) : "—"}</span>
                        </div>

                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Valor de posición</span>
                            <span className="ios-row-sub">Tamaño: {result ? formatSize(result.posicionSize) : "—"}</span>
                          </div>
                          <span className="ios-metric">{result ? formatCurrency(result.valorPosicion) : "—"}</span>
                        </div>

                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Fees ida y vuelta</span>
                            <span className="ios-row-sub">{result ? formatNumber(result.feePct, 2) + "% por lado" : "—"}</span>
                          </div>
                          <span className="ios-metric">{result ? formatCurrency(result.feeCost) : "—"}</span>
                        </div>

                        <div className="ios-row">
                          <div className="ios-row-meta">
                            <span className="ios-row-label">Liquidación aprox.</span>
                            <span className="ios-row-sub">Precio de liquidación</span>
                          </div>
                          <span className="ios-metric warn">{result ? formatPrice(result.liqPrice) : "—"}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {section === "bitacora" && <section className="section active"><Journal /></section>}

        {section === "consejos" && (
          <section className="section active">
            <div className="page-header"><h1>Consejos de Gestión de Riesgo</h1></div>
            <div className="tips-card">
              <ul className="tips-list">
                <li>
                  <div className="tip-icon"><Percent size={16} /></div>
                  <div className="tip-content"><h4>Nunca arriesgues más del 1-2% por trade</h4><p>Esta es la regla de oro. Con un 1% de riesgo, puedes tener 20 pérdidas seguidas y solo perderías el 20% de tu cuenta.</p></div>
                </li>
                <li>
                  <div className="tip-icon"><Scale size={16} /></div>
                  <div className="tip-content"><h4>Busca ratios R:R de al menos 1:2</h4><p>Si arriesgas $100, apunta a ganar al menos $200. Así, incluso con un winrate del 40%, serás rentable a largo plazo.</p></div>
                </li>
                <li>
                  <div className="tip-icon"><CircleStop size={16} /></div>
                  <div className="tip-content"><h4>Siempre usa Stop Loss</h4><p>Nunca operes sin un nivel de invalidación claro. El stop loss es tu seguro de vida en el mercado.</p></div>
                </li>
                <li>
                  <div className="tip-icon"><Brain size={16} /></div>
                  <div className="tip-content"><h4>Controla las emociones</h4><p>Después de una racha de pérdidas, reduce el tamaño o toma un descanso.</p></div>
                </li>
              </ul>
            </div>
          </section>
        )}

        {section === "formula" && (
          <section className="section active">
            <div className="page-header"><h1>Fórmulas utilizadas</h1></div>
            <div className="tips-card">
              <div className="formula-block">
                <h3>1. Capital en riesgo</h3>
                <code>Capital × (Riesgo % / 100)</code>
              </div>
              <div className="formula-block">
                <h3>2. Distancia al Stop Loss</h3>
                <code>|Entrada − Stop Loss|</code>
              </div>
              <div className="formula-block">
                <h3>3. Tamaño de posición</h3>
                <code>Capital en riesgo ÷ Distancia SL</code>
              </div>
              <div className="formula-block">
                <h3>4. Ratio Riesgo:Recompensa</h3>
                <code>(Take Profit − Entrada) ÷ (Entrada − Stop Loss)</code>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
