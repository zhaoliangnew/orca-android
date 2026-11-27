import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import type { ProjectGroup } from '../../../../shared/project/groups/project-group-types'
import { productAlias, productFolderName } from './product-aliases'
import { autoOverviewColumns, resolveOverviewColumns } from './project-overview-layout'
import { useProjectOverviewProducts, type OverviewProduct } from './use-project-overview-products'

const LAST_GROUP_KEY = 'leniu.projectPicker.groupId'

function readLastGroupId(): string | null {
  try {
    return localStorage.getItem(LAST_GROUP_KEY)
  } catch {
    return null
  }
}

function writeLastGroupId(id: string): void {
  try {
    localStorage.setItem(LAST_GROUP_KEY, id)
  } catch {
    // Only a convenience: the first tab shows next time.
  }
}

function PickCard({
  index,
  alias,
  folder,
  scope,
  onPick
}: {
  index?: number
  alias?: string
  folder: string
  scope: string
  onPick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-foreground/[0.08] bg-foreground/[0.035] px-2 py-1.5 text-left transition-colors hover:border-sky-400/60 hover:bg-sky-400/10"
    >
      {index !== undefined ? (
        <span className="w-4 shrink-0 text-right text-[11.5px] text-muted-foreground">{index}</span>
      ) : null}
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        {scope ? <span className="shrink-0 text-[11px] text-muted-foreground">{scope}</span> : null}
        <span className="truncate text-sm font-semibold">{alias ?? folder}</span>
        {alias ? (
          <span className="truncate text-[11px] text-muted-foreground">{folder}</span>
        ) : null}
      </span>
    </button>
  )
}

/** One folder group's products in the columns the user arranged in the workspace overview. */
function GroupColumns({
  group,
  onPick
}: {
  group: ProjectGroup
  onPick: (product: OverviewProduct) => void
}) {
  const products = useProjectOverviewProducts(group)
  const layouts = useAppStore((s) => s.settings?.projectOverviewLayouts)
  const byName = new Map(products.map((product) => [product.name, product]))
  const columns = resolveOverviewColumns(
    products.map((product) => product.name),
    layouts?.[group.id],
    autoOverviewColumns(products.map((p) => ({ name: p.name, rows: 1 })))
  )
  if (products.length === 0) {
    return <div className="p-6 text-center text-xs text-muted-foreground">这个目录下没有工程</div>
  }
  let number = 0
  return (
    <div className="flex min-h-0 gap-3 overflow-auto pb-1 scrollbar-sleek">
      {columns.map((column, columnIndex) =>
        column.names.length === 0 ? null : (
          <div key={columnIndex} className="flex w-max min-w-56 shrink-0 flex-col gap-2">
            {column.title ? <div className="px-1 text-xs font-semibold">{column.title}</div> : null}
            {column.names.map((name) => {
              const product = byName.get(name)
              if (!product) {
                return null
              }
              number += 1
              return (
                <PickCard
                  key={name}
                  index={number}
                  alias={product.alias}
                  folder={product.folder}
                  scope={product.scope}
                  onPick={() => onPick(product)}
                />
              )
            })}
          </div>
        )
      )}
    </div>
  )
}

/**
 * leniu: picks the project for a new workspace the way the workspace overview shows it — a tab per
 * top-level folder, the user's columns and Chinese names — instead of a long list of same-name repos.
 * Typing searches every folder by Chinese name, repo folder or customer folder.
 */
export function ProjectPickerDialog({
  open,
  onOpenChange,
  title = '选择工程',
  onPick
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  onPick: (repoId: string) => void
}) {
  const projectGroups = useAppStore((s) => s.projectGroups)
  const repos = useAppStore((s) => s.repos)
  const aliases = useAppStore((s) => s.settings?.productAliases)
  const [keyword, setKeyword] = useState('')
  const [groupId, setGroupId] = useState<string | null>(readLastGroupId)

  // Top-level folder groups that hold at least one repo, directly or in a customer subfolder.
  const tabs = useMemo(() => {
    const rootOf = (id: string | null | undefined): string | null => {
      let group = projectGroups.find((entry) => entry.id === id)
      while (group?.parentGroupId) {
        group = projectGroups.find((entry) => entry.id === group?.parentGroupId)
      }
      return group?.id ?? null
    }
    const used = new Set(repos.map((repo) => rootOf(repo.projectGroupId)))
    return projectGroups
      .filter((group) => !group.parentGroupId && used.has(group.id))
      .sort((a, b) => a.tabOrder - b.tabOrder || a.name.localeCompare(b.name))
  }, [projectGroups, repos])
  const activeGroup = tabs.find((group) => group.id === groupId) ?? tabs[0] ?? null

  const searching = keyword.trim() !== ''
  const results = useMemo(() => {
    const words = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      return []
    }
    return repos
      .map((repo) => {
        const folder = productFolderName(repo.path)
        const parent =
          repo.path
            .replace(/[\\/]+$/, '')
            .split(/[\\/]/)
            .at(-2) ?? ''
        return { repo, folder, parent, alias: productAlias(folder, aliases) }
      })
      .filter(({ repo, alias }) => {
        const haystack = `${alias ?? ''} ${repo.path}`.toLowerCase()
        return words.every((word) => haystack.includes(word))
      })
      .sort((a, b) => a.repo.path.localeCompare(b.repo.path))
  }, [keyword, repos, aliases])

  const pick = (repoId: string): void => {
    onOpenChange(false)
    setKeyword('')
    onPick(repoId)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(46rem,85vh)] flex-col gap-3 sm:max-w-[min(90rem,95vw)]">
        <div className="flex items-center gap-3 pr-8">
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription className="sr-only">
            点一个工程开始创建工作区，或输入中文名、工程名、客户名搜索
          </DialogDescription>
          <div className="relative ml-auto">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={keyword}
              placeholder="搜中文名、工程名或客户，如 榆林 收银"
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && results.length === 1) {
                  pick(results[0].repo.id)
                }
              }}
              className="h-8 w-80 pl-7 text-sm"
            />
          </div>
        </div>
        {searching ? (
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
            {results.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">没有匹配的工程</div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(22rem,1fr))] gap-2">
                {results.map(({ repo, folder, parent, alias }) => (
                  <PickCard
                    key={repo.id}
                    alias={alias}
                    folder={folder}
                    scope={parent}
                    onPick={() => pick(repo.id)}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    setGroupId(group.id)
                    writeLastGroupId(group.id)
                  }}
                  className={cn(
                    'h-7 rounded-md border px-2.5 text-xs transition-colors',
                    group.id === activeGroup?.id
                      ? 'border-foreground/40 bg-muted/70 text-foreground'
                      : 'border-border/40 text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                  )}
                >
                  {group.name}
                </button>
              ))}
            </div>
            <div className="flex min-h-0 flex-1 flex-col">
              {activeGroup ? (
                <GroupColumns
                  key={activeGroup.id}
                  group={activeGroup}
                  onPick={(product) => pick(product.repoId)}
                />
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  还没有按目录导入的工程
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
