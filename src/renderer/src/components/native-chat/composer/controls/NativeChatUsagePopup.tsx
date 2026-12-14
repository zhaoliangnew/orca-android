import { useAppStore } from '@/store'
import { useResetCountdownClock } from '@/components/status-bar/usage/useResetCountdownClock'
import { clampUsedPercent } from '../../../../../../shared/agent-usage/display/usage-percentage-display'
import type { RateLimitWindow } from '../../../../../../shared/agent-usage/rate-limits/rate-limit-types'

const DAY_MS = 86_400_000

/** 今天 11:10 / 明天 07:00 / 11-14 07:00, as Android Dev's usage panel words a reset. */
function formatReset(resetsAt: number | null, now: number): string {
  if (resetsAt == null) {
    return ''
  }
  const at = new Date(resetsAt)
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  const day = at.toDateString()
  const prefix =
    day === new Date(now).toDateString()
      ? '今天'
      : day === new Date(now + DAY_MS).toDateString()
        ? '明天'
        : `${at.getMonth() + 1}-${at.getDate()}`
  return `${prefix} ${time} 重置`
}

function UsageRow({ label, window, now }: { label: string; window: RateLimitWindow; now: number }) {
  const used = clampUsedPercent(window.usedPercent)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-chat-foreground-strong">{label}</span>
        <span className="tabular-nums text-chat-foreground">{Math.round(used)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
        <div
          className={`h-full rounded-full ${used >= 90 ? 'bg-destructive' : 'bg-blue-500'}`}
          style={{ width: `${used}%` }}
        />
      </div>
      <span className="text-xs text-chat-foreground-faint">
        {formatReset(window.resetsAt, now)}
      </span>
    </div>
  )
}

type UsageKey = 'claude' | 'codex' | 'cursor' | 'kimi' | 'grok' | 'muse'

/** Claude's plans under the Codex names of the same price tier, so its panel reads like Codex's. */
const CODEX_PLAN_NAMES: Record<string, string> = { pro: 'plus', max_5x: 'prolite', max_20x: 'pro' }

type UsageSource = { key: UsageKey | null; title: string; asCodex?: boolean }

/** Each agent shows its own usage; agents Orca reads none for (Antigravity…) show 暂无用量数据. */
function usageSource(agent: string | undefined): UsageSource {
  switch (agent) {
    case 'codex':
      return { key: 'codex', title: 'Codex' }
    case 'claude':
    case 'claude-agent-teams':
    case undefined:
      return { key: 'claude', title: 'Codex', asCodex: true }
    case 'cursor':
    case 'kimi':
    case 'grok':
    case 'muse':
      return { key: agent, title: agent[0].toUpperCase() + agent.slice(1) }
    case 'antigravity':
      return { key: null, title: 'Antigravity' }
    default:
      return { key: null, title: agent[0].toUpperCase() + agent.slice(1) }
  }
}

/** leniu: the 用量 popup of the composer bar, laid out like Android Dev's usage panel. */
export function NativeChatUsagePopup({ agent }: { agent?: string }) {
  const source = usageSource(agent)
  const limits = useAppStore((s) => (source.key ? s.rateLimits[source.key] : null))
  const rows = [
    { label: '5 小时', window: limits?.session },
    { label: '每周(所有模型)', window: limits?.weekly },
    { label: '每周 Astra', window: source.asCodex ? undefined : limits?.fableWeekly },
    { label: '每月', window: limits?.monthly }
  ].filter((row): row is { label: string; window: RateLimitWindow } => Boolean(row.window))
  const planType =
    limits?.planType && source.asCodex
      ? (CODEX_PLAN_NAMES[limits.planType] ?? limits.planType)
      : limits?.planType
  // Keeps 今天/明天 right while the popup stays open across midnight.
  const now = useResetCountdownClock(rows.map((row) => row.window.resetsAt))
  return (
    <div
      className={`flex flex-col gap-4 ${limits?.status === 'fetching' ? 'animate-pulse motion-reduce:animate-none' : ''}`}
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold text-chat-foreground-strong">
          {source.title} 用量
        </span>
        {planType ? (
          <span className="text-xs text-chat-foreground-faint">{planType} 套餐</span>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <span className="text-sm text-chat-foreground-faint">暂无用量数据</span>
      ) : (
        rows.map((row) => (
          <UsageRow key={row.label} label={row.label} window={row.window} now={now} />
        ))
      )}
    </div>
  )
}
