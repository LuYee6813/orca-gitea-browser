import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { normalizeUrl, type Reply, type Transport } from './gitea'
import { start } from './worker'

const raw = (number: number) => ({
  number, title: `T${number}`, state: 'open', html_url: `https://git.test/a/b/pulls/${number}`, updated_at: '2026-12-01T00:00:00Z',
  user: { login: 'ann' }, labels: [{ name: 'bug' }, { name: 'bug' }], repository: { full_name: 'a/b' }, pull_request: { merged: false, draft: true }, body: 'x'.repeat(9000)
})
const json = (value: unknown, total: number | null = null, status = 200): Reply => ({ status, total, text: JSON.stringify(value) })

async function setup(answer: (url: URL) => Reply) {
  const seen: { url: string; token: string }[] = []
  const transport: Transport = async (url, token) => {
    seen.push({ url: url.href, token })
    return answer(url)
  }
  const host = mockHost()
  const worker = await mountWorker({ default: (orca) => start(orca, transport, async () => '{}') }, { host })
  return { host, worker, seen }
}

test('accepts only plain https addresses', () => {
  assert.equal(normalizeUrl(' git.test/gitea/api/v1/ '), 'https://git.test/gitea')
  assert.throws(() => normalizeUrl('http://git.test'))
  assert.throws(() => normalizeUrl('https://me:pw@git.test'))
})

test('saves the account only after the token worked, and keeps the token out of storage', async () => {
  let status = 401
  const { host, worker } = await setup(() => json({ login: 'ann' }, null, status))
  const input = { url: 'https://git.test', token: 'secret' }
  assert.equal((await worker.request('connect', input)).ok, false)
  assert.deepEqual(host.data().storage, {})
  status = 200
  assert.deepEqual(await worker.request('connect', input), { ok: true, value: { url: 'https://git.test', login: 'ann' } })
  assert.equal(JSON.stringify(host.data().storage).includes('secret'), false)
  await worker.request('disconnect')
  assert.deepEqual(host.data().storage, {})
  assert.equal((await worker.request('repos')).ok, false)
})

test('lists across repositories or in one, with paging', async () => {
  const { worker, seen } = await setup((url) => (url.pathname.endsWith('/user') ? json({ login: 'ann' }) : json([raw(1)], 31)))
  await worker.request('connect', { url: 'https://git.test', token: 't' })
  const all = await worker.request('list', { kind: 'pulls', state: 'open', repo: null, search: 'a&b', page: 1 })
  assert.ok(all.ok && all.value.nextPage === 2 && all.value.items[0].repo === 'a/b' && all.value.items[0].draft)
  assert.equal(seen[1].url, 'https://git.test/api/v1/repos/issues/search?type=pulls&state=open&q=a%26b&limit=30&page=1')
  const last = await worker.request('list', { kind: 'issues', state: 'all', repo: 'a/b', search: '', page: 2 })
  assert.ok(last.ok && last.value.nextPage === null)
  assert.ok(seen[2].url.startsWith('https://git.test/api/v1/repos/a/b/issues?type=issues&state=all'))
  assert.equal((await worker.request('list', { kind: 'issues', state: 'all', repo: '../x', search: '', page: 1 })).ok, false)
  assert.equal(seen.length, 3)
})

test('reads a pull request with its newest comments and clips long text', async () => {
  const comments = Array.from({ length: 25 }, (_, id) => ({ id, body: 'hi', user: null, created_at: '2026-12-01T00:00:00Z' }))
  const { worker } = await setup((url) => {
    if (url.pathname.endsWith('/user')) return json({ login: 'ann' })
    if (url.pathname.endsWith('/comments')) return json(comments)
    return url.pathname.includes('/pulls/') ? json({ head: { label: 'feat' }, base: { label: 'main' }, mergeable: false }) : json(raw(7))
  })
  await worker.request('connect', { url: 'https://git.test', token: 't' })
  const answer = await worker.request('detail', { kind: 'pulls', repo: 'a/b', number: 7 })
  assert.ok(answer.ok)
  if (!answer.ok) return
  assert.deepEqual(answer.value.branches, { head: 'feat', base: 'main', mergeable: false })
  assert.equal(answer.value.thread.length, 20)
  assert.equal(answer.value.thread[19].id, 24)
  assert.equal(answer.value.hidden, 5)
  assert.deepEqual(answer.value.labels, ['bug'])
  assert.ok(answer.value.body.length < 5100)
})
