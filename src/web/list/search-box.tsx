import { SearchIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Input } from '../parts/input.tsx'
import { useLater } from './later.ts'

/** Searches while someone types, once they pause for a moment. */
export function SearchBox({
  text,
  onChange,
  label,
  large = false,
}: {
  text: string
  onChange: (text: string) => void
  label: string
  /** For the screen that is only about searching. */
  large?: boolean
}) {
  const [typed, setTyped] = useState(text)
  const sent = useRef(text)
  const { later, now, forget } = useLater((typed: string) => {
    const text = typed.trim()
    if (text === sent.current) return
    sent.current = text
    onChange(text)
  })
  // Going back, or to another view, brings another text than the one typed here.
  useEffect(() => {
    if (text === sent.current) return
    sent.current = text
    forget()
    setTyped(text)
  }, [text, forget])
  return (
    <search className={`w-full ${large ? '' : 'sm:w-64'}`}>
      <form
        className="relative"
        onSubmit={event => {
          event.preventDefault()
          now()
        }}
      >
        <SearchIcon
          aria-hidden
          className={`pointer-events-none absolute size-4 text-muted-foreground ${large ? 'start-3 top-3' : 'start-2.5 top-2'}`}
        />
        <Input
          type="search"
          className={`bg-card ${large ? 'h-10 ps-9 md:text-base' : 'ps-8'}`}
          aria-label={label}
          placeholder={label}
          maxLength={200}
          autoFocus={large}
          value={typed}
          onChange={({ target }) => {
            setTyped(target.value)
            later(target.value)
          }}
        />
      </form>
    </search>
  )
}
