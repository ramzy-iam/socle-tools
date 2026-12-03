import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftRight, Download, Film, FolderOpen, Shrink, Upload, type LucideIcon } from 'lucide-react'
import { HomeSearch } from '@/components/home-search'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/api'
import { findTool, type ToolEntry } from '@/lib/catalog'
import { classifyDroppedFiles } from '@/lib/dropped-files'
import { useFluent } from '@/lib/i18n/context'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'

const SHORTCUTS = [
  { toolId: 'compress-pdf', labelKey: 'home-shortcut-compress-pdf', icon: Shrink },
  { toolId: 'convert-images', labelKey: 'home-shortcut-convert-images', icon: ArrowLeftRight },
  { toolId: 'compress-video', labelKey: 'home-shortcut-compress-video', icon: Film },
  { toolId: 'download-video', labelKey: 'home-shortcut-download-video', icon: Download },
] as const

export function HomeScreen() {
  const { t } = useFluent()
  const navigate = useNavigate()
  const dragging = useDroppedFilesStore((state) => state.dragging)

  async function chooseFiles(): Promise<void> {
    let paths: string[]
    try {
      paths = await api.pick_files()
    } catch {
      useDroppedFilesStore.getState().setError('classify-failed')
      void navigate({ to: '/dropped' })
      return
    }
    if (paths.length === 0) {
      return
    }
    await classifyDroppedFiles(paths)
    void navigate({ to: '/dropped' })
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-[26px] px-9 pt-10 pb-14">
      <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.025em]">{t(greetingKey())}</h1>

      <section
        data-dragging={dragging}
        className={`relative isolate flex w-full max-w-[720px] flex-col items-center gap-[22px] rounded-3xl bg-surface px-10 pt-11 pb-[34px] text-center transition-[box-shadow] duration-200 ${
          dragging
            ? 'shadow-[0_0_0_2px_var(--highlight-line),0_0_0_8px_var(--highlight-soft)]'
            : 'shadow-[0_0_0_1px_var(--border)]'
        }`}
      >
        <span
          className={`flex size-16 items-center justify-center rounded-[18px] ${
            dragging ? 'bg-highlight-brand text-pine-950' : 'bg-primary-soft text-primary-soft-foreground'
          }`}
        >
          <Upload className="size-7" aria-hidden />
        </span>
        <div className="flex flex-col gap-3">
          <h2 className="text-2xl leading-[1.1] font-extrabold tracking-[-0.03em]">{t('home-drop-title')}</h2>
          <p className="-mt-1 text-muted-foreground">{t('home-drop-description')}</p>
        </div>
        <Button variant="outline" size="sm" className="-mt-2" onClick={() => void chooseFiles()}>
          <FolderOpen className="size-4" aria-hidden />
          {t('home-choose-files')}
        </Button>
        <div className="flex w-full max-w-[520px] items-center gap-3 text-xs tracking-[0.08em] text-muted-foreground uppercase before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
          {t('home-or')}
        </div>
        <HomeSearch />
      </section>

      <div
        role="group"
        aria-label={t('home-common-tasks')}
        className="flex max-w-[760px] flex-wrap justify-center gap-2"
      >
        {SHORTCUTS.map((shortcut) => {
          const entry = findTool(shortcut.toolId)
          if (!entry) {
            return null
          }
          return (
            <ShortcutChip
              key={shortcut.toolId}
              entry={entry}
              labelKey={shortcut.labelKey}
              icon={shortcut.icon}
            />
          )
        })}
      </div>

      <p className="text-[13px] text-muted-foreground">
        {t('home-looking-for')}{' '}
        <Link
          to="/tools"
          className="rounded-sm font-semibold text-foreground underline decoration-muted-foreground underline-offset-[3px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          {t('home-browse-all')}
        </Link>
      </p>
    </div>
  )
}

function ShortcutChip({
  entry,
  labelKey,
  icon: Icon,
}: {
  entry: ToolEntry
  labelKey: string
  icon: LucideIcon
}) {
  const { t } = useFluent()

  return (
    <Link
      to="/tools/$categoryId/$toolId"
      params={{ categoryId: entry.category.id, toolId: entry.tool.id }}
      className="inline-flex h-[34px] items-center gap-2 rounded-full bg-surface px-3.5 text-[13px] font-medium shadow-[0_0_0_1px_var(--border)] transition-[box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_var(--border-strong),var(--shadow-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Icon className="size-4 text-primary" aria-hidden />
      {t(labelKey)}
    </Link>
  )
}

function greetingKey(): string {
  const hour = new Date().getHours()
  if (hour < 12) {
    return 'home-greeting-morning'
  }
  if (hour < 18) {
    return 'home-greeting-afternoon'
  }
  return 'home-greeting-evening'
}
