import { useMemo, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import type { WorktreeStatus } from '../../../../../../shared/worktree/row-display/worktree-status-rollup'
import { jumpToWorktreeFromSidebar } from '@/lib/workspace/activation/worktree-jump-navigation'
import { selectWorktreeActivityStatus } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-status'
import { buildRecentSwitchRows, type RecentSwitchRow } from './recent-switch-rows'
import { useCurrentRowGitStatus } from './use-current-row-git-status'
import { NativeChatQuickPromptsMenu } from '../quick-prompts/NativeChatQuickPromptsMenu'
import { useComposerAgent } from '../controls/NativeChatComposerLeniuTools'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'

export const DEFAULT_RECENT_COUNT = 5

/** Short like the device-side history: N 分钟前 / N 小时前 today, otherwise M-D. */
function formatRecentVisit(at: number | undefined, now = Date.now()): string {
  if (!at) {
    return ''
  }
  const minutes = Math.floor((now - at) / 60_000)
  const date = new Date(at)
  if (date.toDateString() !== new Date(now).toDateString()) {
    return `${date.getMonth() + 1}-${date.getDate()}`
  }
  return minutes < 1
    ? '刚刚'
    : minutes < 60
      ? `${minutes} 分钟前`
      : `${Math.floor(minutes / 60)} 小时前`
}
const ROW_HEIGHT_PX = 26
const ROW_GRID =
  'grid grid-cols-[64px_minmax(0,0.8fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_76px] items-center gap-2'
const STATUS_CLASS: Partial<Record<WorktreeStatus, string>> = {
  working: 'text-sky-500',
  permission: 'text-orange-500',
  done: 'text-emerald-500',
  failed: 'text-destructive',
  interrupted: 'text-muted-foreground'
}

function SwitchRowCells({
  row,
  trailing,
  currentLabel
}: {
  row: RecentSwitchRow
  trailing: ReactNode
  /** leniu: the 当前 row names the chat's agent (Codex, codex) instead. */
  currentLabel?: string
}) {
  const t = useTranslate()
  return (
    <>
      <span className={cn('truncate', row.current && 'font-medium text-emerald-500')}>
        {row.current
          ? (currentLabel ?? t('recentSwitch.current', 'Current'))
          : formatRecentVisit(row.visitedAt)}
      </span>
      <span className="truncate text-right">{row.group}</span>
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="truncate font-medium text-chat-foreground">
          {row.alias ?? row.product}
        </span>
        {row.alias && <span className="truncate text-2xs">{row.product}</span>}
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 rounded bg-foreground/10 px-1 text-3xs leading-3.5 group-hover/recent:bg-emerald-500/20 group-hover/recent:text-emerald-400">
          {row.isMain ? t('projectOverview.main', 'Main') : 'tree'}
        </span>
        <span className="truncate">{row.branch}</span>
      </span>
      {trailing}
    </>
  )
}

const ROW_CLASS = 'h-6 shrink-0 rounded-md px-2 text-left text-xs text-chat-foreground-faint'

// The current row hosts the 快捷指令 menu, so it is a plain container rather than a button.
function CurrentRow({ row }: { row: RecentSwitchRow }) {
  const [agentRef, agent] = useComposerAgent()
  const { changed, huge } = useCurrentRowGitStatus(row.worktree)
  const openSourceControl = (): void => {
    const state = useAppStore.getState()
    state.setRightSidebarTab('source-control')
    state.setRightSidebarOpen(true)
  }
  return (
    <div className={cn(ROW_GRID, ROW_CLASS, 'text-foreground')}>
      <span ref={agentRef} hidden />
      <SwitchRowCells
        row={row}
        currentLabel={agent ? formatAgentTypeLabel(agent) : undefined}
        trailing={
          <span className="flex items-center justify-end gap-2">
            {/* leniu: the current workspace's changed files before 快捷指令; click opens 源代码管理. */}
            {changed !== null ? (
              <button
                type="button"
                title="打开源代码管理"
                onClick={openSourceControl}
                className={cn(
                  'whitespace-nowrap rounded px-1 hover:bg-accent',
                  changed > 0 ? 'text-amber-500' : 'text-muted-foreground'
                )}
              >
                {changed > 0 ? `${changed}${huge ? '+' : ''} 个文件改动` : '无改动'}
              </button>
            ) : null}
            <NativeChatQuickPromptsMenu />
          </span>
        }
      />
    </div>
  )
}

export function RecentRow({ row, status }: { row: RecentSwitchRow; status: WorktreeStatus }) {
  const updateSettings = useAppStore((s) => s.updateSettings)
  const open = (): void => {
    jumpToWorktreeFromSidebar(row.worktree.id, { executionHostId: row.worktree.hostId })
  }
  return (
    // A div so the row can hold its own remove button; Enter/Space still switch.
    <div
      role="button"
      tabIndex={0}
      className={cn(
        ROW_GRID,
        ROW_CLASS,
        'group/recent cursor-pointer hover:text-emerald-500 [&_*]:group-hover/recent:text-emerald-500'
      )}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
    >
      <SwitchRowCells
        row={row}
        trailing={
          <span className="flex min-w-0 items-center justify-end gap-1">
            <span
              className={cn('truncate text-right group-hover/recent:hidden', STATUS_CLASS[status])}
            >
              {STATUS_CLASS[status] ? getWorktreeStatusLabel(status) : ''}
            </span>
            <button
              type="button"
              aria-label="从最近里移除"
              title="从最近里移除（再次切换过去会重新出现）"
              className="hidden rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground group-hover/recent:block"
              onClick={(event) => {
                event.stopPropagation()
                const hidden = useAppStore.getState().settings?.recentSwitchHiddenAt ?? {}
                void updateSettings({
                  recentSwitchHiddenAt: { ...hidden, [row.worktree.id]: Date.now() }
                })
              }}
            >
              <X className="size-3.5" />
            </button>
          </span>
        }
      />
    </div>
  )
}

/** Rows for the current workspace and the most recently visited ones, with their activity. */
export function useRecentSwitchRows(count: number): {
  current: RecentSwitchRow | null
  recent: RecentSwitchRow[]
  recentStatuses: WorktreeStatus[]
} {
  const lastVisited = useAppStore((s) => s.lastVisitedAtByWorktreeId)
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const repos = useAppStore((s) => s.repos)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const aliases = useAppStore((s) => s.settings?.productAliases)
  const hiddenAt = useAppStore((s) => s.settings?.recentSwitchHiddenAt)
  const clearedAt = useAppStore((s) => s.settings?.recentSwitchClearedAt)
  const { current, recent } = useMemo(
    () => buildRecentSwitchRows(useAppStore.getState(), count),
    // Store slices are listed so the rows rebuild when visits, repos or names change.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [count, lastVisited, activeWorktreeId, repos, worktreesByRepo, aliases, hiddenAt, clearedAt]
  )
  const recentStatuses = useAppStore(
    useShallow((state) => {
      return recent.map((row) => selectWorktreeActivityStatus(state, row.worktree.id))
    })
  )
  return { current: current ?? null, recent, recentStatuses }
}

/**
 * leniu: quick switching shared by every chat tab. The current row is ordered above the input box;
 * the recent list reserves only the rows it has; once full (5), switching keeps the composer still.
 */
export function NativeChatRecentSwitchList() {
  const count = useAppStore((s) => s.settings?.recentSwitchCount ?? DEFAULT_RECENT_COUNT)
  const { current, recent, recentStatuses } = useRecentSwitchRows(count)
  return (
    <>
      {current && (
        <div className="order-first mb-1 flex flex-col px-1">
          <CurrentRow row={current} />
        </div>
      )}
      {recent.length > 0 && (
        <div
          className="mt-1.5 flex flex-col gap-0.5 px-1"
          style={{ height: recent.length * ROW_HEIGHT_PX }}
        >
          {recent.map((row, index) => (
            <RecentRow key={row.worktree.id} row={row} status={recentStatuses[index]} />
          ))}
        </div>
      )}
    </>
  )
}
