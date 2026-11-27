import { useAppStore } from '@/store'
import { productAlias, productFolderName } from '../../../project-overview/product-aliases'

// leniu: the Chinese product name from the workspace overview, after the repo folder name.
export function RepoProductAlias({ path }: { path: string }) {
  const aliases = useAppStore((s) => s.settings?.productAliases)
  const alias = productAlias(productFolderName(path), aliases)
  return alias ? (
    // Same tag look as 主目录/tree on the workspace rows.
    <span className="min-w-0 shrink truncate rounded bg-foreground/10 px-1 text-[11px] font-normal leading-4 text-muted-foreground">
      {alias}
    </span>
  ) : null
}
