import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import type * as React from 'react'

/** The browser's own list, which works everywhere, also on phones. */
export function Select({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <span className={cn('relative inline-flex w-full', className)}>
      <select
        data-slot="select"
        className="h-8 w-full min-w-0 appearance-none truncate rounded-lg border border-input bg-transparent ps-2.5 pe-8 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm dark:bg-input/30 [&>*]:bg-popover [&>*]:text-popover-foreground"
        {...props}
      />
      <ChevronDownIcon className="pointer-events-none absolute end-2 top-2 size-4 text-muted-foreground" />
    </span>
  )
}
