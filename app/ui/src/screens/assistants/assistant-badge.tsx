const BADGES: Record<string, string> = {
  'claude-desktop': 'C',
  'vs-code': 'VS',
  cursor: 'Cu',
}

export function AssistantBadge({ assistantId }: { assistantId: string }) {
  const label = BADGES[assistantId] ?? assistantId.slice(0, 2).toUpperCase()

  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-xs font-extrabold text-primary-soft-foreground"
    >
      {label}
    </span>
  )
}
