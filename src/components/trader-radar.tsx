import { useMemo, useState } from "react";
import {
  CalendarCheck,
  Crosshair,
  Gauge,
  Hexagon,
  List,
  Shield,
  Target,
  TrendingUp,
} from "lucide-react";
import { computeStats, type Trade } from "@/lib/journal";

type Axis = {
  key: string;
  label: string;
  value: number; // 0-100
  display: string;
  Icon: typeof Target;
  valid: boolean;
};

function clamp100(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Interpolación lineal por tramos: [[x,y], ...] con x ascendente. */
function scale(x: number, points: [number, number][]): number {
  if (!Number.isFinite(x)) return 0;
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (x <= x2) {
      const t = x2 === x1 ? 0 : (x - x1) / (x2 - x1);
      return y1 + (y2 - y1) * t;
    }
  }
  return points[points.length - 1][1];
}

/** Suaviza hacia 50 con muestra pequeña: 1 operación no es un perfil. */
function shrinkToNeutral(value: number, n: number, k = 8) {
  if (n <= 0) return 0;
  return (value * n + 50 * k) / (n + k);
}

function mondayKey(iso: string): string | null {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

/**
 * Perfil del trader sobre el histórico completo (no el mes en curso).
 * 6 ejes repartidos en resultado / riesgo / proceso, y cada eje puede quedar
 * "sin datos" en vez de aportar un 0 que hundiría el rango.
 */
export function computeRadar(
  trades: Trade[],
  capital: number,
): { axes: Axis[]; score: number; rank: string; validCount: number } {
  const closed = trades.filter((t) => (t.status ?? "closed") === "closed");
  const stats = computeStats(closed, capital);
  const decided = stats.wins + stats.losses;

  // 1. Precisión — winrate suavizado por tamaño de muestra.
  const precisionRaw = decided > 0 ? (stats.wins / decided) * 100 : 0;
  const precision = decided > 0 ? clamp100(shrinkToNeutral(precisionRaw, decided)) : 0;

  // 2. Payoff — ganancia media / pérdida media (calidad por operación).
  const avgWin = stats.wins > 0 ? stats.grossWin / stats.wins : 0;
  const avgLoss = stats.losses > 0 ? stats.grossLoss / stats.losses : 0;
  const payoff = avgLoss > 0 ? avgWin / avgLoss : avgWin > 0 ? Infinity : 0;
  const payoffValid = decided > 0;
  const payoffScore = Number.isFinite(payoff)
    ? clamp100(
        scale(payoff, [
          [0, 0],
          [1, 40],
          [1.5, 62],
          [2, 78],
          [3, 95],
          [4, 100],
        ]),
      )
    : 100;

  // 3. Riesgo por operación — % del capital arriesgado (menos es mejor).
  const riskPcts: number[] = [];
  if (capital > 0) {
    for (const t of closed) {
      if (t.risk != null && t.risk > 0) riskPcts.push((t.risk / capital) * 100);
    }
  }
  const avgRisk = riskPcts.length
    ? riskPcts.reduce((s, v) => s + v, 0) / riskPcts.length
    : 0;
  const riskScore = clamp100(
    scale(avgRisk, [
      [1, 100],
      [2, 80],
      [3, 60],
      [5, 30],
      [8, 0],
    ]),
  );

  // 4. Control DD — max drawdown de la curva (curva más amable que antes).
  let peak = stats.curve.length > 0 ? stats.curve[0].equity : 0;
  let maxDD = 0;
  for (const p of stats.curve) {
    if (p.equity > peak) peak = p.equity;
    if (peak > 0) {
      const dd = ((peak - p.equity) / peak) * 100;
      if (dd > maxDD) maxDD = dd;
    }
  }
  const ddScore = clamp100(
    scale(maxDD, [
      [5, 100],
      [10, 85],
      [20, 60],
      [30, 38],
      [50, 0],
    ]),
  );

  // 5. Disciplina — plan completo (riesgo + entrada + temporalidad), con crédito parcial.
  let planFull = 0;
  let planFields = 0;
  let anyPlan = false;
  for (const t of closed) {
    const fields = (t.risk != null ? 1 : 0) + (t.entry != null ? 1 : 0) + (t.timeframe ? 1 : 0);
    planFields += fields;
    if (fields === 3) planFull += 1;
    if (fields > 0) anyPlan = true;
  }
  const disciplina = closed.length > 0 ? clamp100((planFields / (closed.length * 3)) * 100) : 0;

  // 6. Constancia — semanas cerradas en verde (no duplica el winrate por operación).
  const byWeek = new Map<string, number>();
  for (const t of closed) {
    const key = mondayKey(t.date);
    if (!key) continue;
    byWeek.set(key, (byWeek.get(key) ?? 0) + t.pnl);
  }
  let greenWeeks = 0;
  for (const v of byWeek.values()) if (v > 0) greenWeeks += 1;
  const weekCount = byWeek.size;
  const constancia =
    weekCount > 0
      ? clamp100(shrinkToNeutral((greenWeeks / weekCount) * 100, weekCount, 2))
      : 0;

  const axes: Axis[] = [
    {
      key: "precision",
      label: "Precisión",
      value: precision,
      display: decided > 0 ? `${precisionRaw.toFixed(0)}% WR` : "—",
      Icon: Crosshair,
      valid: decided > 0,
    },
    {
      key: "payoff",
      label: "Payoff",
      value: payoffScore,
      display: payoffValid ? (Number.isFinite(payoff) ? `×${payoff.toFixed(2)}` : "×∞") : "—",
      Icon: TrendingUp,
      valid: payoffValid,
    },
    {
      key: "riesgo",
      label: "Riesgo",
      value: riskScore,
      display: riskPcts.length ? `${avgRisk.toFixed(1)}% cap` : "—",
      Icon: Shield,
      valid: riskPcts.length > 0,
    },
    {
      key: "dd",
      label: "Control DD",
      value: ddScore,
      display: stats.curve.length > 1 ? `DD ${maxDD.toFixed(1)}%` : "—",
      Icon: Gauge,
      valid: stats.curve.length > 1,
    },
    {
      key: "disciplina",
      label: "Disciplina",
      value: disciplina,
      display: anyPlan ? `${planFull}/${closed.length} plan` : "—",
      Icon: Target,
      valid: anyPlan,
    },
    {
      key: "constancia",
      label: "Constancia",
      value: constancia,
      display: weekCount > 0 ? `${greenWeeks}/${weekCount} sem +` : "—",
      Icon: CalendarCheck,
      valid: weekCount > 0,
    },
  ];

  const valid = axes.filter((a) => a.valid);
  const score = valid.length
    ? Math.round(valid.reduce((s, a) => s + a.value, 0) / valid.length)
    : 0;
  const rank =
    valid.length < 3 || closed.length < 3
      ? "—"
      : score >= 85
        ? "S"
        : score >= 70
          ? "A"
          : score >= 55
            ? "B"
            : score >= 40
              ? "C"
              : "D";

  return { axes, score, rank, validCount: valid.length };
}

function hexPoint(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return `${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`;
}

function hexPolygon(cx: number, cy: number, r: number, rotation = -90) {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) pts.push(hexPoint(cx, cy, r, rotation + i * 60));
  return pts.join(" ");
}

export function TraderRadar({
  trades,
  capital,
}: {
  trades: Trade[];
  capital: number;
}) {
  const { axes, score, rank, validCount } = useMemo(
    () => computeRadar(trades, capital),
    [trades, capital],
  );
  const [view, setView] = useState<"hex" | "list">("hex");
  const missing = axes.filter((a) => !a.valid);
  const strengths = axes.filter((a) => a.valid && a.value >= 70).length;

  const CX = 160;
  const CY = 160;
  const R = 108;

  const dataPts = axes
    .map((a, i) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      const r = (a.value / 100) * R;
      return `${(CX + r * Math.cos(angle)).toFixed(2)},${(CY + r * Math.sin(angle)).toFixed(2)}`;
    })
    .join(" ");

  const dots = axes.map((a, i) => {
    const angle = (-90 + i * 60) * (Math.PI / 180);
    const r = (a.value / 100) * R;
    return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle), v: a.value, valid: a.valid };
  });

  // Iconos alrededor (6 posiciones)
  const iconPos = axes.map((_, i) => {
    const angle = (-90 + i * 60) * (Math.PI / 180);
    const r = R + 42;
    return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle) };
  });

  return (
    <div className="wr-radar">
      <div className="wr-head">
        <div className="card-title wr-head-title">
          Perfil Trader <span className="wr-tag">{rank}</span>
          <span className="wr-scope" title="Calculado con todas las operaciones cerradas, no solo el mes">
            histórico
          </span>
        </div>
        <div className="wr-toggle" role="tablist" aria-label="Cambiar vista del perfil">
          <button
            type="button"
            role="tab"
            aria-selected={view === "hex"}
            title="Ver hexágono"
            className={`wr-toggle-btn${view === "hex" ? " active" : ""}`}
            onClick={() => setView("hex")}
          >
            <Hexagon size={15} />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "list"}
            title="Ver datos"
            className={`wr-toggle-btn${view === "list" ? " active" : ""}`}
            onClick={() => setView("list")}
          >
            <List size={15} />
          </button>
        </div>
      </div>

      {view === "hex" ? (
        <>
        <div className="wr-stage">
          <svg
            viewBox="0 0 320 320"
            className="wr-svg"
            role="img"
            aria-label="Radar de habilidades trader"
          >
            <defs>
              <radialGradient id="wrBg" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#1b2410" stopOpacity="0.95" />
                <stop offset="60%" stopColor="#12170c" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#0b0d10" stopOpacity="1" />
              </radialGradient>
              <linearGradient id="wrGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7da52a" />
                <stop offset="45%" stopColor="#d4ff5c" />
                <stop offset="100%" stopColor="#7da52a" />
              </linearGradient>
              <linearGradient id="wrFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d4ff5c" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#7da52a" stopOpacity="0.92" />
              </linearGradient>
              <linearGradient id="wrFillSoft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d4ff5c" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#7da52a" stopOpacity="0.3" />
              </linearGradient>
              <filter id="wrGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3.2" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* fondo */}
            <circle cx={CX} cy={CY} r={148} fill="url(#wrBg)" />
            {/* ticks exteriores tenues */}
            <circle
              cx={CX}
              cy={CY}
              r={142}
              fill="none"
              stroke="#b9f641"
              strokeOpacity="0.35"
              strokeWidth="1"
              strokeDasharray="2 7"
            />
            {/* anillo dorado */}
            <circle
              cx={CX}
              cy={CY}
              r={132}
              fill="none"
              stroke="url(#wrGold)"
              strokeWidth="2.4"
              strokeOpacity="0.95"
            />
            <circle cx={CX} cy={CY} r={127.5} fill="none" stroke="#2a3312" strokeWidth="1" strokeOpacity="0.9" />

            {/* ejes */}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <line
                key={i}
                x1={CX}
                y1={CY}
                x2={CX + R * Math.cos(((-90 + i * 60) * Math.PI) / 180)}
                y2={CY + R * Math.sin(((-90 + i * 60) * Math.PI) / 180)}
                stroke="#b9f641"
                strokeOpacity={axes[i].valid ? 0.32 : 0.12}
                strokeWidth="1"
                strokeDasharray={axes[i].valid ? undefined : "3 5"}
              />
            ))}

            {/* hexágonos internos */}
            {[0.28, 0.5, 0.72, 1].map((f) => (
              <polygon
                key={f}
                points={hexPolygon(CX, CY, R * f)}
                fill="none"
                stroke="#b9f641"
                strokeOpacity={f === 1 ? 0.9 : f === 0.72 ? 0.45 : 0.3}
                strokeWidth={f === 1 ? 1.6 : 1}
              />
            ))}

            {/* polígono de datos */}
            {validCount > 0 && (
              <>
                <polygon points={dataPts} fill="url(#wrFillSoft)" stroke="none" />
                <polygon
                  points={dataPts}
                  fill="url(#wrFill)"
                  fillOpacity="0.28"
                  stroke="#b9f641"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  filter="url(#wrGlow)"
                />
                {dots.map((d, i) => (
                  <circle
                    key={i}
                    cx={d.x}
                    cy={d.y}
                    r={d.valid ? 4.6 : 2.6}
                    fill="#1a220e"
                    stroke="#b9f641"
                    strokeWidth={d.valid ? 1.4 : 1}
                    strokeOpacity={d.valid ? 1 : 0.35}
                  />
                ))}
              </>
            )}
          </svg>

          {/* iconos flotantes estilo Wild Rift */}
          {axes.map((a, i) => (
            <div
              key={a.key}
              className={`wr-icon${a.valid ? "" : " empty"}`}
              style={{ left: `${(iconPos[i].x / 320) * 100}%`, top: `${(iconPos[i].y / 320) * 100}%` }}
              title={a.valid ? `${a.label}: ${a.display} · ${a.value} pts` : `${a.label}: sin datos`}
            >
              <a.Icon size={15} />
            </div>
          ))}
        </div>
        {missing.length > 0 && (
          <p className="wr-hint">
            {missing.length} sin datos: {missing.map((a) => a.label.toLowerCase()).join(", ")}.
            {missing.some((a) => a.key === "riesgo" || a.key === "disciplina") &&
              " Añade riesgo, entrada y temporalidad."}
          </p>
        )}
        </>
      ) : (
        <div className="wr-list">
          <div className="wr-list-summary">
            <span className={`wr-rank-letter sm${rank === "—" ? " muted" : ""}`}>{rank}</span>
            <div>
              <div className="wr-list-score">
                {validCount > 0 ? `${score} pts` : "Sin datos"}
              </div>
              <div className="wr-list-sub">
                {strengths}/{validCount || 0} ejes fuertes · {validCount}/6 con datos
              </div>
            </div>
          </div>
          <ul className="wr-legend grid">
            {axes.map((a) => {
              const level = !a.valid ? "none" : a.value >= 70 ? "good" : a.value >= 40 ? "mid" : "low";
              return (
                <li
                  key={a.key}
                  className={`wr-cell${a.valid ? "" : " empty"}`}
                  title={a.valid ? `${a.label}: ${a.display} · ${a.value} pts` : `${a.label}: sin datos`}
                >
                  <div className="wr-cell-top">
                    <span className={`wr-leg-icon${a.valid ? "" : " empty"}`}>
                      <a.Icon size={14} />
                    </span>
                    <span className="wr-leg-label">{a.label}</span>
                    <span className={`wr-leg-val${a.valid ? "" : " empty"}`}>
                      {a.valid ? a.value : "—"}
                    </span>
                  </div>
                  <div className="wr-cell-bottom">
                    <span className={`wr-leg-display${a.valid ? "" : " empty"}`}>
                      {a.valid ? a.display : "sin datos"}
                    </span>
                    <span className="wr-leg-track">
                      <span className={`wr-leg-fill ${level}`} style={{ width: `${a.valid ? a.value : 0}%` }} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
