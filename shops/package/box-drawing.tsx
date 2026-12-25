/** A box drawn to the proportions of its length, width and height, with each side marked. */
export function BoxDrawing({ size = [11, 7, 5], className }: { size?: [number, number, number]; className?: string }) {
  // Very flat or long items keep a visible edge.
  const longest = Math.max(...size)
  const [l, w, h] = size.map((side) => Math.max(side / longest, 0.08))
  const depth = [w * 0.5, w * 0.36]
  const scale = Math.min(170 / (l + depth[0]), 96 / (h + depth[1]))
  const [L, H, dx, dy] = [l * scale, h * scale, depth[0] * scale, depth[1] * scale]
  const x = (260 - L - dx) / 2
  const y = (150 - H - dy) / 2 + dy
  const text = { className: "fill-current text-[13px] font-bold", textAnchor: "middle" as const }
  return (
    <svg viewBox="0 0 260 150" role="img" aria-label="Box with its length, width and height marked" className={className}>
      <g strokeWidth="1.5" strokeLinejoin="round" className="stroke-brand-800">
        <path d={`M${x} ${y}h${L}v${H}h${-L}z`} className="fill-brand-200" />
        <path d={`M${x} ${y}l${dx} ${-dy}h${L}l${-dx} ${dy}z`} className="fill-brand-50" />
        <path d={`M${x + L} ${y}l${dx} ${-dy}v${H}l${-dx} ${dy}z`} className="fill-brand-300" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d={`M${x} ${y + H + 6}v6m0-3h${L}m0-3v6`} />
        <path d={`M${x - 12} ${y}h6m-3 0v${H}m-3 0h6`} />
        <path d={`M${x + L + 6} ${y + H + 3}l${dx} ${-dy}`} />
      </g>
      <text x={x + L / 2} y={y + H + 24} {...text}>L</text>
      <text x={x - 20} y={y + H / 2 + 4} {...text}>H</text>
      <text x={x + L + dx / 2 + 21} y={y + H - dy / 2 + 12} {...text}>W</text>
    </svg>
  )
}
