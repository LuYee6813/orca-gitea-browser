// The search box's language, the one Orca's own task page uses: `is:pr is:open author:@me words`.
import type { Filters, Kind } from '../src/protocol'

type Slot = 'author' | 'assignee' | 'reviewer' | 'reviewedBy' | 'mentions'
export const PEOPLE: Record<Slot, string> = { author: 'author', assignee: 'assignee', reviewer: 'review-requested', reviewedBy: 'reviewed-by', mentions: 'mentions' }
const SLOTS = Object.keys(PEOPLE) as Slot[]

export const blank = (kind: Kind): Filters => ({
  kind, state: 'all', repo: null, text: '', draft: null, author: null, assignee: null, reviewer: null, reviewedBy: null, mentions: null, labels: []
})

/** `kind` comes from the tab; the query cannot change it. Words that are no known term are searched for. */
export function parseQuery(query: string, kind: Kind): Filters {
  const filters = blank(kind)
  const words: string[] = []
  for (const [whole, key = '', quoted, plain] of query.matchAll(/(?:([a-z-]+):)?(?:"([^"]*)"?|(\S+))/gi)) {
    const value = quoted ?? plain ?? ''
    const name = key.toLowerCase()
    const slot = SLOTS.find((entry) => PEOPLE[entry] === name)
    if (name === 'is' || name === 'state') {
      if (value === 'open' || value === 'closed' || value === 'merged') filters.state = value
      else if (value === 'draft') filters.draft = true
      else if (value !== 'pr' && value !== 'issue') words.push(whole)
    } else if (name === 'draft') filters.draft = value !== 'false'
    else if (name === 'label') filters.labels.push(value)
    else if (name === 'repo') filters.repo = value
    else if (slot) filters[slot] = value
    else words.push(whole)
  }
  filters.text = words.join(' ')
  return filters
}

const quote = (value: string) => (/\s/.test(value) ? `"${value}"` : value)

export function formatQuery(filters: Filters): string {
  return [
    filters.kind === 'pulls' ? 'is:pr' : 'is:issue',
    filters.state !== 'all' && `is:${filters.state}`,
    filters.draft !== null && `draft:${filters.draft}`,
    ...SLOTS.map((slot) => filters[slot] && `${PEOPLE[slot]}:${filters[slot]}`),
    ...filters.labels.map((label) => `label:${quote(label)}`),
    filters.repo && `repo:${filters.repo}`,
    filters.text
  ].filter(Boolean).join(' ')
}

/** Page numbers to offer, with `null` for a gap. */
export function pageNumbers(page: number, last: number): (number | null)[] {
  const wanted = Array.from({ length: last }, (_, index) => index + 1).filter((n) => n === 1 || n === last || Math.abs(n - page) <= 1)
  return wanted.flatMap((n, index) => (index > 0 && n - wanted[index - 1] > 1 ? [null, n] : [n]))
}
