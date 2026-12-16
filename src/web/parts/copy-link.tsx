import { CheckIcon, CopyIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NewLink } from '../../shared/people.ts'
import { Button } from './button.tsx'
import { Input } from './input.tsx'

/** A link that was just made, to copy and send. It can't be shown again later. */
export function CopyLink({ link, label }: { link: NewLink['link']; label: string }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  async function copy() {
    input.current!.select()
    // Browsers offer the modern way only over HTTPS.
    if (navigator.clipboard) await navigator.clipboard.writeText(input.current!.value)
    else document.execCommand('copy')
    setCopied(true)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {/* Without a public address set, the one in use now is the best guess. */}
        <Input
          ref={input}
          readOnly
          aria-label={label}
          value={new URL(link, location.origin).href}
          onFocus={event => event.target.select()}
        />
        <Button onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? t('links.copied') : t('links.copy')}
        </Button>
        <span role="status" className="sr-only">
          {copied && t('links.copied')}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{t('links.once')}</p>
    </div>
  )
}
