import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

type Session = {
  id: string;
  name: string;
  openMin: number;
  closeMin: number;
  dot: string;
  gradient: string;
};

const SESSIONS: Session[] = [
  {
    id: "asia",
    name: "Asia",
    openMin: 20 * 60 + 30,
    closeMin: 2 * 60 + 45,
    dot: "#7b5cff",
    gradient: "linear-gradient(90deg, #6ea8ff, #7b5cff)",
  },
  {
    id: "londres",
    name: "Londres",
    openMin: 3 * 60 + 30,
    closeMin: 8 * 60 + 48,
    dot: "#b9f641",
    gradient: "linear-gradient(90deg, #b9f641, #34d399)",
  },
  {
    id: "ny",
    name: "Nueva York",
    openMin: 9 * 60 + 30,
    closeMin: 16 * 60 + 45,
    dot: "#ff5c5c",
    gradient: "linear-gradient(90deg, #f5b45a, #ff3d3d)",
  },
];

const DAY_MIN = 24 * 60;

function getBoliviaMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("es-BO", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/La_Paz",
  }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return h * 60 + m;
}

function formatBoliviaTime(date: Date): string {
  return new Intl.DateTimeFormat("es-BO", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/La_Paz",
  }).format(date);
}

function isOpen(session: Session, mins: number): boolean {
  if (session.openMin <= session.closeMin) {
    return mins >= session.openMin && mins < session.closeMin;
  }
  return mins >= session.openMin || mins < session.closeMin;
}

function sessionDuration(session: Session): number {
  return (session.closeMin - session.openMin + DAY_MIN) % DAY_MIN;
}

// Eje rotado: el día visible empieza en la apertura de Asia.
// Así Asia queda en un solo bloque contiguo y el orden
// de izquierda a derecha es Asia → Londres → Nueva York.
const TIMELINE_START = SESSIONS[0].openMin;

function posMin(mins: number): number {
  return (((mins - TIMELINE_START) % DAY_MIN) + DAY_MIN) % DAY_MIN;
}

function sessionFill(session: Session, nowMin: number): number {
  const dur = sessionDuration(session);
  if (dur <= 0) return 0;
  const nowOff = posMin(nowMin);
  const openOff = posMin(session.openMin);
  if (nowOff <= openOff) return 0;
  if (nowOff >= openOff + dur) return 1;
  return (nowOff - openOff) / dur;
}

function fmt(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function loadSoundPref(): boolean {
  try {
    return window.localStorage.getItem("sessions-sound") === "1";
  } catch {
    return false;
  }
}

let cachedNoise: AudioBuffer | null = null;

function getStrikeNoise(ctx: AudioContext): AudioBuffer {
  if (cachedNoise) return cachedNoise;
  const len = Math.floor(ctx.sampleRate * 0.1);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  cachedNoise = buf;
  return buf;
}

function playBellHit(
  ctx: AudioContext,
  t: number,
  dest: AudioNode,
  baseFreq = 1567.98,
  tailScale = 1,
  accent = 1,
) {
  // Simulación de campana metálica aguda real (tipo ring / video):
  // fundamental alta + muchos parciales altos inarmónicos + golpe de martillo
  // brillante. Sin cuerpo grave para que no suene a plástico.
  const partials: Array<{ ratio: number; gain: number; decay: number }> = [
    { ratio: 1, gain: 0.5, decay: 1.0 },
    { ratio: 2.01, gain: 0.3, decay: 0.7 },
    { ratio: 2.74, gain: 0.22, decay: 0.55 },
    { ratio: 3.76, gain: 0.16, decay: 0.4 },
    { ratio: 5.43, gain: 0.11, decay: 0.3 },
    { ratio: 7.1, gain: 0.07, decay: 0.22 },
    { ratio: 8.9, gain: 0.05, decay: 0.15 },
  ];
  const master = ctx.createGain();
  // El master sostiene el golpe y solo cierra el final. Si él también cae en
  // exponencial, la amplitud se drena dos veces (master + parciales) y la
  // campana larga muere mucho antes de sus ~5 s de resonancia.
  const ring = tailScale + 0.5;
  const fade = Math.min(0.45, Math.max(0.15, ring * 0.3));
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(0.42 * accent, t + 0.006);
  master.gain.setValueAtTime(0.42 * accent, t + Math.max(0.02, ring - fade));
  master.gain.exponentialRampToValueAtTime(0.0001, t + ring);
  master.connect(dest);
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = baseFreq * p.ratio;
    // Leve desafinación aleatoria como campana real.
    osc.detune.value = Math.random() * 16 - 8;
    const decay = p.decay * tailScale;
    g.gain.setValueAtTime(p.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + decay + 0.1);
  }
  // "Clang" del martillo: ráfaga de ruido filtrada muy corta.
  try {
    const src = ctx.createBufferSource();
    src.buffer = getStrikeNoise(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 4500;
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.35, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    src.start(t);
    src.stop(t + 0.1);
  } catch {
    /* sin ruido disponible */
  }
}

function makeHallImpulse(ctx: AudioContext, seconds = 2.8, decay = 2.8): AudioBuffer {
  // Reverberación de sala generada: ruido estéreo con caída exponencial,
  // para el eco largo de una campana real.
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function playSessionChime() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    // Compresor para que el repique no sature.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    // Eco de campana real: solo reverberación suave (sin delay, para que
    // el último golpe no se escuche doble).
    try {
      const verb = ctx.createConvolver();
      verb.buffer = makeHallImpulse(ctx);
      const wet = ctx.createGain();
      wet.gain.value = 0.45;
      comp.connect(verb);
      verb.connect(wet);
      wet.connect(ctx.destination);
    } catch {
      /* sin efectos disponibles, suena seco */
    }
    const t0 = ctx.currentTime + 0.02;
    // Repique de apertura: golpes 1 y 2 muy pegados (0.22 s), el golpe 3 entra
    // 0.22 s después del segundo y se le deja resonar ~5 s antes de desvanecer.
    playBellHit(ctx, t0, comp);
    playBellHit(ctx, t0 + 0.22, comp);
    playBellHit(ctx, t0 + 0.44, comp, 1567.98, 8, 1.15);
    window.setTimeout(() => void ctx.close(), 14000);
  } catch {
    /* sin audio disponible */
  }
}

export function MarketSessions() {
  const [now, setNow] = useState(() => new Date());
  const [soundOn, setSoundOn] = useState(loadSoundPref);
  const prevOpenKey = useRef<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const mins = getBoliviaMinutes(now);
  const nowPct = (posMin(mins) / DAY_MIN) * 100;
  const openKey = SESSIONS.filter((s) => isOpen(s, mins))
    .map((s) => s.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (prevOpenKey.current !== null && prevOpenKey.current !== openKey) {
      const before = new Set(prevOpenKey.current.split(",").filter(Boolean));
      const after = new Set(openKey.split(",").filter(Boolean));
      const opened = [...after].some((id) => !before.has(id));
      if (opened && loadSoundPref()) playSessionChime();
    }
    prevOpenKey.current = openKey;
  }, [openKey]);

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("sessions-sound", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      if (next) playSessionChime();
      return next;
    });
  }

  // Un solo segmento por sesión, ya en orden Asia → Londres → Nueva York.
  const ranges = SESSIONS.map((s) => {
    const dur = sessionDuration(s);
    const leftMin = posMin(s.openMin);
    return {
      key: s.id,
      leftPct: (leftMin / DAY_MIN) * 100,
      widthPct: (dur / DAY_MIN) * 100,
      gradient: s.gradient,
      live: isOpen(s, mins),
      fill: sessionFill(s, mins),
    };
  });

  const ticks = [0, 1, 2, 3, 4].map(
    (i) => (TIMELINE_START + i * 6 * 60) % DAY_MIN,
  );

  const liveSession = SESSIONS.find((s) => isOpen(s, mins));

  return (
    <div className="card sessions-card">
      <div className="sessions-head">
        <div className="card-title sessions-title">
          <span
            className="sessions-live"
            aria-hidden="true"
            style={liveSession ? { background: liveSession.dot } : undefined}
          />
          {liveSession ? (
            <>
              {liveSession.name}{" "}
              <span className="sessions-title-dim">· EN VIVO</span>{" "}
              <span
                className="sessions-help"
                title={`${liveSession.name}: ${fmt(liveSession.openMin)}–${fmt(liveSession.closeMin)} UTC-4`}
                aria-label={`${liveSession.name}: ${fmt(liveSession.openMin)}–${fmt(liveSession.closeMin)} UTC-4`}
                role="img"
              >
                ?
              </span>
            </>
          ) : (
            "Sesiones de mercado"
          )}
        </div>
        <div className="sessions-clock" title="Hora local (UTC-4)">
          UTC-4 · {formatBoliviaTime(now)}
        </div>
      </div>

      <div className="sessions-bar-row">
        <div className="sessions-track-wrap">
        <div className="sessions-track" role="img" aria-label="Línea de tiempo de sesiones Asia, Londres y Nueva York (UTC-4), en orden Asia, Londres, Nueva York">
          {/* cada tramo se rellena solo hasta la hora actual */}
          {ranges.map((r) => (
            <div
              key={r.key}
              className="sessions-seg"
              style={{
                left: `${r.leftPct}%`,
                width: `${r.widthPct}%`,
              }}
            >
              <div
                className={`sessions-fill${r.live ? " sessions-fill-live" : ""}`}
                style={{ width: `${r.fill * 100}%`, background: r.gradient }}
              />
            </div>
          ))}

          {/* puntos de apertura / cierre */}
          {SESSIONS.flatMap((s) => [
            <span
              key={`${s.id}-open`}
              className="sessions-dot"
              style={{ left: `${(posMin(s.openMin) / DAY_MIN) * 100}%`, background: s.dot }}
              title={`${s.name} abre ${fmt(s.openMin)}`}
            />,
            <span
              key={`${s.id}-close`}
              className="sessions-dot sessions-dot-close"
              style={{ left: `${(posMin(s.closeMin) / DAY_MIN) * 100}%` }}
              title={`${s.name} cierra ${fmt(s.closeMin)}`}
            />,
          ])}

          {/* marcador ahora */}
          <span className="sessions-now" style={{ left: `${nowPct}%` }} title={`Ahora: ${fmt(mins)}`} />
        </div>
        </div>
        <button
        type="button"
        className={`sessions-sound-btn${soundOn ? " on" : ""}`}
        onClick={toggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Silenciar aviso de apertura" : "Activar aviso sonoro de apertura"}
        title={soundOn ? "Aviso sonoro activado" : "Avisar con sonido al abrir sesión"}
      >
        {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
      </div>

      <div className="sessions-ticks" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={`${t}-${i}`}>{fmt(t)}</span>
        ))}
      </div>
    </div>
  );
}
