import { useI18n } from '../hooks/useI18n'

const TOWERS = [
  [16, 58, 14], [34, 40, 12], [50, 64, 18], [72, 30, 14], [90, 52, 20], [114, 44, 12], [130, 60, 16], [150, 34, 14],
  [168, 56, 18], [190, 46, 12], [250, 50, 14], [268, 62, 18], [290, 42, 12],
]
const HIDDEN_ADS = [
  { x: 24, y: 60, width: 552 },
  { x: 376, y: 248, width: 200 },
]

/** Decoration only: a page whose ad spaces are now empty, in the colours of the current theme */
export default function BrowserDrawing() {
  const { t } = useI18n()

  return (
    <svg viewBox="0 0 600 314" aria-hidden className="mx-auto w-full max-w-xl lg:max-w-none short:mr-0 short:max-w-md">
      <rect x="1" y="1" width="598" height="312" rx="14" className="fill-surface stroke-control" strokeWidth="1.5" />
      <path d="M1.75 44V15A13.25 13.25 0 0 1 15 1.75h570A13.25 13.25 0 0 1 598.25 15v29Z" className="fill-tint" />
      <circle cx="26" cy="23" r="6" fill="#e0524d" />
      <circle cx="47" cy="23" r="6" fill="#e5a23c" />
      <circle cx="68" cy="23" r="6" fill="#4ca85a" />
      <rect x="150" y="12" width="370" height="22" rx="6" className="fill-page" />

      {HIDDEN_ADS.map(({ x, y, width }) => (
        <g key={y}>
          <rect x={x} y={y} width={width} height="48" rx="6" className="fill-none stroke-accent" strokeWidth="1.5" strokeDasharray="6 5" />
          <text x={x + width / 2} y={y + 31} textAnchor="middle" className="fill-accent text-xl font-medium">
            {t('hero.hidden')}
          </text>
        </g>
      ))}

      <g className="fill-line">
        <rect x="24" y="276" width="304" height="8" rx="2" />
        <rect x="24" y="290" width="180" height="8" rx="2" />
        {[124, 186].map((y) => (
          <path key={y} d={`M464 ${y + 22}h92v7h-92ZM464 ${y + 35}h64v7h-64Z`} />
        ))}
      </g>
      <path d="M24 258h240v10H24ZM464 130h112v9H464ZM464 192h112v9H464Z" className="fill-control" />

      {/* Bangkok by the river */}
      <svg x="24" y="124" width="304" height="122" className="text-accent">
        <rect width="304" height="122" rx="4" fill="currentColor" opacity=".13" />
        <path d={TOWERS.map(([x, height, width]) => `M${x} 92v-${height}h${width}v${height}Z`).join('')} fill="currentColor" opacity=".3" />
        <path d="M212 92V18h8v-6h14v18h4v14h-4v12h6v36Z" fill="currentColor" opacity=".75" />
        <path d="M0 92h304v26a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4Z" fill="currentColor" opacity=".22" />
        <path d="M30 103h62M118 110h84M226 102h52" stroke="currentColor" strokeWidth="2" opacity=".4" />
      </svg>

      {/* Temple and sky train */}
      <g className="fill-accent">
        <path d="M376 124h72v48h-72ZM376 186h72v48h-72Z" opacity=".13" />
        <path d="M412 129l3 13 13 12h-5l9 9h-40l9-9h-5l13-12Z" opacity=".75" />
        <path d="M396 163h32v9h-32Z" opacity=".4" />
        <path d="M376 218h72v5h-72ZM390 223h6v11h-6ZM428 223h6v11h-6Z" opacity=".4" />
        <path d="M376 202h56q10 0 14 13v3h-70Z" opacity=".75" />
      </g>
      <path d="M382 207h12v5h-12ZM400 207h12v5h-12ZM418 207h12v5h-12Z" className="fill-surface" />
    </svg>
  )
}
