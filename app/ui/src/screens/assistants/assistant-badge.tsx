import { Monitor } from 'lucide-react'

// No product logo ships for the assistants, so every row gets the same neutral app icon.
export function AssistantBadge({ assistantId }: { assistantId: string }) {
  return (
    <span
      data-assistant-icon={assistantId}
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-muted-foreground shadow-[0_0_0_1px_var(--border)]"
    >
      <Monitor className="size-4" />
    </span>
  )
}
