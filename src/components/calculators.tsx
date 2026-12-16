"use client";

import { useState, type ReactNode } from "react";
import { holidayName, isWorkday } from "@/lib/absences-meta";
import type { ToolKey } from "@/lib/hr-tools";
import { DEADLINE_PRESETS, MONTHLY_HOURS, WAGE_RATES, deadline, formatFt, formatLong, isDay, leaveEntitlement, noticePeriod, wageCost, type DeadlineUnit, type NoticeParty } from "@/lib/hr-calc";

const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const inputClass = "pg-field pg-input h-10 w-full rounded-xl px-3 text-sm text-white placeholder:text-white/25";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-xs font-semibold tracking-wide text-white/60">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.68rem] leading-snug text-white/40">{hint}</span>}
    </label>
  );
}

function Result({ label, value, sub, tone = "rose" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "rose" | "pink" | "blue" | "ok" }) {
  const rgb = { rose: "232 167 150", pink: "247 168 200", blue: "143 162 255", ok: "110 231 183" }[tone];
  return (
    <div className="pg-kpi pg-pop min-w-0 p-3.5" style={{ "--tone": rgb } as React.CSSProperties}>
      <p className="truncate text-[0.62rem] font-semibold tracking-[0.14em] text-white/50 uppercase">{label}</p>
      <p className="pg-kpi-value mt-1 font-display text-2xl leading-tight font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-[0.7rem] leading-snug text-white/55">{sub}</p>}
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-[0.68rem] leading-snug text-white/40">{children}</p>;

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (value: T) => void; options: { key: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-xl border border-white/10 bg-white/4 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={value === option.key}
          onClick={() => onChange(option.key)}
          className={`h-8 rounded-lg px-2 text-xs font-semibold transition ${value === option.key ? "bg-rose text-ink-950 shadow-[0_6px_18px_-6px_rgba(232,167,150,0.8)]" : "text-white/60 hover:text-white"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const toNumber = (raw: string) => {
  const value = Number(raw.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : NaN;
};

/* ---------- Szabadság ---------- */

export function LeaveCalculator() {
  const year = Number(todayKey().slice(0, 4));
  const [target, setTarget] = useState(String(year));
  const [birthYear, setBirthYear] = useState("");
  const [children, setChildren] = useState("0");
  const [disabled, setDisabled] = useState("0");
  const [extra, setExtra] = useState("0");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const y = Number(target) || year;
  const result = leaveEntitlement({
    year: y,
    birthYear: Number(birthYear) || undefined,
    children: Number(children) || 0,
    disabledChildren: Number(disabled) || 0,
    extra: Number(extra) || 0,
    startDate: start || undefined,
    endDate: end || undefined,
  });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Melyik évre?">
          <input className={inputClass} inputMode="numeric" value={target} onChange={(event) => setTarget(event.target.value.replace(/\D/g, "").slice(0, 4))} />
        </Field>
        <Field label="Születési év" hint={result.ageYears !== undefined && result.ageYears > 0 ? `${y}-ben ${result.ageYears}. életévét tölti be` : "az életkor szerinti pótszabadsághoz"}>
          <input className={inputClass} inputMode="numeric" placeholder="pl. 1988" value={birthYear} onChange={(event) => setBirthYear(event.target.value.replace(/\D/g, "").slice(0, 4))} />
        </Field>
        <Field label="16 év alatti gyermek">
          <input className={inputClass} type="number" min={0} max={12} value={children} onChange={(event) => setChildren(event.target.value)} />
        </Field>
        <Field label="Ebből fogyatékos">
          <input className={inputClass} type="number" min={0} max={12} value={disabled} onChange={(event) => setDisabled(event.target.value)} />
        </Field>
        <Field label="Belépés (ha év közben)">
          <input className={inputClass} type="date" value={start} onChange={(event) => setStart(event.target.value)} />
        </Field>
        <Field label="Kilépés (ha év közben)">
          <input className={inputClass} type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
        </Field>
        <Field label="Egyéb pótszabadság (nap)" hint="pl. 18 év alatti munkavállaló: 5 nap">
          <input className={inputClass} type="number" min={0} max={30} value={extra} onChange={(event) => setExtra(event.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Result label={result.prorated ? "Időarányosan jár" : "Éves szabadság"} value={`${result.days} nap`} sub={result.prorated ? `teljes évre ${result.full} nap · ${result.employedDays}/${result.yearDays} naptári nap` : "munkanapban"} />
        <Result
          label="Összetétel"
          tone="pink"
          value={`${result.base} + ${result.age + result.child + result.extra}`}
          sub={`alap ${result.base} · életkor ${result.age} · gyermek ${result.child}${result.extra ? ` · egyéb ${result.extra}` : ""}`}
        />
      </div>
      <Note>
        Mt. 116–121. §: 20 nap alapszabadság, életkor szerinti pótszabadság 25 éves kortól (45 évtől 10 nap), gyermek után 2 / 4 / 7 nap. Évközi kezdésnél
        arányosan jár, a fél napot elérő töredék egész nap. Ebből évente 7 nappal a munkavállaló rendelkezik.
      </Note>
    </div>
  );
}

/* ---------- Felmondási idő és végkielégítés ---------- */

export function NoticeCalculator() {
  const [party, setParty] = useState<NoticeParty>("munkaltato");
  const [start, setStart] = useState("");
  const [notice, setNotice] = useState(todayKey());
  const [nearPension, setNearPension] = useState(false);
  const [excluded, setExcluded] = useState(false);
  const result = noticePeriod({ startDate: start, noticeDate: notice, party, nearPension, severanceExcluded: excluded });

  return (
    <div className="space-y-3">
      <Segmented
        label="Ki mond fel?"
        value={party}
        onChange={setParty}
        options={[
          { key: "munkaltato", label: "Munkáltató mond fel" },
          { key: "munkavallalo", label: "Munkavállaló mond fel" },
        ]}
      />
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Munkaviszony kezdete">
          <input className={inputClass} type="date" value={start} max={notice || undefined} onChange={(event) => setStart(event.target.value)} />
        </Field>
        <Field label="Felmondás közlése">
          <input className={inputClass} type="date" value={notice} onChange={(event) => setNotice(event.target.value)} />
        </Field>
      </div>
      {party === "munkaltato" && (
        <div className="space-y-1.5 text-xs text-white/70">
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" checked={nearPension} onChange={(event) => setNearPension(event.target.checked)} className="mt-0.5 size-3.5 accent-rose" />
            Az öregségi nyugdíjkorhatár előtti 5 éven belül van
          </label>
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" checked={excluded} onChange={(event) => setExcluded(event.target.checked)} className="mt-0.5 size-3.5 accent-rose" />
            Nyugdíjas, vagy az ok a magatartása / nem egészségi okú képessége
          </label>
        </div>
      )}

      {result ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Result label="Felmondási idő" value={`${result.days} nap`} sub={result.extension ? `30 + ${result.extension} nap (${result.years} év után)` : `${result.years} betöltött év`} />
            <Result label="Utolsó nap" tone="pink" value={formatLong(result.lastDay).replace(/,.*$/, "")} sub={formatLong(result.lastDay).split(", ")[1] ?? ""} />
            {party === "munkaltato" && (
              <>
                <Result label="Felmentés a munka alól" tone="blue" value={`${result.release} nap`} sub={result.releaseFrom ? `legkésőbb ettől: ${formatLong(result.releaseFrom).replace(/,.*$/, "")}` : undefined} />
                <Result
                  label="Végkielégítés"
                  tone="ok"
                  value={result.severanceMonths ? `${result.severanceMonths} havi` : "nem jár"}
                  sub={result.severanceMonths ? `távolléti díj${result.severanceBonus ? ` (${result.severanceBase} + ${result.severanceBonus})` : ""}` : excluded ? "kizáró ok miatt" : "3 évnél rövidebb munkaviszony"}
                />
              </>
            )}
          </div>
          {result.nextStep && (
            <Note>
              A felmondási idő {result.nextStep.years} év munkaviszony után 30 + {result.nextStep.extension} napra nő.
            </Note>
          )}
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-white/12 px-3 py-4 text-center text-xs text-white/45">Add meg a munkaviszony kezdetét és a közlés napját.</p>
      )}
      <Note>
        Mt. 68–70., 77. §: a felmondási idő a közlést követő napon kezdődik. Kollektív szerződés vagy a felek megállapodása hosszabb (legfeljebb 6 havi)
        felmondási időt is előírhat; betegség, várandósság, szülői szabadság alatt védelem érvényesül.
      </Note>
    </div>
  );
}

/* ---------- Határidő ---------- */

export function DeadlineCalculator() {
  const [start, setStart] = useState(todayKey());
  const [amount, setAmount] = useState("5");
  const [unit, setUnit] = useState<DeadlineUnit>("munkanap");
  const value = toNumber(amount);
  const result = isDay(start) && !Number.isNaN(value) ? deadline(start, value, unit) : null;
  const holiday = result ? holidayName(result) : undefined;
  const workday = result ? isWorkday(result) : true;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {DEADLINE_PRESETS.map((preset) => {
          const active = String(preset.amount) === amount && preset.unit === unit;
          return (
            <button
              key={preset.label}
              type="button"
              title={preset.hint}
              onClick={() => {
                setAmount(String(preset.amount));
                setUnit(preset.unit);
              }}
              className={`rounded-full border px-2.5 py-1 text-[0.7rem] font-semibold transition ${active ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/60 hover:border-rose/40 hover:text-white"}`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[1.4fr_0.8fr] gap-2.5">
        <Field label="Kezdő nap (esemény napja)">
          <input className={inputClass} type="date" value={start} onChange={(event) => setStart(event.target.value)} />
        </Field>
        <Field label="Mennyi?">
          <input className={inputClass} inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, "").slice(0, 4))} />
        </Field>
      </div>
      <Segmented
        label="Egység"
        value={unit}
        onChange={setUnit}
        options={[
          { key: "nap", label: "naptári nap" },
          { key: "munkanap", label: "munkanap" },
          { key: "honap", label: "hónap" },
        ]}
      />
      {result ? (
        <Result
          label="A határidő napja"
          value={<span className="text-xl">{formatLong(result)}</span>}
          sub={
            holiday
              ? `Munkaszüneti nap (${holiday}) – a teendőt érdemes az előző munkanapig elvégezni.`
              : !workday
                ? "Hétvégére esik – a teendőt érdemes az előző munkanapig elvégezni."
                : unit === "honap"
                  ? "Megszüntetésnél (pl. próbaidő) a nyilatkozatot legkésőbb ezen a napon közöld; biztonságból egy nappal korábban."
                  : "A kezdő nap nem számít bele a határidőbe."
          }
        />
      ) : (
        <p className="rounded-xl border border-dashed border-white/12 px-3 py-4 text-center text-xs text-white/45">Adj meg kezdő napot és időtartamot.</p>
      )}
      <Note>Mt. 25. §; a munkanapok számítása a munkaszüneti napokat és az áthelyezett munkanapokat is figyelembe veszi.</Note>
    </div>
  );
}

/* ---------- Bérköltség ---------- */

export function WageCalculator() {
  const [mode, setMode] = useState<"havi" | "ora">("havi");
  const [raw, setRaw] = useState("");
  const value = toNumber(raw);
  const gross = Number.isNaN(value) ? 0 : mode === "ora" ? value * MONTHLY_HOURS : value;
  const result = wageCost(gross);
  const percent = (rate: number) => `${(rate * 100).toLocaleString("hu-HU")}%`;

  return (
    <div className="space-y-3">
      <Segmented
        label="Bérforma"
        value={mode}
        onChange={setMode}
        options={[
          { key: "havi", label: "Havi bruttó" },
          { key: "ora", label: "Bruttó órabér" },
        ]}
      />
      <Field label={mode === "havi" ? "Bruttó havibér (Ft)" : "Bruttó órabér (Ft)"} hint={mode === "ora" ? `Havi átlag ${MONTHLY_HOURS} órával számolva (napi 8 óra)` : undefined}>
        <input className={inputClass} inputMode="numeric" placeholder={mode === "havi" ? "pl. 450 000" : "pl. 2 600"} value={raw} onChange={(event) => setRaw(event.target.value.replace(/[^\d\s.,]/g, "").slice(0, 12))} />
      </Field>
      {result ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Result label="Nettó (kedvezmény nélkül)" value={formatFt(result.net)} sub={`bruttó ${formatFt(result.gross)}`} />
            <Result label="Teljes munkáltatói költség" tone="pink" value={formatFt(result.total)} sub={`évente ${formatFt(result.yearly)}`} />
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl border border-white/8 bg-white/3 px-3.5 py-3 text-xs">
            <dt className="text-white/55">Személyi jövedelemadó ({percent(WAGE_RATES.szja)})</dt>
            <dd className="text-right tabular-nums">− {formatFt(result.szja)}</dd>
            <dt className="text-white/55">Társadalombiztosítási járulék ({percent(WAGE_RATES.tb)})</dt>
            <dd className="text-right tabular-nums">− {formatFt(result.tb)}</dd>
            <dt className="text-white/55">Szociális hozzájárulási adó ({percent(WAGE_RATES.szocho)})</dt>
            <dd className="text-right tabular-nums">+ {formatFt(result.szocho)}</dd>
          </dl>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-white/12 px-3 py-4 text-center text-xs text-white/45">Írd be a bruttó bért.</p>
      )}
      <Note>
        Becslés az általános kulcsokkal, kedvezmények (családi, 25 év alattiak, anyák, első házasok stb.) és pótlékok nélkül. A pontos bért a bérszámfejtés
        számolja; a minimálbért és a garantált bérminimumot az adott évi rendeletből ellenőrizd.
      </Note>
    </div>
  );
}

export function Calculator({ tool }: { tool: ToolKey }) {
  if (tool === "szabadsag") return <LeaveCalculator />;
  if (tool === "felmondas") return <NoticeCalculator />;
  if (tool === "hatarido") return <DeadlineCalculator />;
  return <WageCalculator />;
}
