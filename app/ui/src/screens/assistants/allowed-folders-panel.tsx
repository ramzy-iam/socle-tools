import { ChevronDown, Folder, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'

export function AllowedFoldersPanel() {
  const { t } = useFluent()
  const folders = useAssistantsStore((state) => state.settings.allowedFolders)
  const addFolder = useAssistantsStore((state) => state.addFolder)
  const removeFolder = useAssistantsStore((state) => state.removeFolder)

  async function add(): Promise<void> {
    const path = await api.pick_folder()
    if (path && !folders.includes(path)) {
      await addFolder(path)
    }
  }

  return (
    <details open className="rounded-2xl bg-surface shadow-[0_0_0_1px_var(--border)]">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-2xl px-5 py-4 font-semibold hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        {t('assistants-folders-title')}
        <span className="text-sm font-medium text-muted-foreground">
          {t('assistants-folders-count', { count: folders.length })}
        </span>
        <ChevronDown className="ms-auto size-4 text-muted-foreground" aria-hidden />
      </summary>
      <div className="flex flex-col gap-2.5 px-5 pb-5 pt-1">
        {folders.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('assistants-folders-empty')}</p>
        ) : (
          folders.map((folder) => (
            <div
              key={folder}
              className="flex items-center gap-2.5 rounded-md bg-surface-sunken px-3 py-2.5"
            >
              <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{folder}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('assistants-folder-remove', { path: folder })}
                onClick={() => {
                  void removeFolder(folder)
                }}
              >
                <X className="size-3.5" aria-hidden />
              </Button>
            </div>
          ))
        )}
        <button
          type="button"
          onClick={() => {
            void add()
          }}
          className="flex items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-input px-4 py-3 font-medium text-muted-foreground transition-colors duration-150 hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Plus className="size-4" aria-hidden />
          {t('assistants-folder-add')}
        </button>
      </div>
    </details>
  )
}
