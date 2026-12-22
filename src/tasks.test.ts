import { assert, mockHost, mountWorker, test } from 'orca/testing'
import type { Call, Reply, Transport } from './gitea'
import { launchArgs } from './orca-cli'
import type { Filters, Place } from './protocol'
import { reviewersOf } from './tasks'
import { start } from './worker'

const json = (value: unknown, total: number | null = null, status = 200): Reply => ({ status, total, text: JSON.stringify(value) })
const raw = (number: number, more: object = {}) => ({
  number, title: `T${number}`, state: 'open', html_url: `https://git.test/a/b/pulls/${number}`, updated_at: '2026-12-01T00:00:00Z',
  user: { login: 'ann' }, repository: { full_name: 'a/b' }, pull_request: { merged: false, draft: number % 2 === 0 }, ...more
})
const filters = (next: Partial<Filters>): Filters => ({
  kind: 'pulls', state: 'open', repo: null, text: '', draft: null, author: null, assignee: null, reviewer: null, reviewedBy: null, mentions: null, labels: [], ...next
})
const local: Place = { host: 'local', hostName: '本機', type: 'workspace', id: 'r::/x', name: 'x', path: '/x' }

async function setup(answer: (url: URL, call: Call) => Reply, run = async (_: string[]) => '{"ok":true,"result":{}}') {
  const seen: { path: string; method: string; body: unknown; token: string }[] = []
  const transport: Transport = async (url, token, call = {}) => {
    if (url.pathname.endsWith('/user')) return json({ login: 'ann' })
    seen.push({ path: url.pathname.replace('/api/v1', '') + url.search, method: call.method ?? 'GET', body: call.body, token })
    return answer(url, call)
  }
  const worker = await mountWorker({ default: (orca) => start(orca, transport, run) }, { host: mockHost() })
  await worker.request('connect', { url: 'https://git.test', token: 't' })
  return { worker, seen }
}

test('lets Gitea filter when it can', async () => {
  const { worker, seen } = await setup(() => json([raw(1)], 61))
  const one = await worker.request('tasks', { filters: filters({ repo: 'a/b', author: '@me', labels: ['x', 'y'] }), page: 2 })
  assert.ok(one.ok && one.value.total === 61 && !one.value.partial)
  assert.equal(seen[0].path, '/repos/a/b/issues?type=pulls&state=open&labels=x%2Cy&created_by=ann&limit=30&page=2')
  await worker.request('tasks', { filters: filters({ reviewer: '@me' }), page: 1 })
  assert.equal(seen[1].path, '/repos/issues/search?type=pulls&state=open&review_requested=true&limit=30&page=1')
  const other = await worker.request('tasks', { filters: filters({ reviewer: 'bob' }), page: 1 })
  assert.equal(other.ok, false)
})

test('filters here what Gitea cannot, and says when it stopped early', async () => {
  const rows = Array.from({ length: 50 }, (_, index) => raw(index + 1))
  const { worker, seen } = await setup((url) => json(url.searchParams.get('page') === '3' ? [] : rows, 100))
  const drafts = await worker.request('tasks', { filters: filters({ draft: true }), page: 2 })
  assert.ok(drafts.ok && drafts.value.total === 50 && drafts.value.items.length === 20 && !drafts.value.partial)
  assert.equal(seen.length, 2)
  const endless = await setup(() => json(rows, 9000))
  const some = await endless.worker.request('tasks', { filters: filters({ draft: true }), page: 1 })
  assert.ok(some.ok && some.value.partial)
  assert.equal(endless.seen.length, 10)
})

test('keeps the last verdict of each reviewer', () => {
  const review = (id: number, login: string, state: string, dismissed = false) => ({ id, state, dismissed, user: { login }, submitted_at: '' })
  const found = reviewersOf([review(3, 'bob', 'COMMENT'), review(1, 'bob', 'APPROVED'), review(2, 'cat', 'REQUEST_CHANGES', true), review(4, 'ann', 'COMMENT'), review(5, 'dan', 'APPROVED')], [{ login: 'dan' }], 'ann')
  assert.deepEqual(found.map(({ user, verdict }) => [user.login, verdict]), [['bob', 'approved'], ['dan', 'waiting']])
})

test('writes exactly what was asked', async () => {
  const { worker, seen } = await setup((_, call) => (call.method === 'POST' ? json({ number: 9 }, null, 201) : { status: 204, total: null, text: '' }))
  const at = { repo: 'a/b', number: 7 }
  assert.deepEqual(await worker.request('createIssue', { repo: 'a/b', title: ' T ', body: 'B', labels: [1], assignees: ['ann'] }), { ok: true, value: { repo: 'a/b', number: 9 } })
  await worker.request('comment', { ...at, body: 'hi' })
  await worker.request('setState', { ...at, kind: 'pulls', state: 'closed' })
  await worker.request('setLabels', { ...at, labels: [] })
  await worker.request('setAssignees', { ...at, assignees: [] })
  await worker.request('setReviewers', { ...at, add: ['bob'], remove: ['cat'] })
  await worker.request('review', { ...at, event: 'APPROVED', body: '', sha: 'abc' })
  await worker.request('merge', { ...at, style: 'squash', sha: 'abc', deleteBranch: true, whenChecksSucceed: false })
  assert.deepEqual(seen.map(({ method, path, body }) => [method, path, body]), [
    ['POST', '/repos/a/b/issues', { title: 'T', body: 'B', labels: [1], assignees: ['ann'] }],
    ['POST', '/repos/a/b/issues/7/comments', { body: 'hi' }],
    ['PATCH', '/repos/a/b/pulls/7', { state: 'closed' }],
    ['PUT', '/repos/a/b/issues/7/labels', { labels: [] }],
    ['PATCH', '/repos/a/b/issues/7', { assignees: [] }],
    ['POST', '/repos/a/b/pulls/7/requested_reviewers', { reviewers: ['bob'] }],
    ['DELETE', '/repos/a/b/pulls/7/requested_reviewers', { reviewers: ['cat'] }],
    ['POST', '/repos/a/b/pulls/7/reviews', { event: 'APPROVED', body: '', commit_id: 'abc' }],
    ['POST', '/repos/a/b/pulls/7/merge', { do: 'squash', head_commit_id: 'abc', delete_branch_after_merge: true, merge_when_checks_succeed: false }]
  ])
})

test('refuses bad writes before they leave, and explains a read-only token', async () => {
  const { worker, seen } = await setup(() => json({ message: 'token scope' }, null, 403))
  const at = { repo: 'a/b', number: 7 }
  assert.equal((await worker.request('comment', { ...at, body: ' ' })).ok, false)
  assert.equal((await worker.request('comment', { repo: '../b', number: 7, body: 'x' })).ok, false)
  assert.equal((await worker.request('merge', { ...at, style: 'merge', sha: '', deleteBranch: false, whenChecksSucceed: false })).ok, false)
  assert.equal((await worker.request('review', { ...at, event: 'REQUEST_CHANGES', body: '', sha: 'a' })).ok, false)
  assert.equal(seen.length, 0)
  const refused = await worker.request('comment', { ...at, body: 'x' })
  assert.ok(!refused.ok && refused.error.includes('寫入權限') && refused.error.includes('token scope'))
})

test('fetches pictures only from the server, without the token', async () => {
  const { worker, seen } = await setup(() => ({ status: 200, total: null, text: 'iVBORw0' }))
  assert.deepEqual(await worker.request('avatar', { url: 'https://git.test/avatars/1' }), { ok: true, value: 'data:image/png;base64,iVBORw0' })
  assert.equal(seen[0].token, '')
  assert.deepEqual(await worker.request('avatar', { url: 'https://other.test/avatars/1' }), { ok: true, value: null })
  assert.equal(seen.length, 1)
})

test('starts an agent without letting text become options', () => {
  const input = { place: local, agent: 'claude', prompt: '--focus\n"; rm', name: 'PR 7: ../é', url: 'https://git.test/a/b/pulls/7' }
  assert.deepEqual(launchArgs(input), ['agent', 'launch', '--environment', 'local', '--agent', 'claude', '--prompt', ' --focus\n"; rm', '--worktree', 'id:r::/x', '--focus'])
  assert.deepEqual(launchArgs({ ...input, place: { ...local, type: 'repo', id: 'r' } }).slice(8), ['--repo', 'id:r', '--name', 'pr-7', '--reference', input.url, '--activate'])
  assert.throws(() => launchArgs({ ...input, agent: '--x' }))
})

test('lists workspaces of this machine and its environments', async () => {
  const run = async (args: string[]) => {
    const result = args[0] === 'host' ? { hosts: [{ kind: 'local', name: 'this machine' }, { kind: 'ssh', name: 's' }, { kind: 'environment', name: 'k (WSL)' }] }
      : args[0] === 'worktree' ? { worktrees: args.includes('local') ? [] : [{ id: 'r::/p', displayName: 'P', path: '/p' }] }
        : { repos: [{ id: 'f', displayName: 'F', path: '/f', kind: 'folder' }, { id: 'g', displayName: 'G', path: '/g', kind: 'git' }] }
    return `noise\n${JSON.stringify({ ok: true, result })}`
  }
  const { worker } = await setup(() => json({}), run)
  const found = await worker.request('places')
  assert.ok(found.ok)
  assert.deepEqual(found.ok && found.value.map(({ host, type, id }) => [host, type, id]), [['local', 'repo', 'g'], ['k (WSL)', 'workspace', 'r::/p'], ['k (WSL)', 'repo', 'g']])
})
