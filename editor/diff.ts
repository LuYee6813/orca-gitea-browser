// Reads a unified diff, as Gitea serves it, into files and numbered lines.
export type Line = { kind: 'add' | 'del' | 'same' | 'hunk'; old: number | null; new: number | null; text: string }
export type FileDiff = { path: string; from: string | null; status: 'added' | 'deleted' | 'renamed' | 'modified'; binary: boolean; additions: number; deletions: number; lines: Line[] }

const unquote = (path: string) => path.replace(/^"(.*)"$/, '$1').replace(/^[ab]\//, '')

export function parseDiff(text: string): FileDiff[] {
  const files: FileDiff[] = []
  let file: FileDiff | undefined
  let [before, after, oldLeft, newLeft] = [0, 0, 0, 0]
  for (const row of text.split('\n')) {
    // Inside a hunk its counts decide, so a removed line that reads "-- x" is not taken for a header.
    if (file && (oldLeft > 0 || newLeft > 0) && !row.startsWith('\\')) {
      const mark = row[0] ?? ' '
      const body = row.slice(1)
      if (mark === '+') file.additions++, newLeft--, file.lines.push({ kind: 'add', old: null, new: after++, text: body })
      else if (mark === '-') file.deletions++, oldLeft--, file.lines.push({ kind: 'del', old: before++, new: null, text: body })
      else oldLeft--, newLeft--, file.lines.push({ kind: 'same', old: before++, new: after++, text: body })
      continue
    }
    const start = /^diff --git (.+)$/.exec(row)
    if (start) {
      // Both names are the same length unless the file was renamed, which has its own lines below.
      const names = start[1]
      file = { path: unquote(names.slice(Math.floor(names.length / 2) + 1)), from: null, status: 'modified', binary: false, additions: 0, deletions: 0, lines: [] }
      files.push(file)
      continue
    }
    if (!file) continue
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(row)
    if (hunk) {
      before = Number(hunk[1])
      oldLeft = Number(hunk[2] ?? 1)
      after = Number(hunk[3])
      newLeft = Number(hunk[4] ?? 1)
      file.lines.push({ kind: 'hunk', old: null, new: null, text: row })
    } else if (row.startsWith('new file')) file.status = 'added'
    else if (row.startsWith('deleted file')) file.status = 'deleted'
    else if (row.startsWith('rename from ')) (file.status = 'renamed'), (file.from = unquote(row.slice(12)))
    else if (row.startsWith('rename to ')) file.path = unquote(row.slice(10))
    else if (row.startsWith('+++ ') && row !== '+++ /dev/null') file.path = unquote(row.slice(4).replace(/\t$/, ''))
    else if (row.startsWith('Binary files') || row.startsWith('GIT binary patch')) file.binary = true
  }
  return files
}
