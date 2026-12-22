// Gitea API client: the shared transport, and the reads of the sidebar panel.
import { Agent, request as open } from 'node:https'
import { getCACertificates } from 'node:tls'
import type { Detail, Item, Kind, Page, Query } from './protocol'

const TIMEOUT_MS = 15_000
const MAX_BYTES = 16 * 1024 * 1024
const PAGE_SIZE = 30
const REPO_PAGE_SIZE = 50
/** Orca draws at most 500 options in a Select; one of them is "all". */
const MAX_REPOS = 499
const MAX_COMMENTS = 20
/** Orca refuses a text over 16 KiB, and a character can take three bytes. */
const MAX_TEXT = 5_000

export type Server = { url: string; token: string }
export type Reply = { status: number; total: number | null; text: string }
/** `binary` answers carry base64 in `text`. An empty token sends none. */
export type Call = { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; binary?: boolean }
export type Transport = (url: URL, token: string, call?: Call) => Promise<Reply>

/** The address as a bare https base URL, or an error for the person who typed it. */
export function normalizeUrl(input: string): string {
  const text = input.trim()
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    throw new Error('網址格式不正確，例如 https://git.example.com')
  }
  if (url.protocol !== 'https:') throw new Error('網址必須使用 https://，否則 token 會以明文傳送。')
  if (url.username || url.password) throw new Error('網址不可包含帳號或密碼。')
  return url.origin + url.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/, '')
}

let agent: Agent | undefined
/** Node ignores the operating system's certificates by default, which is where a private CA lives. */
function trustingAgent(): Agent {
  agent ??= new Agent({ keepAlive: true, ca: [...getCACertificates('default'), ...getCACertificates('system')] })
  return agent
}

/** Never follows redirects: that could carry the token to another server. */
export const httpsTransport: Transport = (url, token, { method = 'GET', body, binary = false } = {}) =>
  new Promise((resolve, reject) => {
    const headers: Record<string, string> = { Accept: binary ? '*/*' : 'application/json' }
    if (token) headers.Authorization = `token ${token}`
    const payload = body === undefined ? undefined : JSON.stringify(body)
    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = String(new TextEncoder().encode(payload).length)
    }
    const request = open(url, { method, agent: trustingAgent(), headers, signal: AbortSignal.timeout(TIMEOUT_MS) }, (response) => {
      let text = ''
      response.setEncoding(binary ? 'base64' : 'utf8')
      response.on('error', reject)
      response.on('data', (chunk) => {
        text += chunk
        if (text.length > MAX_BYTES) request.destroy(new Error('回應過大'))
      })
      response.on('end', () => {
        const count = Number(response.headers['x-total-count'] ?? NaN)
        resolve({ status: response.statusCode ?? 0, total: Number.isFinite(count) ? count : null, text })
      })
    })
    request.on('error', reject)
    request.end(payload)
  })

/** Gitea explains most refusals in `message`. */
function reason(text: string): string {
  try {
    const { message } = JSON.parse(text) as { message?: unknown }
    return typeof message === 'string' ? message.slice(0, 300) : ''
  } catch {
    return ''
  }
}

export function statusMessage({ status, text }: Reply, writing = false): string {
  const said = reason(text)
  if (writing && status === 403) return `Gitea 拒絕寫入。請確認帳號有權限，而且 token 有 repository 和 issue 的寫入權限。${said && `（${said}）`}`
  if (status === 405) return `Gitea 目前不允許這個操作。${said && `（${said}）`}`
  if (status === 409) return `資料已經改變，請重新整理後再試。${said && `（${said}）`}`
  if (status === 422) return `Gitea 不接受這個內容。${said && `（${said}）`}`
  if (status === 401) return 'Gitea 拒絕了 token，可能已過期或被刪除。請重新連線。'
  if (status === 403) return `token 權限不足。${said && `（${said}）`}`
  if (status === 404) return '找不到資料，或帳號沒有權限查看。'
  if (status >= 300 && status < 400) return 'Gitea 要求轉址。請改用最終網址連線。'
  return `Gitea 回應 HTTP ${status}${said && `：${said}`}`
}

function networkMessage(error: unknown, host: string): string {
  const { code = '', name = '', message = '' } = error as { code?: string; name?: string; message?: string }
  if (name === 'AbortError' || name === 'TimeoutError') return `${host} 逾時沒有回應。`
  if (/CERT|UNABLE_TO|ERR_TLS/.test(code)) return `不信任 ${host} 的憑證（${code}）。請將 CA 匯入作業系統。`
  return `無法連線到 ${host}（${code || message}）。`
}

export type Params = Record<string, string | number | undefined>

export async function call(transport: Transport, server: Server, path: string, params: Params = {}, options: Call = {}): Promise<Reply> {
  const url = new URL(`${server.url}/api/v1${path}`)
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  let reply: Reply
  try {
    reply = await transport(url, server.token, options)
  } catch (error) {
    throw new Error(networkMessage(error, url.host))
  }
  const writing = (options.method ?? 'GET') !== 'GET'
  if (reply.status < 200 || reply.status > 299) throw new Error(statusMessage(reply, writing))
  return reply
}

export async function readJson<T>(transport: Transport, server: Server, path: string, params: Params = {}): Promise<{ data: T; total: number | null }> {
  const { text, total } = await call(transport, server, path, params)
  try {
    return { data: JSON.parse(text) as T, total }
  } catch {
    throw new Error(`${new URL(server.url).host} 的回應不是 JSON，請確認網址是 Gitea。`)
  }
}

export function createClient(transport: Transport) {
  const read = <T>(server: Server, path: string, params: Params = {}) => readJson<T>(transport, server, path, params)

  return {
    async login(server: Server): Promise<string> {
      const { data } = await read<{ login?: unknown }>(server, '/user')
      if (typeof data?.login !== 'string') throw new Error('這個網址不像 Gitea 伺服器。')
      return data.login
    },

    /** Most recently updated first. */
    async repos(server: Server): Promise<string[]> {
      const names: string[] = []
      for (let page = 1; names.length < MAX_REPOS; page++) {
        const { data } = await read<{ data?: { full_name: string }[] | null }>(server, '/repos/search', {
          sort: 'updated',
          order: 'desc',
          limit: REPO_PAGE_SIZE,
          page
        })
        const batch = data.data ?? []
        names.push(...batch.map((repo) => repo.full_name))
        // The server may cap pages below what was asked, so only an empty page ends the list.
        if (batch.length === 0) break
      }
      return [...new Set(names)].slice(0, MAX_REPOS)
    },

    async list(server: Server, query: Query): Promise<Page> {
      const path = query.repo ? `${repoPath(query.repo)}/issues` : '/repos/issues/search'
      const { data, total } = await read<RawIssue[] | null>(server, path, {
        type: query.kind,
        state: query.state,
        q: query.search.trim(),
        limit: PAGE_SIZE,
        page: query.page
      })
      const rows = data ?? []
      const more = total === null ? rows.length === PAGE_SIZE : query.page * PAGE_SIZE < total
      return { items: rows.map((raw) => toItem(raw, query.repo)), total, nextPage: more && rows.length > 0 ? query.page + 1 : null }
    },

    async detail(server: Server, kind: Kind, repo: string, number: number): Promise<Detail> {
      const base = itemPath(repo, 'issues', number)
      const [issue, comments, pull] = await Promise.all([
        read<RawIssue>(server, base),
        read<RawComment[] | null>(server, `${base}/comments`),
        kind === 'pulls' ? read<RawPull>(server, `${repoPath(repo)}/pulls/${number}`) : null
      ])
      const all = comments.data ?? []
      return {
        ...toItem(issue.data, repo),
        body: clip(issue.data.body),
        assignees: (issue.data.assignees ?? []).map((user) => user.login),
        milestone: issue.data.milestone?.title ?? null,
        branches: pull && { head: pull.data.head.label, base: pull.data.base.label, mergeable: pull.data.mergeable },
        thread: all.slice(-MAX_COMMENTS).map((raw) => ({
          id: raw.id,
          author: raw.user?.login ?? '未知',
          at: Date.parse(raw.created_at),
          body: clip(raw.body)
        })),
        hidden: Math.max(0, all.length - MAX_COMMENTS)
      }
    }
  }
}

type RawIssue = {
  number: number
  title: string
  body?: string | null
  state: string
  html_url: string
  user?: { login: string } | null
  labels?: { name: string }[] | null
  assignees?: { login: string }[] | null
  milestone?: { title: string } | null
  comments?: number
  updated_at: string
  repository?: { full_name: string } | null
  pull_request?: { merged?: boolean; draft?: boolean } | null
}
type RawComment = { id: number; body?: string | null; user?: { login: string } | null; created_at: string }
type RawPull = { head: { label: string }; base: { label: string }; mergeable: boolean }

export function repoPath(fullName: string): string {
  const parts = fullName.split('/')
  if (parts.length !== 2 || parts.some((part) => !/^[\w.-]+$/.test(part) || /^\.+$/.test(part))) throw new Error('repo 名稱不正確。')
  return `/repos/${parts.join('/')}`
}

export function itemPath(repo: string, kind: Kind, number: number): string {
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('編號不正確。')
  return `${repoPath(repo)}/${kind}/${number}`
}

const clip = (text?: string | null): string => (text && text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n\n…（內容過長，請在 Gitea 查看全文）` : (text ?? ''))

const toItem = (raw: RawIssue, repo: string | null): Item => ({
  repo: raw.repository?.full_name ?? repo ?? '',
  number: raw.number,
  title: raw.title,
  state: raw.state,
  draft: raw.pull_request?.draft === true,
  merged: raw.pull_request?.merged === true,
  author: raw.user?.login ?? '未知',
  // An organization and a repository can both have a label of the same name.
  labels: [...new Set((raw.labels ?? []).map((label) => label.name))],
  comments: raw.comments ?? 0,
  updatedAt: Date.parse(raw.updated_at),
  url: raw.html_url
})
