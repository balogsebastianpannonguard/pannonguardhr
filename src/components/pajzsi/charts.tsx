import { useId, type ReactNode } from "react";

/** Gyűrűs mérő: középen a szám, a gyűrű a százalékot rajzolja ki. */
export function Ring({ value, size = 92, stroke = 9, tone = "#e8a796", children }: { value: number; size?: number; stroke?: number; tone?: string; children?: ReactNode }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(0.2,0.8,0.2,1)", filter: `drop-shadow(0 0 6px ${tone}88)` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Vízszintes sáv (0–100). */
export function Bar({ value, tone = "linear-gradient(90deg, #e9679b, #f8d4c6)" }: { value: number; tone?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
      <div className="pg-grow h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: tone }} />
    </div>
  );
}

export function Tile({ label, value, tone = "text-white", hint }: { label: string; value: ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/8 bg-white/4 px-2 py-2.5 text-center">
      <p className={`font-display text-xl leading-none font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 truncate text-[0.62rem] font-semibold tracking-wide text-white/50 uppercase">{label}</p>
      {hint && <p className="truncate text-[0.6rem] text-white/35">{hint}</p>}
    </div>
  );
}

/** Kis területdiagram (pl. havi létszám); a pontok fölött az érték, alattuk a címke. */
export function AreaChart({ data, height = 84, label = "Diagram", tone = "#e8a796", every = 1 }: { data: { label: string; value: number }[]; height?: number; label?: string; tone?: string; every?: number }) {
  const id = `pza${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!data.length) return null;
  const width = 300;
  const pad = 10;
  const values = data.map((item) => item.value);
  const max = Math.max(1, ...values);
  const min = Math.min(...values);
  // A tengely a legkisebb érték feléről indul: a változás látszik, de egy fős eltérés nem tűnik zuhanásnak.
  const floor = min === max ? 0 : Math.floor(min / 2);
  const points = data.map((item, index) => ({
    x: pad + (index * (width - pad * 2)) / Math.max(1, data.length - 1),
    y: height - pad - ((item.value - floor) / Math.max(1e-9, max - floor)) * (height - pad * 2.4),
    ...item,
  }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const area = `${line} L${points[points.length - 1].x} ${height} L${points[0].x} ${height} Z`;
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${label}: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={tone} stopOpacity="0.45" />
            <stop offset="1" stopColor={tone} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((fraction) => (
          <line key={fraction} x1={pad} x2={width - pad} y1={height * fraction} y2={height * fraction} stroke="rgb(255 255 255 / 0.06)" strokeDasharray="3 4" />
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} pathLength={1} className="pg-draw" fill="none" stroke={tone} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => (
          <circle key={index} cx={point.x} cy={point.y} r="3" fill="#0b0f22" stroke={tone} strokeWidth="2">
            <title>{`${point.label}: ${point.value}`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between px-0.5 text-[0.6rem] text-white/45">
        {data.map((item, index) => (
          <span key={index} className={`text-center ${index % every === 0 || index === data.length - 1 ? "" : "invisible"}`}>
            <span className="block font-semibold text-white/75 tabular-nums">{item.value}</span>
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Páros oszlopok (pl. belépők és kilépők havonta). */
export function PairBars({ data, label, tones = ["#f8d4c6", "#e9679b"], names }: { data: { label: string; a: number; b: number }[]; label: string; tones?: [string, string]; names: [string, string] }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.a, item.b]));
  return (
    <div role="img" aria-label={`${label}: ${data.map((item) => `${item.label} ${names[0]} ${item.a}, ${names[1]} ${item.b}`).join("; ")}`}>
      <div className="flex h-16 items-end gap-1">
        {data.map((item, index) => (
          <div key={index} className="flex h-full flex-1 items-end justify-center gap-px" title={`${item.label}: ${names[0]} ${item.a}, ${names[1]} ${item.b}`}>
            {[item.a, item.b].map((value, side) =>
              value ? (
                <span key={side} className="pg-bar block w-1/2 max-w-2 rounded-t-sm" style={{ height: `${Math.max(8, (value / max) * 100)}%`, background: tones[side], animationDelay: `${index * 0.03}s` }} />
              ) : (
                <span key={side} className="block h-px w-1/2 max-w-2 bg-white/10" />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.6rem] text-white/40">
        <span>{data[0]?.label}</span>
        <span className="flex gap-3">
          {names.map((name, side) => (
            <span key={name} className="flex items-center gap-1">
              <span aria-hidden className="size-2 rounded-sm" style={{ background: tones[side] }} />
              {name}
            </span>
          ))}
        </span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}
