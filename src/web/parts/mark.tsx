import { cn } from 'cn'
import { useSession } from '../api.ts'

/** The logo someone chose, or our own: a small chest with one drawer pulled out. */
export function Mark({ className }: { className?: string }) {
  const { data } = useSession()
  const logo = data && data.state !== 'setup' && data.look.logo
  // Often wider than it is high, with a name in it.
  if (logo) return <img src={logo} alt="" className={cn('object-contain', className, 'w-auto max-w-32')} />
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fillRule="evenodd">
      <g className="fill-primary">
        <path d="M11 3h42a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-42a4 4 0 0 1 -4 -4v-8a4 4 0 0 1 4 -4zM25.5 8.5a2.5 2.5 0 0 0 0 5h13a2.5 2.5 0 0 0 0 -5z" />
        <path d="M11 45h42a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-42a4 4 0 0 1 -4 -4v-8a4 4 0 0 1 4 -4zM25.5 50.5a2.5 2.5 0 0 0 0 5h13a2.5 2.5 0 0 0 0 -5z" />
      </g>
      <path
        fill="#e9a23b"
        transform="rotate(-4 32 32)"
        d="M6.5 22.5h51a5 5 0 0 1 5 5v9a5 5 0 0 1 -5 5h-51a5 5 0 0 1 -5 -5v-9a5 5 0 0 1 5 -5zM25 29a3 3 0 0 0 0 6h14a3 3 0 0 0 0 -6z"
      />
    </svg>
  )
}
