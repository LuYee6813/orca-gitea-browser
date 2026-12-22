// Holds the token and talks to Gitea. Panels have no network, so they ask here.
import type { OrcaWorkerApi } from 'orca/worker'
import { followButtonSetting } from './button'
import { createClient, httpsTransport, normalizeUrl, type Server, type Transport } from './gitea'
import { launch, places, type Run, runOrca } from './orca-cli'
import { openSoon } from './open'
import type { Account, Result } from './protocol'
import { createTasks } from './tasks'

const ACCOUNT = 'account'
const TOKEN = 'token'

async function settle<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await run() }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '發生未知錯誤。' }
  }
}

export function start(orca: OrcaWorkerApi, transport: Transport, run: Run): void {
  const gitea = createClient(transport)
  const tasks = createTasks(transport)
  const account = async () => (await orca.storage.get(ACCOUNT)) as Account | null

  async function server(): Promise<Server> {
    const [saved, token] = await Promise.all([account(), orca.secrets.get(TOKEN)])
    if (!saved || !token) throw new Error('尚未連線到 Gitea。')
    return { url: saved.url, token }
  }

  orca.panels.handle('account', () => settle(account))
  orca.panels.handle('connect', (input) =>
    settle(async () => {
      const candidate = { url: normalizeUrl(input.url), token: input.token.trim() }
      if (!/^[\x21-\x7e]+$/.test(candidate.token)) throw new Error('請輸入有效的 token。')
      const saved: Account = { url: candidate.url, login: await gitea.login(candidate) }
      // The old address must never be paired with the new token, or the other way around.
      await orca.storage.delete(ACCOUNT)
      await orca.secrets.set(TOKEN, candidate.token)
      await orca.storage.set(ACCOUNT, saved)
      return saved
    })
  )
  orca.panels.handle('disconnect', () =>
    settle(async () => {
      await orca.storage.delete(ACCOUNT)
      await orca.secrets.delete(TOKEN)
      return null
    })
  )
  orca.panels.handle('repos', () => settle(async () => gitea.repos(await server())))
  orca.panels.handle('list', (query) => settle(async () => gitea.list(await server(), query)))
  orca.panels.handle('detail', ({ kind, repo, number }) => settle(async () => gitea.detail(await server(), kind, repo, number)))

  // ---- The task page
  const done = async (work: Promise<void>) => (await work, null)
  orca.panels.handle('tasks', ({ filters, page }) => settle(async () => tasks.list(await server(), (await account())?.login ?? '', filters, page)))
  orca.panels.handle('task', ({ kind, ...target }) => settle(async () => tasks.detail(await server(), kind, target)))
  orca.panels.handle('pullFacts', (target) => settle(async () => tasks.pullFacts(await server(), target)))
  orca.panels.handle('diff', (target) => settle(async () => tasks.diff(await server(), target)))
  orca.panels.handle('repoFacts', ({ repo }) => settle(async () => tasks.repoFacts(await server(), repo)))
  orca.panels.handle('avatar', ({ url }) => settle(async () => tasks.avatar(await server(), url)))
  orca.panels.handle('boards', ({ repo }) => settle(async () => tasks.boards(await server(), repo)))
  orca.panels.handle('board', ({ repo, id }) => settle(async () => tasks.board(await server(), repo, id)))

  orca.panels.handle('createIssue', ({ repo, ...issue }) => settle(async () => tasks.createIssue(await server(), repo, issue)))
  orca.panels.handle('comment', ({ body, ...target }) => settle(async () => done(tasks.comment(await server(), target, body))))
  orca.panels.handle('setState', ({ kind, state, ...target }) => settle(async () => done(tasks.setState(await server(), kind, target, state))))
  orca.panels.handle('setLabels', ({ labels, ...target }) => settle(async () => done(tasks.setLabels(await server(), target, labels))))
  orca.panels.handle('setAssignees', ({ assignees, ...target }) => settle(async () => done(tasks.setAssignees(await server(), target, assignees))))
  orca.panels.handle('setReviewers', ({ add, remove, ...target }) => settle(async () => done(tasks.setReviewers(await server(), target, add, remove))))
  orca.panels.handle('review', ({ event, body, sha, ...target }) => settle(async () => done(tasks.review(await server(), target, event, body, sha))))
  orca.panels.handle('merge', ({ repo, number, ...options }) => settle(async () => done(tasks.merge(await server(), { repo, number }, options))))

  orca.commands.register('open', () => openSoon(orca, run))
  orca.panels.handle('places', () => settle(() => places(run)))
  orca.panels.handle('launch', (input) => settle(() => done(launch(run, input))))
}

export default function activate(orca: OrcaWorkerApi): void {
  start(orca, httpsTransport, runOrca)
  followButtonSetting(orca)
}
