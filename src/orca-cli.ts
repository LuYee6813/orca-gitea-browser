// Starts agents through Orca's own command line. The plugin API does not reach projects on a WSL host.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { env, execPath, platform } from 'node:process'
import type { Launch, Place } from './protocol'

/** Runs the Orca command with these arguments and resolves with what it printed. */
export type Run = (args: string[]) => Promise<string>

function command(): string {
  const name = platform === 'win32' ? 'orca.exe' : 'orca'
  const candidates = [join(dirname(execPath), 'resources', 'bin', name)]
  if (env.LOCALAPPDATA) candidates.push(join(env.LOCALAPPDATA, 'Programs', 'orca', 'resources', 'bin', name))
  return candidates.find((path) => existsSync(path)) ?? name
}

/** No shell takes part, so nothing in a title or a prompt can become a command. */
export const runOrca: Run = (args) =>
  new Promise((resolve, reject) => {
    execFile(command(), args, { timeout: 60_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, cwd: env.USERPROFILE ?? env.HOME }, (error, stdout) => {
      // A refusal is printed as JSON too, with the reason.
      if (error && !stdout.includes('{')) reject(new Error(error.code === 'ENOENT' ? '找不到 Orca 的命令列工具。' : 'Orca 命令列沒有完成。'))
      else resolve(stdout)
    })
  })

async function ask<T>(run: Run, args: string[]): Promise<T> {
  const text = await run([...args, '--json'])
  let answer: { ok?: boolean; result?: T; error?: { message?: string } }
  try {
    answer = JSON.parse(text.slice(text.indexOf('{')))
  } catch {
    throw new Error('看不懂 Orca 命令列的回應。')
  }
  if (!answer.ok) throw new Error(answer.error?.message ?? 'Orca 拒絕了這個要求。')
  return answer.result as T
}

type RawHost = { id?: string; name?: string; kind?: string }

export async function places(run: Run): Promise<Place[]> {
  const hosts = [{ host: 'local', hostName: '本機' }]
  const listed = await ask<{ hosts?: RawHost[] }>(run, ['host', 'list', '--include-wsl']).catch(() => ({ hosts: [] as RawHost[] }))
  for (const raw of listed.hosts ?? []) {
    if (raw.kind === 'environment' && raw.name) hosts.push({ host: raw.name, hostName: raw.name })
  }
  const found = await Promise.all(
    hosts.map(async (at) => {
      const [worktrees, repos] = await Promise.all([
        ask<{ worktrees?: { id: string; displayName: string; path: string; isArchived?: boolean }[] }>(run, ['worktree', 'list', '--environment', at.host]).catch(() => null),
        ask<{ repos?: { id: string; displayName: string; path: string; kind?: string }[] }>(run, ['repo', 'list', '--environment', at.host]).catch(() => null)
      ])
      return [
        ...(worktrees?.worktrees ?? []).filter((raw) => !raw.isArchived).map(({ id, displayName, path }): Place => ({ ...at, type: 'workspace', id, name: displayName, path })),
        ...(repos?.repos ?? []).filter((raw) => raw.kind !== 'folder').map(({ id, displayName, path }): Place => ({ ...at, type: 'repo', id, name: displayName, path }))
      ]
    })
  )
  return found.flat()
}

export function launchArgs({ place, agent, prompt, name, url }: Launch): string[] {
  if (!/^[a-z][a-z0-9-]*$/.test(agent)) throw new Error('agent 名稱不正確。')
  if (!prompt.trim()) throw new Error('請輸入給 agent 的指示。')
  if (prompt.length > 12_000) throw new Error('指示過長，請縮短到 12,000 字以內。')
  // A value that starts with a dash would read as an option.
  const text = prompt.trim().replace(/^-/, ' -')
  const common = ['--environment', place.host, '--agent', agent, '--prompt', text]
  if (place.type === 'workspace') return ['agent', 'launch', ...common, '--worktree', `id:${place.id}`, '--focus']
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'gitea'
  return ['worktree', 'create', ...common, '--repo', `id:${place.id}`, '--name', safe, '--reference', url, '--activate']
}

export async function launch(run: Run, input: Launch): Promise<void> {
  await ask(run, launchArgs(input))
}

export type WslWorkspace = { host: string; id: string; path: string; files: string }

/** The WSL workspace used last, with the network path this computer reaches its files by. */
export async function recentWsl(run: Run): Promise<WslWorkspace | null> {
  const { hosts = [] } = await ask<{ hosts?: RawHost[] }>(run, ['host', 'list', '--include-wsl'])
  const found = await Promise.all(
    hosts.map(async ({ id = '', name = '' }) => {
      const distro = /^wsl:([\w.-]+)$/.exec(id)?.[1]
      if (!distro) return []
      const { worktrees = [] } = await ask<{ worktrees?: { id: string; path: string; isArchived?: boolean; lastActivityAt?: number }[] }>(run, ['worktree', 'list', '--environment', name]).catch(() => ({ worktrees: [] }))
      return worktrees
        .filter((raw) => !raw.isArchived && raw.path.startsWith('/'))
        .map((raw) => ({ host: name, id: raw.id, path: raw.path, files: `\\\\wsl.localhost\\${distro}${raw.path.replace(/\//g, '\\')}`, at: raw.lastActivityAt ?? 0 }))
    })
  )
  const [latest] = found.flat().sort((a, b) => b.at - a.at)
  return latest ? { host: latest.host, id: latest.id, path: latest.path, files: latest.files } : null
}

export async function openInWsl(run: Run, { host, id }: WslWorkspace, file: string): Promise<void> {
  await ask(run, ['file', 'open', file, '--worktree', `id:${id}`, '--environment', host, '--focus'])
}

/** Shows the sidebar panel, whichever workspace is on screen. The publisher depends on where the plugin came from. */
export async function openPanel(run: Run): Promise<void> {
  const listed = await ask<{ plugins?: { pluginKey: string }[] }>(run, ['plugin', 'list'])
  const key = listed.plugins?.find(({ pluginKey }) => pluginKey.endsWith('.gitea-browser'))?.pluginKey
  if (!key) throw new Error('找不到這個外掛的側邊欄面板。')
  await ask(run, ['plugin', 'open', key, '--panel', 'gitea'])
}
