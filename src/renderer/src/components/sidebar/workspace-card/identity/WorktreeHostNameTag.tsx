// leniu: names the remote machine (Orca server or SSH host) a workspace runs on, in the same
// tag look as 主目录/tree, so cards from several machines are told apart without hovering.
export function WorktreeHostNameTag({ label }: { label: string | null | undefined }) {
  const name = label?.trim()
  return name ? (
    <span
      className="min-w-0 max-w-[7rem] shrink truncate rounded bg-foreground/10 px-1 text-[10px] leading-4 text-muted-foreground"
      title={name}
    >
      {name}
    </span>
  ) : null
}
