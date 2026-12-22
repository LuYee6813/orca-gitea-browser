// What the task page reads from and writes to Gitea.
import { call, itemPath, readJson, repoPath, type Params, type Server, type Transport } from './gitea'
import type {
  Board, Check, CheckState, Column, Diff, Filters, Kind, Label, MergeStyle, PullFacts, Remark, RepoFacts, Reviewer, ReviewEvent, Target, Task, TaskDetail, TaskPage, User, Verdict
} from './protocol'

export const PAGE_SIZE = 30
const BATCH = 50
/** When Gitea cannot apply a filter, at most this many batches are read and filtered here. */
const MAX_BATCHES = 10
const MAX_REMARKS = 60
const MAX_BODY = 40_000
/** An answer to the frame may be 1 MiB, and a character can take three bytes. */
const MAX_THREAD = 160_000
const MAX_DIFF = 240_000
const MAX_AVATAR = 700_000

type RawUser = { login: string; full_name?: string; avatar_url?: string }
type RawTask = {
  number: number
  title: string
  body?: string | null
  state: string
  html_url: string
  user?: RawUser | null
  labels?: Label[] | null
  assignees?: RawUser[] | null
  milestone?: { title: string } | null
  comments?: number
  created_at?: string
  updated_at: string
  repository?: { full_name: string } | null
  pull_request?: { merged?: boolean; draft?: boolean } | null
}
type RawPull = {
  head: { label: string; ref: string; sha: string }
  base: { label: string; ref: string }
  mergeable: boolean
  additions?: number
  deletions?: number
  changed_files?: number
  requested_reviewers?: RawUser[] | null
}
type RawReview = { id: number; state: string; body?: string; user?: RawUser | null; team?: { name: string } | null; dismissed?: boolean; submitted_at: string; comments_count?: number }
type RawNote = { id: number; body?: string | null; user?: RawUser | null; created_at: string; path?: string; position?: number; original_position?: number }
type RawStatus = { status?: string; state?: string; context: string; description?: string; target_url?: string }
type RawRepo = {
  allow_merge_commits?: boolean
  allow_rebase?: boolean
  allow_rebase_explicit?: boolean
  allow_squash_merge?: boolean
  allow_fast_forward_only_merge?: boolean
  default_merge_style?: string
  default_delete_branch_after_merge?: boolean
  permissions?: { push?: boolean }
}

const toUser = (raw?: RawUser | null): User => ({ login: raw?.login ?? '未知', name: raw?.full_name ?? '', avatar: raw?.avatar_url ?? '' })

function toLabels(raw?: Label[] | null): Label[] {
  const seen = new Set<string>()
  // An organization and a repository can both have a label of the same name.
  return (raw ?? []).filter(({ name }) => !seen.has(name) && seen.add(name)).map(({ id, name, color }) => ({ id, name, color }))
}

const toTask = (raw: RawTask, repo: string | null): Task => ({
  repo: raw.repository?.full_name ?? repo ?? '',
  number: raw.number,
  title: raw.title,
  state: raw.state,
  draft: raw.pull_request?.draft === true,
  merged: raw.pull_request?.merged === true,
  author: toUser(raw.user),
  labels: toLabels(raw.labels),
  assignees: (raw.assignees ?? []).map(toUser),
  comments: raw.comments ?? 0,
  updatedAt: Date.parse(raw.updated_at),
  url: raw.html_url
})

const clip = (text: string | null | undefined, limit: number): string => (text && text.length > limit ? `${text.slice(0, limit)}\n\n…（內容過長，請在 Gitea 查看全文）` : (text ?? ''))

const VERDICTS: Record<string, Verdict> = { APPROVED: 'approved', REQUEST_CHANGES: 'changes', COMMENT: 'commented', REQUEST_REVIEW: 'waiting' }

function toCheck(raw: RawStatus): Check {
  const status = raw.status ?? raw.state ?? 'pending'
  const state: CheckState = status === 'success' ? 'success' : status === 'skipped' ? 'skipped' : status === 'pending' ? 'pending' : 'failure'
  return { name: raw.context, state, description: raw.description ?? '', url: raw.target_url ?? '' }
}

/** Each reviewer once, with what they said last. A plain comment does not undo a verdict. */
export function reviewersOf(reviews: RawReview[], requested: RawUser[], author: string): Reviewer[] {
  const found = new Map<string, Reviewer>()
  for (const review of [...reviews].sort((a, b) => a.id - b.id)) {
    const verdict = VERDICTS[review.state]
    if (!verdict || review.dismissed) continue
    const user = review.team ? { login: review.team.name, name: '', avatar: '' } : toUser(review.user)
    if (user.login === author) continue
    const before = found.get(user.login)?.verdict
    if (verdict === 'commented' && (before === 'approved' || before === 'changes')) continue
    found.set(user.login, { user, verdict, team: Boolean(review.team) })
  }
  for (const user of requested) found.set(user.login, { user: toUser(user), verdict: 'waiting', team: false })
  return [...found.values()]
}

const oneLogin = (value: string): string => {
  if (!/^[\w.-]+$/.test(value)) throw new Error('使用者名稱不正確。')
  return value
}

export function createTasks(transport: Transport) {
  const read = <T>(server: Server, path: string, params: Params = {}) => readJson<T>(transport, server, path, params)
  const write = async (server: Server, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body: unknown) => call(transport, server, path, {}, { method, body })

  /** Every page, since the server may cap them below what was asked. */
  async function every<T>(server: Server, path: string, most = 300): Promise<T[]> {
    const all: T[] = []
    for (let page = 1; all.length < most; page++) {
      const { data, total } = await read<T[] | null>(server, path, { page, limit: BATCH })
      all.push(...(data ?? []))
      if (!data?.length || (total !== null && all.length >= total) || (total === null && data.length < BATCH)) break
    }
    return all
  }

  async function pullFacts(server: Server, { repo, number }: Target): Promise<{ facts: PullFacts; reviews: RawReview[] }> {
    const path = itemPath(repo, 'pulls', number)
    const [{ data: pull }, reviews] = await Promise.all([read<RawPull & { user?: RawUser }>(server, path), every<RawReview>(server, `${path}/reviews`)])
    const { data: status } = await read<{ statuses?: RawStatus[] | null }>(server, `${repoPath(repo)}/commits/${encodeURIComponent(pull.head.sha)}/status`, { limit: BATCH })
    return {
      reviews,
      facts: {
        head: pull.head.label || pull.head.ref,
        base: pull.base.label || pull.base.ref,
        sha: pull.head.sha,
        additions: pull.additions ?? 0,
        deletions: pull.deletions ?? 0,
        files: pull.changed_files ?? 0,
        mergeable: pull.mergeable,
        reviewers: reviewersOf(reviews, pull.requested_reviewers ?? [], pull.user?.login ?? ''),
        checks: (status.statuses ?? []).map(toCheck)
      }
    }
  }

  return {
    async list(server: Server, me: string, filters: Filters, page: number): Promise<TaskPage> {
      const login = (value: string | null) => (value === '@me' ? me : value)
      const { kind, repo } = filters
      const [author, assignee, reviewer, reviewedBy, mentions] = [filters.author, filters.assignee, filters.reviewer, filters.reviewedBy, filters.mentions].map(login)
      for (const other of [reviewer, reviewedBy]) if (other && other !== me) throw new Error('Gitea 只能依「我」篩選 Reviewer。請用 review-requested:@me 或 reviewed-by:@me。')
      if (mentions && mentions !== me && !repo) throw new Error('沒有指定 repo 時，只能用 mentions:@me。')
      // Only the search across repositories knows about reviews, and only one repository's list about other people.
      const across = !repo || Boolean(reviewer || reviewedBy)
      const params: Params = { type: kind, state: filters.state === 'merged' ? 'closed' : filters.state, q: filters.text, labels: filters.labels.join(','), created_by: author ?? undefined }
      const tests: ((task: Task) => boolean)[] = []
      if (across) {
        if (reviewer) params.review_requested = 'true'
        if (reviewedBy) params.reviewed = 'true'
        if (mentions) params.mentioned = 'true'
        if (assignee === me) params.assigned = 'true'
        else if (assignee) tests.push((task) => task.assignees.some((user) => user.login === assignee))
        if (repo) {
          params.owner = repo.split('/')[0]
          tests.push((task) => task.repo === repo)
        }
      } else {
        params.assigned_by = assignee ?? undefined
        params.mentioned_by = mentions ?? undefined
      }
      if (filters.state === 'merged') tests.push((task) => task.merged)
      if (kind === 'pulls' && filters.draft !== null) tests.push((task) => task.draft === filters.draft)

      const path = across ? '/repos/issues/search' : `${repoPath(repo!)}/issues`
      if (repo) repoPath(repo)
      if (tests.length === 0) {
        const { data, total } = await read<RawTask[] | null>(server, path, { ...params, limit: PAGE_SIZE, page })
        const items = (data ?? []).map((raw) => toTask(raw, repo))
        return { items, total: total ?? (page - 1) * PAGE_SIZE + items.length, pageSize: PAGE_SIZE, partial: false }
      }
      const kept: Task[] = []
      let partial = true
      let seen = 0
      for (let batch = 1; batch <= MAX_BATCHES; batch++) {
        const { data, total } = await read<RawTask[] | null>(server, path, { ...params, limit: BATCH, page: batch })
        const rows = data ?? []
        seen += rows.length
        kept.push(...rows.map((raw) => toTask(raw, repo)).filter((task) => tests.every((test) => test(task))))
        if (rows.length === 0 || (total !== null && seen >= total)) {
          partial = false
          break
        }
      }
      return { items: kept.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: kept.length, pageSize: PAGE_SIZE, partial }
    },

    pullFacts: async (server: Server, target: Target): Promise<PullFacts> => (await pullFacts(server, target)).facts,

    async detail(server: Server, kind: Kind, target: Target): Promise<TaskDetail> {
      const { repo, number } = target
      const base = itemPath(repo, 'issues', number)
      const [issue, comments, pull] = await Promise.all([read<RawTask>(server, base), read<RawNote[] | null>(server, `${base}/comments`), kind === 'pulls' ? pullFacts(server, target) : null])
      const remarks: Remark[] = (comments.data ?? []).map((raw) => ({ key: `c${raw.id}`, author: toUser(raw.user), at: Date.parse(raw.created_at), body: raw.body ?? '', verdict: null, place: null }))
      const reviews = (pull?.reviews ?? []).filter((review) => review.state !== 'REQUEST_REVIEW' && review.state !== 'PENDING')
      const notes = await Promise.all(
        reviews.filter((review) => review.comments_count).slice(-20).map((review) => read<RawNote[] | null>(server, `${itemPath(repo, 'pulls', number)}/reviews/${review.id}/comments`))
      )
      for (const review of reviews) {
        const verdict = VERDICTS[review.state] ?? null
        // A comment review without text only wraps the notes on lines, which are listed themselves.
        if (review.body || verdict !== 'commented') remarks.push({ key: `r${review.id}`, author: toUser(review.user), at: Date.parse(review.submitted_at), body: review.body ?? '', verdict, place: null })
      }
      for (const raw of notes.flatMap(({ data }) => data ?? [])) {
        const line = raw.position || raw.original_position
        remarks.push({ key: `n${raw.id}`, author: toUser(raw.user), at: Date.parse(raw.created_at), body: raw.body ?? '', verdict: null, place: raw.path ? `${raw.path}${line ? `:${line}` : ''}` : null })
      }
      remarks.sort((a, b) => a.at - b.at)
      let budget = MAX_THREAD
      const thread: Remark[] = []
      for (const remark of remarks.slice(-MAX_REMARKS).reverse()) {
        const body = clip(remark.body, 20_000)
        if ((budget -= body.length) < 0) break
        thread.unshift({ ...remark, body })
      }
      return { task: toTask(issue.data, repo), createdAt: Date.parse(issue.data.created_at ?? issue.data.updated_at), body: clip(issue.data.body, MAX_BODY), milestone: issue.data.milestone?.title ?? null, pull: pull?.facts ?? null, thread, hidden: remarks.length - thread.length }
    },

    async diff(server: Server, { repo, number }: Target): Promise<Diff> {
      const { text } = await call(transport, server, `${itemPath(repo, 'pulls', number)}.diff`)
      return { text: text.slice(0, MAX_DIFF), truncated: text.length > MAX_DIFF }
    },

    async repoFacts(server: Server, repo: string): Promise<RepoFacts> {
      const base = repoPath(repo)
      const owner = repo.split('/')[0]
      const none = () => [] as never[]
      const [{ data: info }, own, shared, people, reviewers] = await Promise.all([
        read<RawRepo>(server, base),
        every<Label>(server, `${base}/labels`),
        // Only organizations have shared labels, and a user's account answers 404.
        every<Label>(server, `/orgs/${owner}/labels`).catch(none),
        read<RawUser[] | null>(server, `${base}/assignees`).then(({ data }) => data ?? [], none),
        read<RawUser[] | null>(server, `${base}/reviewers`).then(({ data }) => data ?? [], none)
      ])
      const styles: [MergeStyle, boolean | undefined][] = [
        ['merge', info.allow_merge_commits],
        ['squash', info.allow_squash_merge],
        ['rebase', info.allow_rebase],
        ['rebase-merge', info.allow_rebase_explicit],
        ['fast-forward-only', info.allow_fast_forward_only_merge]
      ]
      const mergeStyles = styles.filter(([, allowed]) => allowed).map(([style]) => style)
      return {
        labels: toLabels([...own, ...shared]),
        people: people.map(toUser),
        reviewers: reviewers.map(toUser),
        mergeStyles,
        defaultStyle: mergeStyles.find((style) => style === info.default_merge_style) ?? mergeStyles[0] ?? 'merge',
        deleteBranch: info.default_delete_branch_after_merge === true,
        canWrite: info.permissions?.push === true
      }
    },

    /** Frames have no network, so pictures travel as data. Only this server's are fetched, without the token. */
    async avatar(server: Server, address: string): Promise<string | null> {
      const url = new URL(address, `${server.url}/`)
      if (url.origin !== new URL(server.url).origin) return null
      const { status, text } = await transport(url, '', { binary: true })
      if (status !== 200 || text.length > MAX_AVATAR) return null
      const type = text.startsWith('iVBOR') ? 'png' : text.startsWith('/9j/') ? 'jpeg' : text.startsWith('R0lG') ? 'gif' : text.startsWith('UklG') ? 'webp' : null
      return type && `data:image/${type};base64,${text}`
    },

    async boards(server: Server, repo: string): Promise<Board[]> {
      const all = await every<{ id: number; title: string; num_open_issues?: number; num_closed_issues?: number }>(server, `${repoPath(repo)}/projects`)
      return all.map((raw) => ({ id: raw.id, title: raw.title, open: raw.num_open_issues ?? 0, closed: raw.num_closed_issues ?? 0 }))
    },

    async board(server: Server, repo: string, id: number): Promise<Column[]> {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('編號不正確。')
      const base = `${repoPath(repo)}/projects/${id}/columns`
      const columns = await every<{ id: number; title: string; color?: string; sorting?: number }>(server, base)
      return Promise.all(
        columns
          .sort((a, b) => (a.sorting ?? 0) - (b.sorting ?? 0))
          .map(async (raw) => ({ id: raw.id, title: raw.title, color: raw.color ?? '', items: (await every<RawTask>(server, `${base}/${raw.id}/issues`, 100)).map((item) => toTask(item, repo)) }))
      )
    },

    async createIssue(server: Server, repo: string, issue: { title: string; body: string; labels: number[]; assignees: string[] }): Promise<Target> {
      if (!issue.title.trim()) throw new Error('請輸入標題。')
      const { text } = await write(server, 'POST', `${repoPath(repo)}/issues`, { ...issue, title: issue.title.trim() })
      return { repo, number: (JSON.parse(text) as { number: number }).number }
    },
    async comment(server: Server, { repo, number }: Target, body: string): Promise<void> {
      if (!body.trim()) throw new Error('請輸入 Comment。')
      await write(server, 'POST', `${itemPath(repo, 'issues', number)}/comments`, { body })
    },
    async setState(server: Server, kind: Kind, { repo, number }: Target, state: 'open' | 'closed'): Promise<void> {
      await write(server, 'PATCH', itemPath(repo, kind, number), { state })
    },
    async setLabels(server: Server, { repo, number }: Target, labels: number[]): Promise<void> {
      await write(server, 'PUT', `${itemPath(repo, 'issues', number)}/labels`, { labels })
    },
    async setAssignees(server: Server, { repo, number }: Target, assignees: string[]): Promise<void> {
      await write(server, 'PATCH', itemPath(repo, 'issues', number), { assignees: assignees.map(oneLogin) })
    },
    async setReviewers(server: Server, { repo, number }: Target, add: string[], remove: string[]): Promise<void> {
      const path = `${itemPath(repo, 'pulls', number)}/requested_reviewers`
      if (add.length > 0) await write(server, 'POST', path, { reviewers: add.map(oneLogin) })
      if (remove.length > 0) await write(server, 'DELETE', path, { reviewers: remove.map(oneLogin) })
    },
    async review(server: Server, { repo, number }: Target, event: ReviewEvent, body: string, sha: string): Promise<void> {
      if (event !== 'APPROVED' && !body.trim()) throw new Error('請輸入 Review 意見。')
      await write(server, 'POST', `${itemPath(repo, 'pulls', number)}/reviews`, { event, body, commit_id: sha })
    },
    /** `sha` makes Gitea refuse when someone pushed after the person looked. */
    async merge(server: Server, { repo, number }: Target, options: { style: MergeStyle; sha: string; deleteBranch: boolean; whenChecksSucceed: boolean }): Promise<void> {
      if (!options.sha) throw new Error('缺少最新的 commit，請重新整理。')
      await write(server, 'POST', `${itemPath(repo, 'pulls', number)}/merge`, {
        do: options.style,
        head_commit_id: options.sha,
        delete_branch_after_merge: options.deleteBranch,
        merge_when_checks_succeed: options.whenChecksSucceed
      })
    }
  }
}
