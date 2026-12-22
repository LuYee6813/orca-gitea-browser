// Only what this plugin uses, so type-checking needs no packages.
declare module 'node:https' {
  type Incoming = {
    statusCode?: number
    headers: Record<string, string | string[] | undefined>
    setEncoding(encoding: 'utf8' | 'base64'): void
    on(event: 'data', listener: (chunk: string) => void): void
    on(event: 'end', listener: () => void): void
    on(event: 'error', listener: (error: Error) => void): void
  }
  type Outgoing = { on(event: 'error', listener: (error: Error) => void): void; destroy(error?: Error): void; end(body?: string): void }
  export class Agent {
    constructor(options: { ca?: string[]; keepAlive?: boolean })
  }
  export function request(url: URL, options: { method: string; agent: Agent; headers: Record<string, string>; signal: AbortSignal }, done: (response: Incoming) => void): Outgoing
}
declare module 'node:tls' {
  export function getCACertificates(type: 'default' | 'system'): string[]
}
declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: string[],
    options: { timeout: number; maxBuffer: number; windowsHide: boolean; cwd?: string },
    done: (error: (Error & { code?: string | number }) | null, stdout: string, stderr: string) => void
  ): void
}
declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function writeFileSync(path: string, data: string, options: { flag: 'wx' }): void
}
declare module 'node:path' {
  export function join(...parts: string[]): string
  export function dirname(path: string): string
}
declare module 'node:process' {
  export const env: Record<string, string | undefined>
  export const execPath: string
  export const platform: string
}
