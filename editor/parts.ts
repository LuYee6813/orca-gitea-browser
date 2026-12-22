// What the list and the detail page both draw, and the calls behind it.
import type { Check, CheckState, Label, PullFacts, RepoFacts, Result, Reviewer, Target, Task, User, Verdict } from '../src/protocol'
import { type Child, el, icon, toast } from './dom'
import { type Inline, parse } from './markdown'

export async function ask<T>(request: Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await request
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Orca 無法執行這個要求。' }
  }
}

export function openExternal(url: string): void {
  void orca.shell?.openExternal(url).catch((cause: unknown) => toast(cause instanceof Error ? cause.message : '無法開啟瀏覽器。', true))
}

export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // The frame may not be allowed to use the clipboard API; a selection still copies.
    const area = el('textarea', { value: text })
    document.body.append(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    if (!copied) return toast(`無法複製。網址：${text}`, true)
  }
  toast('已複製連結')
}

export const keyOf = ({ repo, number }: Target) => `${repo}#${number}`
export const fullTime = (at: number) => new Date(at).toLocaleString(orca.locale, { dateStyle: 'medium', timeStyle: 'short' })

export function relativeTime(at: number, now = Date.now()): string {
  const seconds = Math.round((at - now) / 1000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['day', 86_400], ['hour', 3_600], ['minute', 60]]
  const [unit, size] = units.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1]
  return new Intl.RelativeTimeFormat(orca.locale, { numeric: 'auto', style: 'short' }).format(Math.trunc(seconds / size), unit)
}

// ---- Remembered answers
const repoFacts = new Map<string, Promise<Result<RepoFacts>>>()
export function factsOf(repo: string): Promise<Result<RepoFacts>> {
  let known = repoFacts.get(repo)
  if (!known) {
    known = ask(orca.plugin.request('repoFacts', { repo }))
    repoFacts.set(repo, known)
    void known.then((answer) => answer.ok || repoFacts.delete(repo))
  }
  return known
}

const pictures = new Map<string, Promise<string | null>>()
export function forget(): void {
  repoFacts.clear()
  pictures.clear()
}

/** Runs at most `limit` jobs at once, so a page of rows does not flood the server. */
export function limiter(limit: number): <T>(job: () => Promise<T>) => Promise<T> {
  let active = 0
  const waiting: (() => void)[] = []
  return async (job) => {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve))
    else active++
    try {
      return await job()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }
}
const pictureQueue = limiter(4)

export function avatar(user: User, size = 20): HTMLElement {
  const node = el('span', { className: 'avatar', title: user.name ? `${user.name} (${user.login})` : user.login }, user.login.slice(0, 1).toUpperCase())
  node.style.width = node.style.height = `${size}px`
  if (user.avatar) {
    let picture = pictures.get(user.avatar)
    if (!picture) {
      picture = pictureQueue(async () => {
        const answer = await ask(orca.plugin.request('avatar', { url: user.avatar }))
        return answer.ok ? answer.value : null
      })
      pictures.set(user.avatar, picture)
    }
    void picture.then((src) => src && node.replaceChildren(el('img', { src, alt: '' })))
  }
  return node
}

export const avatars = (users: User[], size = 20) => el('span', 'avatars', ...users.slice(0, 4).map((user) => avatar(user, size)), users.length > 4 && el('span', 'muted', `+${users.length - 4}`))

// ---- States
type Tone = 'open' | 'merged' | 'closed' | 'draft'
export const toneOf = (task: Task): Tone => (task.merged ? 'merged' : task.state !== 'open' ? 'closed' : task.draft ? 'draft' : 'open')
const TONE_TEXT: Record<Tone, string> = { open: 'Open', merged: 'Merged', closed: 'Closed', draft: 'Draft' }
export const isPull = (task: Task) => /\/pulls\/\d+$/.test(task.url)

export function stateIcon(task: Task, size = 12): SVGSVGElement {
  const tone = toneOf(task)
  if (!isPull(task)) return icon(tone === 'open' ? 'circle-dot' : 'circle-check', size)
  return icon(tone === 'merged' ? 'git-merge' : tone === 'draft' ? 'git-pull-request-draft' : 'git-pull-request', size)
}
export const stateBadge = (task: Task) => el('span', `badge tone-${toneOf(task)}`, stateIcon(task), TONE_TEXT[toneOf(task)])

export function labelChip({ name, color }: Label): HTMLElement {
  const chip = el('span', { className: 'chip', title: name }, el('i'), el('span', 'truncate', name))
  const hex = color.replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const [red, green, blue] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
    chip.style.setProperty('--c', `#${hex}`)
    // Filled labels, as Gitea draws them, need text that stays readable on any colour.
    chip.style.setProperty('--ct', red * 0.299 + green * 0.587 + blue * 0.114 > 150 ? '#1b1c1d' : '#fff')
  }
  return chip
}

export const VERDICT: Record<Verdict, { text: string; icon: string; tone: string }> = {
  approved: { text: 'Approved', icon: 'circle-check', tone: 'good' },
  changes: { text: 'Changes requested', icon: 'circle-x', tone: 'bad' },
  commented: { text: 'Commented', icon: 'message-square', tone: 'muted' },
  waiting: { text: 'Review pending', icon: 'clock', tone: 'warn' }
}

export function reviewSummary(reviewers: Reviewer[]): { text: string; tone: string } {
  const has = (verdict: Verdict) => reviewers.some((entry) => entry.verdict === verdict)
  const verdict: Verdict | null = has('changes') ? 'changes' : has('waiting') ? 'waiting' : has('approved') ? 'approved' : has('commented') ? 'commented' : null
  return verdict ? VERDICT[verdict] : { text: '無', tone: 'muted' }
}

export const CHECK: Record<CheckState, { text: string; icon: string; tone: string }> = {
  success: { text: 'Passed', icon: 'circle-check', tone: 'good' },
  failure: { text: 'Failed', icon: 'circle-x', tone: 'bad' },
  pending: { text: 'Running', icon: 'clock', tone: 'warn' },
  skipped: { text: 'Skipped', icon: 'circle-minus', tone: 'muted' }
}

export function checkSummary(checks: Check[]): { text: string; icon: string; tone: string } {
  const count = (state: CheckState) => checks.filter((check) => check.state === state).length
  if (checks.length === 0) return { text: '無', icon: 'circle-minus', tone: 'muted' }
  if (count('failure')) return { ...CHECK.failure, text: `${count('failure')} failed` }
  if (count('pending')) return { ...CHECK.pending, text: `${count('pending')} running` }
  return { ...CHECK.success, text: `${count('success')} passed` }
}

export function mergeSummary(task: Task, facts: PullFacts): { text: string; tone: string; ready: boolean } {
  const tone = toneOf(task)
  if (tone === 'merged' || tone === 'closed') return { text: TONE_TEXT[tone], tone, ready: false }
  if (tone === 'draft') return { text: 'Draft', tone: 'muted', ready: false }
  return facts.mergeable ? { text: 'Mergeable', tone: 'good', ready: true } : { text: 'Not mergeable', tone: 'warn', ready: false }
}

export const delta = (facts: PullFacts) => [el('span', 'good', `+${facts.additions}`), el('span', 'bad', `−${facts.deletions}`)]

// ---- Markdown, as text nodes only
function inline(content: Inline[]): Node[] {
  return content.map((part) => {
    if (part.kind === 'link') {
      const { text, url } = part
      const link = el('a', { textContent: text, title: url, href: url })
      link.addEventListener('click', (event) => {
        event.preventDefault()
        openExternal(url)
      })
      return link
    }
    if (part.kind === 'text') return document.createTextNode(part.text)
    return el(part.kind === 'code' ? 'code' : 'strong', { textContent: part.text })
  })
}

export function markdown(source: string): HTMLElement {
  const blocks: Child[] = parse(source).map((block) => {
    if (block.kind === 'rule') return el('hr')
    if (block.kind === 'code') return el('pre', {}, el('code', { textContent: block.text }))
    if (block.kind === 'table')
      return el('div', 'table-wrap', el('table', {}, ...block.rows.map((row, index) => el('tr', {}, ...row.map((cell) => el(index === 0 ? 'th' : 'td', {}, ...inline(cell)))))))
    if (block.kind === 'item') {
      const node = el('div', { className: 'li' }, el('span', { textContent: block.mark }), el('span', {}, ...inline(block.content)))
      node.style.marginLeft = `${block.depth * 20}px`
      return node
    }
    return el(({ heading: 'h3', paragraph: 'p', quote: 'blockquote' } as const)[block.kind], {}, ...inline(block.content))
  })
  return el('div', 'md', ...blocks)
}
