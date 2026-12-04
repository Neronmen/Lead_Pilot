import { getTranslations } from 'next-intl/server';

const C = 200;
const SWEEP_SECONDS = 6;
/** A call sign and the sample morning's numbers: not words, so the same in every language. */
const CALL_SIGN = 'LP-TWR · 24/7';
const SAMPLE = { in: 34, hot: 9, junk: 6 };
const BEARINGS = [
  { text: '000', x: C, y: 14, anchor: 'middle' },
  { text: '090', x: 392, y: C + 3, anchor: 'end' },
  { text: '180', x: C, y: 396, anchor: 'middle' },
  { text: '270', x: 8, y: C + 3, anchor: 'start' },
] as const;

/** A point at `deg` degrees clockwise from twelve o'clock, `r` from the centre. */
function at(deg: number, r: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: C + r * Math.sin(rad), y: C - r * Math.cos(rad) };
}

/** When the beam (starting at twelve o'clock) passes an angle, so the blip lights up in time. */
const delay = (deg: number) => `${((deg / 360) * SWEEP_SECONDS).toFixed(2)}s`;

type Blip = {
  deg: number;
  r: number;
  color: string;
  label?: string;
  ping?: boolean;
  crossed?: boolean;
};

/**
 * The landing page's radar: an illustration of leads arriving, rated by colour. Pure SVG and CSS
 * (no script), one accessible name for the whole picture; reduced motion leaves it still.
 */
export async function RadarScope() {
  const t = await getTranslations('landing.radar');
  const blips: Blip[] = [
    { deg: 328, r: 118, color: 'var(--primary)', label: t('hot'), ping: true },
    { deg: 18, r: 62, color: 'var(--primary)', ping: true },
    { deg: 160, r: 118, color: 'var(--warm)', label: t('warm') },
    { deg: 244, r: 92, color: 'var(--cold)', label: t('cold') },
    { deg: 302, r: 150, color: 'var(--junk)', label: t('spam'), crossed: true },
    { deg: 205, r: 165, color: 'var(--cold)' },
  ];
  const wedgeStart = at(-38, 180);
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);

  return (
    <figure className="relative flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)]">
      <div className="flex items-center justify-between">
        <span className="label-caps flex items-center gap-2 text-muted-foreground">
          <span className="live-dot size-2 rounded-full bg-signal" aria-hidden />
          {t('sweep')}
        </span>
        <span className="label-caps text-muted-foreground">{CALL_SIGN}</span>
      </div>
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label={t('label')}
        className="aspect-square w-full rounded-full bg-[radial-gradient(circle,var(--scope),transparent_70%)]"
      >
        <defs>
          <linearGradient
            id="radar-beam"
            gradientUnits="userSpaceOnUse"
            x1={wedgeStart.x}
            y1={wedgeStart.y}
            x2={C}
            y2={20}
          >
            <stop offset="0" stopColor="var(--signal)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--signal)" stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* The scope: three range rings, a crosshair, bearing ticks and the four bearings. */}
        <g fill="none" stroke="var(--border-strong)" strokeWidth="1">
          {[60, 120, 180].map((r) => (
            <circle key={r} cx={C} cy={C} r={r} />
          ))}
          <path d={`M${C} 20V380M20 ${C}H380`} strokeDasharray="2 6" />
        </g>
        <g stroke="var(--subtle)" strokeWidth="1">
          {ticks.map((deg) => {
            const a = at(deg, 180);
            const b = at(deg, deg % 30 === 0 ? 170 : 175);
            return <line key={deg} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
          })}
        </g>
        <g
          fill="var(--muted-foreground)"
          fontFamily="var(--font-data), monospace"
          fontSize="10"
          textAnchor="middle"
        >
          {BEARINGS.map((b) => (
            <text key={b.text} x={b.x} y={b.y} textAnchor={b.anchor}>
              {b.text}
            </text>
          ))}
        </g>

        {/* The beam: a fading wedge behind a bright line, turning clockwise. */}
        <g className="radar-sweep">
          <path
            d={`M${C} ${C}L${wedgeStart.x.toFixed(1)} ${wedgeStart.y.toFixed(1)}A180 180 0 0 1 ${C} 20Z`}
            fill="url(#radar-beam)"
          />
          <line x1={C} y1={C} x2={C} y2="20" stroke="var(--signal)" strokeWidth="1.5" />
        </g>

        {/* The leads. Each one flashes as the beam passes over it. */}
        {blips.map((blip) => {
          const p = at(blip.deg, blip.r);
          const right = p.x < 300;
          return (
            <g key={`${blip.deg}-${blip.r}`}>
              {blip.ping ? (
                <circle
                  className="radar-ping"
                  cx={p.x}
                  cy={p.y}
                  r="6"
                  fill="none"
                  stroke={blip.color}
                  strokeWidth="1.5"
                  style={{ animationDelay: delay(blip.deg) }}
                />
              ) : null}
              <g className="radar-blip" style={{ animationDelay: delay(blip.deg) }}>
                <circle cx={p.x} cy={p.y} r={blip.label ? 5 : 3.5} fill={blip.color} />
                {blip.crossed ? (
                  <path
                    d={`M${p.x - 8} ${p.y - 8}L${p.x + 8} ${p.y + 8}M${p.x + 8} ${p.y - 8}L${p.x - 8} ${p.y + 8}`}
                    stroke={blip.color}
                    strokeWidth="1.5"
                  />
                ) : null}
                {blip.label ? (
                  <text
                    x={right ? p.x + 12 : p.x - 12}
                    y={p.y + 4}
                    textAnchor={right ? 'start' : 'end'}
                    fill="var(--foreground)"
                    fontFamily="var(--font-data), monospace"
                    fontSize="11"
                    letterSpacing="1"
                  >
                    {blip.label}
                  </text>
                ) : null}
              </g>
            </g>
          );
        })}
        <circle cx={C} cy={C} r="3" fill="var(--signal)" />
      </svg>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-[13px] text-muted-foreground">{t('caption')}</span>
        <span className="label-caps flex gap-3 tabular-nums">
          <span className="text-muted-foreground">
            {t('in')} <span className="text-foreground">{SAMPLE.in}</span>
          </span>
          <span className="text-muted-foreground">
            {t('hot2')} <span className="text-accent-text">{SAMPLE.hot}</span>
          </span>
          <span className="text-muted-foreground">
            {t('junk')} <span className="text-foreground">{SAMPLE.junk}</span>
          </span>
        </span>
      </figcaption>
    </figure>
  );
}
