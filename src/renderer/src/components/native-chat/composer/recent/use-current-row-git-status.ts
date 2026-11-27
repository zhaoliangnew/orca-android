import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { refreshGitStatusForWorktree } from '@/components/right-sidebar/source-control/sync/git-status-refresh'
import { isMacAppDataPath } from '@/app-shell/platform/passive-macos-app-data-access'
import { isWindowVisible } from '@/lib/window-activity/window-visibility-interval'
import { resolveWorktreeGitCopyNow } from '@/lib/workspace/ownership/worktree-git-copy'
import type { Worktree } from '../../../../../../shared/worktree/types'

const REFRESH_MS = 10_000

/**
 * leniu: keeps the 当前 row's branch and changed-file count fresh. A checkout in the terminal often
 * touches no watched file, so the shared status poll could leave the old branch up for minutes.
 */
export function useCurrentRowGitStatus(worktree: Worktree): {
  /** Changed files from the latest status, or null before the first read. */
  changed: number | null
  /** The status stopped at its row limit, so `changed` is a floor. */
  huge: boolean
} {
  const { id, path } = worktree
  const changed = useAppStore((s) => s.gitStatusByWorktree[id]?.length ?? null)
  const huge = useAppStore((s) => s.gitStatusHugeByWorktree[id]?.limit ?? null)

  useEffect(() => {
    if (huge !== null || isMacAppDataPath(path)) {
      return
    }
    let running = false
    const refresh = async (): Promise<void> => {
      const copy = resolveWorktreeGitCopyNow(id, worktree.hostId)
      if (running || !copy || !isWindowVisible()) {
        return
      }
      running = true
      const s = useAppStore.getState()
      try {
        await refreshGitStatusForWorktree({
          target: copy.transport,
          ownerHostId: copy.hostId,
          worktreeId: id,
          worktreePath: path,
          connectionId: copy.connectionId,
          pushTarget: worktree.pushTarget,
          deps: {
            setGitStatus: s.setGitStatus,
            updateWorktreeGitIdentity: s.updateWorktreeGitIdentity,
            setUpstreamStatus: s.setUpstreamStatus,
            fetchUpstreamStatus: s.fetchUpstreamStatus
          },
          request: { admissionTier: 'status', reuseLineStats: true }
        })
      } catch {
        // The next tick retries; the row keeps its last values.
      } finally {
        running = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), REFRESH_MS)
    const onVisible = (): void => void refresh()
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // Only a new workspace, path or huge state restarts the loop.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id, path, huge])

  return { changed, huge: huge !== null }
}
