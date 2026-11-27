import { resolveLocalBranchName } from '../snapshot/branch-ref-snapshot-data'
import type { BaseRefSearchResult } from '../../../../shared/repository/repo-types'
import {
  clampRepoSearchRefsScanLimit,
  REPO_SEARCH_REFS_DEFAULT_LIMIT,
  isRepoSearchRefsRequestLimit
} from '../../../../shared/git/refs/repo-search-limits'
import { getRefSearchTokens } from '../../../../shared/git/refs/ref-search-tokens'
import { isSafeGitRefName } from '../../../../shared/git/status/git-status-upstream-ref'
import { isRemoteHeadRef } from '../../../../shared/source-control/hosted-review/hosted-review-refs'
import { runSearchBaseRefsGit } from './repo-ref-search-command'

import { gitExecOptions, type LocalGitExecOptions } from './repo-default-base-ref'
import { gitExecFileAsync } from '../../command-runner/git-exec-file'
import { isQualifiedBaseRef, resolveBaseRefSearchSelector } from './base-ref-search-selector'

type RefSearchPatternGroup = 'all' | 'segmented' | 'branchRoot'

export function mergeBaseRefSearchResultGroups(
  groups: readonly BaseRefSearchResult[][],
  limit: number
): BaseRefSearchResult[] {
  const seen = new Set<string>()
  const merged: BaseRefSearchResult[] = []
  const maxLength = Math.max(0, ...groups.map((group) => group.length))
  for (let index = 0; index < maxLength && merged.length < limit; index += 1) {
    for (const group of groups) {
      const entry = group[index]
      if (!entry || seen.has(entry.refName)) {
        continue
      }
      seen.add(entry.refName)
      merged.push(entry)
      if (merged.length >= limit) {
        break
      }
    }
  }
  return merged
}

export async function searchLegacyBaseRefDetails(
  path: string,
  query: string,
  limit = REPO_SEARCH_REFS_DEFAULT_LIMIT,
  git: LocalGitExecOptions = {}
): Promise<BaseRefSearchResult[]> {
  if (!isRepoSearchRefsRequestLimit(limit)) {
    return []
  }
  const boundedScanLimit = clampRepoSearchRefsScanLimit(limit)
  const normalizedQuery = normalizeRefSearchQuery(query)

  try {
    const remotes = await listRemoteNames(path, git)
    const search = (patternGroup?: RefSearchPatternGroup): Promise<{ stdout: string }> =>
      runSearchBaseRefsGit(path, normalizedQuery, boundedScanLimit, {
        remoteNames: remotes,
        patternGroup,
        git
      })
    const tokens = getRefSearchTokens(normalizedQuery)
    if (tokens.length > 1) {
      const results = await Promise.all([search('segmented'), search('branchRoot')])
      const merged = mergeBaseRefSearchResultGroups(
        results.map((entry) =>
          parseAndFilterSearchRefDetails(entry.stdout, boundedScanLimit, remotes, false)
        ),
        boundedScanLimit
      )
      return [...merged, ...(await listRecentTags(path, normalizedQuery, merged, git))]
    }

    const result = await search()
    const refs = parseAndFilterSearchRefDetails(result.stdout, boundedScanLimit, remotes, false)
    // leniu: tags come from their own newest-first query (branch dates leave annotated tags last).
    return [...refs, ...(await listRecentTags(path, normalizedQuery, refs, git))]
  } catch (err) {
    console.warn('[searchBaseRefs] for-each-ref failed', { path, err })
    return []
  }
}

const RECENT_TAG_COUNT = 10

/** The newest tags (by creation) matching the query; every token must appear, in order. */
export async function listRecentTags(
  path: string,
  query: string,
  listed: readonly BaseRefSearchResult[],
  git: LocalGitExecOptions
): Promise<BaseRefSearchResult[]> {
  const match = getRefSearchTokens(query).join('*')
  try {
    const { stdout } = await gitExecFileAsync(
      [
        'for-each-ref',
        '--format=%(refname)%00%(refname:short)',
        '--sort=-creatordate',
        `--count=${RECENT_TAG_COUNT}`,
        ...(match ? [`refs/tags/*${match}*`, `refs/tags/**/*${match}*`] : ['refs/tags'])
      ],
      gitExecOptions(path, git)
    )
    const seen = new Set(listed.map((ref) => ref.refName))
    return parseAndFilterSearchRefDetails(stdout, RECENT_TAG_COUNT).filter(
      (ref) => !seen.has(ref.refName)
    )
  } catch {
    return []
  }
}

export async function listRemoteNames(
  path: string,
  options: LocalGitExecOptions = {}
): Promise<string[]> {
  try {
    const { stdout } = await gitExecFileAsync(['remote'], gitExecOptions(path, options))
    return stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

export function parseAndFilterSearchRefDetails(
  stdout: string,
  limit: number,
  remotes: string[] = [],
  includeQualifiedRefs = true
): BaseRefSearchResult[] {
  const seen = new Set<string>()
  const sortedRemotes = [...remotes].sort((a, b) => b.length - a.length)

  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const nul = line.indexOf('\0')
      if (nul === -1) {
        return null
      }
      const full = line.slice(0, nul)
      const gitShort = line.slice(nul + 1)
      return { full, short: resolveBaseRefSearchSelector(full, gitShort) }
    })
    .filter((entry): entry is { full: string; short: string } => entry !== null)
    .filter(({ full }) => isSafeGitRefName(full) && !isRemoteHeadRef(full, sortedRemotes))
    .filter(({ short }) => includeQualifiedRefs || !isQualifiedBaseRef(short))
    .filter(({ short }) => {
      if (seen.has(short)) {
        return false
      }
      seen.add(short)
      return true
    })
    .map(({ full, short }) =>
      // leniu: a tag starts a new branch; its full ref keeps it apart from a same-named branch.
      full.startsWith('refs/tags/')
        ? {
            refName: full,
            localBranchName: `tag-${full.slice('refs/tags/'.length)}`,
            refKind: 'tag' as const
          }
        : { refName: short, localBranchName: resolveLocalBranchName(full, short, sortedRemotes) }
    )
    .slice(0, Math.max(0, limit))
}

export function normalizeRefSearchQuery(query: string): string {
  return query.trim().replace(/[*?[\]\\]/g, '')
}

export async function searchLegacyRemoteRefPage(
  path: string,
  query: string,
  limit: number
): Promise<{ refDetails: BaseRefSearchResult[]; truncated: boolean }> {
  const { stdout } = await gitExecFileAsync(['remote'], { cwd: path })
  const remoteNames = stdout.split('\n').filter(Boolean)
  const normalized = normalizeRefSearchQuery(query)
  const groups: ('segmented' | 'branchRoot' | 'all')[] =
    normalized.split('/').filter(Boolean).length > 1 ? ['segmented', 'branchRoot'] : ['all']
  const results = await Promise.all(
    groups.map((patternGroup) =>
      runSearchBaseRefsGit(path, normalized, limit + 1, {
        namespace: 'remote',
        remoteNames,
        patternGroup
      })
    )
  )
  const candidates = mergeBaseRefSearchResultGroups(
    results.map((result) => parseAndFilterSearchRefDetails(result.stdout, limit + 1, remoteNames)),
    limit + 1
  )
  return {
    refDetails: candidates.slice(0, limit),
    truncated:
      candidates.length > limit ||
      results.some((result) => result.stdout.split('\n').filter(Boolean).length >= (limit + 1) * 4)
  }
}
