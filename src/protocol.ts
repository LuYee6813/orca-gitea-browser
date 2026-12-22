// The panel <-> worker contract, declared once for both sides.
export type Kind = 'pulls' | 'issues'
export type State = 'open' | 'closed' | 'all'
export type Account = { url: string; login: string }
export type Item = {
  repo: string
  number: number
  title: string
  state: string
  draft: boolean
  merged: boolean
  author: string
  labels: string[]
  comments: number
  updatedAt: number
  url: string
}
export type Page = { items: Item[]; total: number | null; nextPage: number | null }
export type Comment = { id: number; author: string; at: number; body: string }
export type Detail = Item & {
  body: string
  assignees: string[]
  milestone: string | null
  branches: { head: string; base: string; mergeable: boolean } | null
  thread: Comment[]
  /** Older comments that `thread` leaves out. */
  hidden: number
}
export type Query = { kind: Kind; state: State; repo: string | null; search: string; page: number }

// ---- The task page (main-area tab)
export type User = { login: string; name: string; avatar: string }
export type Label = { id: number; name: string; color: string }
/** `@me` stands for the connected account wherever a login goes. */
export type Filters = {
  kind: Kind
  state: State | 'merged'
  repo: string | null
  text: string
  draft: boolean | null
  author: string | null
  assignee: string | null
  /** Asked to review. */
  reviewer: string | null
  reviewedBy: string | null
  mentions: string | null
  labels: string[]
}
export type Task = Omit<Item, 'labels' | 'author'> & { author: User; labels: Label[]; assignees: User[] }
/** `partial`: Gitea cannot filter this way itself, and there was more than this plugin reads. */
export type TaskPage = { items: Task[]; total: number; pageSize: number; partial: boolean }
export type Verdict = 'approved' | 'changes' | 'commented' | 'waiting'
export type Reviewer = { user: User; verdict: Verdict; team: boolean }
export type CheckState = 'success' | 'failure' | 'pending' | 'skipped'
export type Check = { name: string; state: CheckState; description: string; url: string }
export type PullFacts = {
  head: string
  base: string
  sha: string
  additions: number
  deletions: number
  files: number
  mergeable: boolean
  reviewers: Reviewer[]
  checks: Check[]
}
export type MergeStyle = 'merge' | 'rebase' | 'rebase-merge' | 'squash' | 'fast-forward-only'
export type RepoFacts = {
  labels: Label[]
  people: User[]
  reviewers: User[]
  mergeStyles: MergeStyle[]
  defaultStyle: MergeStyle
  deleteBranch: boolean
  canWrite: boolean
}
export type Remark = { key: string; author: User; at: number; body: string; verdict: Verdict | null; place: string | null }
export type TaskDetail = { task: Task; createdAt: number; body: string; milestone: string | null; pull: PullFacts | null; thread: Remark[]; hidden: number }
export type Diff = { text: string; truncated: boolean }
export type Board = { id: number; title: string; open: number; closed: number }
export type Column = { id: number; title: string; color: string; items: Task[] }
export type Target = { repo: string; number: number }
export type ReviewEvent = 'APPROVED' | 'REQUEST_CHANGES' | 'COMMENT'
/** Somewhere Orca can start an agent: a workspace, or a repository that gets a new worktree. */
export type Place = { host: string; hostName: string; type: 'workspace' | 'repo'; id: string; name: string; path: string }
export type Launch = { place: Place; agent: string; prompt: string; name: string; url: string }

/** Failures travel as values, so their message reaches the panel unchanged. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

declare module 'orca' {
  interface PluginRequests {
    account: { output: Result<Account | null> }
    connect: { input: { url: string; token: string }; output: Result<Account> }
    disconnect: { output: Result<null> }
    repos: { output: Result<string[]> }
    list: { input: Query; output: Result<Page> }
    detail: { input: { kind: Kind; repo: string; number: number }; output: Result<Detail> }

    tasks: { input: { filters: Filters; page: number }; output: Result<TaskPage> }
    task: { input: Target & { kind: Kind }; output: Result<TaskDetail> }
    pullFacts: { input: Target; output: Result<PullFacts> }
    diff: { input: Target; output: Result<Diff> }
    repoFacts: { input: { repo: string }; output: Result<RepoFacts> }
    avatar: { input: { url: string }; output: Result<string | null> }
    boards: { input: { repo: string }; output: Result<Board[]> }
    board: { input: { repo: string; id: number }; output: Result<Column[]> }

    createIssue: { input: { repo: string; title: string; body: string; labels: number[]; assignees: string[] }; output: Result<Target> }
    comment: { input: Target & { body: string }; output: Result<null> }
    setState: { input: Target & { kind: Kind; state: 'open' | 'closed' }; output: Result<null> }
    setLabels: { input: Target & { labels: number[] }; output: Result<null> }
    setAssignees: { input: Target & { assignees: string[] }; output: Result<null> }
    setReviewers: { input: Target & { add: string[]; remove: string[] }; output: Result<null> }
    review: { input: Target & { event: ReviewEvent; body: string; sha: string }; output: Result<null> }
    merge: { input: Target & { style: MergeStyle; sha: string; deleteBranch: boolean; whenChecksSucceed: boolean }; output: Result<null> }

    places: { output: Result<Place[]> }
    launch: { input: Launch; output: Result<null> }
  }
}
