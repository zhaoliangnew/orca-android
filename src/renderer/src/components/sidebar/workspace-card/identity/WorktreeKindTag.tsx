import { useTranslate } from '@/i18n/use-translate'

// leniu: marks the main checkout vs linked worktrees, matching the workspace overview tags.
export function WorktreeKindTag({ isMain }: { isMain: boolean }) {
  const t = useTranslate()
  return (
    // Fixed width so 主目录 and tree start the titles and host tags at the same column.
    <span className="inline-flex w-10 shrink-0 justify-center rounded bg-foreground/10 text-[10px] leading-4 text-muted-foreground">
      {isMain ? t('projectOverview.main', 'Main') : 'tree'}
    </span>
  )
}
