/** Four tidy boxes, one of them not quite. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <g className="fill-primary">
        <rect x="3" y="3" width="12" height="12" rx="2.5" />
        <rect x="3" y="17" width="12" height="12" rx="2.5" />
        <rect x="17" y="17" width="12" height="12" rx="2.5" />
      </g>
      <rect x="17.5" y="2.5" width="12" height="12" rx="2.5" fill="#e9a23b" transform="rotate(16 23.5 8.5)" />
    </svg>
  )
}
