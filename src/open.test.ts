import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { FILE, open, openBoard, PICK } from './open'

const home = { id: 'w::/home', kind: 'folder', name: 'Home', path: '/home', branch: null, hostId: 'local' }
const other = { ...home, id: 'o::/other', path: '/other' }

async function press(focused: string | null, wsl: { id: string; path: string; lastActivityAt: number }[]) {
  const context = focused && { workspaceId: focused, branch: '', displayName: '', terminals: [] }
  const host = mockHost({ results: { 'workspace.list': { workspaces: [other, home], truncated: false }, 'workspace.readContext': context, 'workspace.open': { opened: true }, 'editor.open': { opened: true } } })
  const made: string[] = []
  const ran: string[][] = []
  const files = { exists: (path: string) => path === '/home' || path === '/other', create: (path: string) => void made.push(path) }
  const run = async (args: string[]) => {
    ran.push(args)
    const result = args[0] === 'host' ? { hosts: [{ id: 'local', kind: 'local', name: 'x' }, { id: 'wsl:kali', kind: 'environment', name: 'kali (WSL)' }] } : args[0] === 'worktree' ? { worktrees: wsl } : { opened: true }
    return JSON.stringify({ ok: true, result })
  }
  const worker = await mountWorker({ default: (orca) => orca.commands.register('open', () => openBoard(orca, run, files)) }, { host })
  const said = await worker.command('open')
  assert.deepEqual(host.refusals, [])
  return { host, said, made: made.map((path) => path.replace(/\\/g, '/')), ran }
}

test('opens in the local workspace on screen', async () => {
  const { host, made, ran } = await press(home.id, [{ id: 'r::/p', path: '/p', lastActivityAt: 1 }])
  assert.deepEqual(made, [`/home/${FILE}`])
  assert.deepEqual(host.callsOf('editor.open'), [{ workspaceId: home.id, path: FILE }])
  assert.equal(ran.length, 0)
})

test('opens in the WSL workspace used last when no local one is on screen', async () => {
  const { host, said, made, ran } = await press(null, [{ id: 'r::/old', path: '/old', lastActivityAt: 1 }, { id: 'r::/a/b', path: '/a/b', lastActivityAt: 2 }])
  assert.equal(said, PICK)
  assert.deepEqual(made, [`//wsl.localhost/kali/a/b/${FILE}`])
  assert.deepEqual(ran[ran.length - 1], ['file', 'open', FILE, '--worktree', 'id:r::/a/b', '--environment', 'kali (WSL)', '--focus', '--json'])
  assert.equal(host.callsOf('editor.open').length, 0)
})

test('falls back to a local workspace without WSL', async () => {
  const { host } = await press(null, [])
  assert.deepEqual(host.callsOf('editor.open'), [{ workspaceId: other.id, path: FILE }])
})

test('opens the sidebar panel unless the setting says a tab', async () => {
  const ran: string[][] = []
  const run = async (args: string[]) => (ran.push(args), JSON.stringify({ ok: true, result: { plugins: [{ pluginKey: 'x.other' }, { pluginKey: 'me.gitea-browser' }] } }))
  const worker = await mountWorker({ default: (orca) => orca.commands.register('open', () => open(orca, run)) }, { host: mockHost() })
  await worker.command('open')
  assert.deepEqual(ran, [['plugin', 'list', '--json'], ['plugin', 'open', 'me.gitea-browser', '--panel', 'gitea', '--json']])
})
