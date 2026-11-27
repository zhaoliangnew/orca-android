import { Server, ServerOff } from 'lucide-react'

// leniu: names the remote machine (Orca server or SSH host) a workspace runs on. The server icon
// lives inside this tag instead of before 主目录/tree, so tags line up with local rows.
export function WorktreeHostNameTag({
  label,
  disconnected = false
}: {
  label: string | null | undefined
  disconnected?: boolean
}) {
  const name = label?.trim()
  if (!name) {
    return null
  }
  const Icon = disconnected ? ServerOff : Server
  return (
    <span
      className={`inline-flex min-w-0 max-w-[8rem] shrink items-center gap-0.5 rounded px-1 text-[10px] leading-4 ${
        disconnected
          ? 'bg-destructive/15 text-destructive'
          : 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
      }`}
      title={disconnected ? `${name}（已断开）` : name}
    >
      <Icon className="size-2.5 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  )
}
