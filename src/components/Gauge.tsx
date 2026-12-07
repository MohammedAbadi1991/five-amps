import { formatAmps, level, TIGHT_SHARE } from '../lib/budget'
import { useT } from '../lib/i18n'

const START = -112 // degrees from straight up, at zero
const END = 112 // at the end of the scale
const CX = 160
const CY = 150
const R = 118

function point(angleDeg: number, radius: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return [CX + radius * Math.cos(rad), CY + radius * Math.sin(rad)]
}

function arc(from: number, to: number, radius: number): string {
  const [x1, y1] = point(from, radius)
  const [x2, y2] = point(to, radius)
  const large = to - from > 180 ? 1 : 0
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

/** Step between labelled ticks so that the dial has about five to eight of them. */
function tickStep(maxAmps: number): number {
  for (const step of [0.5, 1, 2, 5, 10, 20, 50, 100]) {
    if (maxAmps / step <= 8) return step
  }
  return 200
}

interface Props {
  loadW: number
  limitW: number | null
  volts: number
}

/** The ammeter: load against the limit, with the part past the limit in red. */
export function Gauge({ loadW, limitW, volts }: Props) {
  const t = useT()
  const loadA = loadW / volts
  const limitA = limitW === null ? null : limitW / volts
  // The dial runs a third past the limit so that "over" has somewhere to point.
  const maxA = limitA === null ? Math.max(loadA * 1.3, 10) : limitA * 1.3
  const angleOf = (amps: number) => START + (Math.min(Math.max(amps, 0), maxA) / maxA) * (END - START)
  const lvl = level(loadW, limitW)
  const step = tickStep(maxA)
  const ticks: number[] = []
  for (let a = 0; a <= maxA + 1e-9; a += step) ticks.push(Number(a.toFixed(2)))

  const freeA = limitA === null ? null : limitA - loadA
  const label =
    limitA === null
      ? t('gauge.noSource')
      : t('gauge.aria', { load: formatAmps(loadA), limit: formatAmps(limitA) })

  return (
    <div className={`gauge gauge--${lvl}`}>
      <svg viewBox="0 0 320 200" role="img" aria-label={label}>
        <path className="gauge__track" d={arc(START, END, R)} />
        {limitA !== null && (
          <>
            <path className="gauge__zone gauge__zone--ok" d={arc(START, angleOf(limitA * TIGHT_SHARE), R)} />
            <path className="gauge__zone gauge__zone--tight" d={arc(angleOf(limitA * TIGHT_SHARE), angleOf(limitA), R)} />
            <path className="gauge__zone gauge__zone--over" d={arc(angleOf(limitA), END, R)} />
          </>
        )}
        {ticks.map((a) => {
          const [x1, y1] = point(angleOf(a), R - 14)
          const [x2, y2] = point(angleOf(a), R - 24)
          const [tx, ty] = point(angleOf(a), R - 38)
          return (
            <g key={a}>
              <line className="gauge__tick" x1={x1} y1={y1} x2={x2} y2={y2} />
              <text className="gauge__tick-label" x={tx} y={ty} textAnchor="middle" dominantBaseline="middle">
                {a}
              </text>
            </g>
          )
        })}
        {limitA !== null &&
          (() => {
            const [x1, y1] = point(angleOf(limitA), R + 10)
            const [x2, y2] = point(angleOf(limitA), R - 26)
            const [tx, ty] = point(angleOf(limitA), R + 22)
            return (
              <g>
                <line className="gauge__limit" x1={x1} y1={y1} x2={x2} y2={y2} />
                <text className="gauge__limit-label" x={tx} y={ty} textAnchor="middle" dominantBaseline="middle">
                  {t('gauge.limit')}
                </text>
              </g>
            )
          })()}
        <g className="gauge__needle" style={{ transform: `rotate(${angleOf(loadA)}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
          <line x1={CX} y1={CY + 14} x2={CX} y2={CY - R + 54} />
          <circle className="gauge__marker" cx={CX} cy={CY - R} r="8" />
        </g>
        <circle className="gauge__hub" cx={CX} cy={CY} r="9" />
      </svg>
      <div className="gauge__readout" aria-hidden="true">
        <div className="gauge__value">
          <span className="gauge__now">
            <span className="gauge__number">{formatAmps(loadA)}</span>
            <span className="gauge__unit">A</span>
          </span>
          {limitA !== null && <span className="gauge__of">{t('gauge.of', { limit: formatAmps(limitA) })}</span>}
        </div>
        {freeA !== null && (
          <div className="gauge__free">
            {freeA >= 0 ? t('gauge.free', { amps: formatAmps(freeA) }) : t('gauge.over', { amps: formatAmps(-freeA) })}
          </div>
        )}
      </div>
    </div>
  )
}
