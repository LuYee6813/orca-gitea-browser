// The Markdown that issues use most, parsed to plain data. The view only ever sets text, never
// HTML, so nothing a comment contains can run.
export type Inline = { kind: 'text' | 'code' | 'bold'; text: string } | { kind: 'link'; text: string; url: string }
export type Block =
  | { kind: 'heading' | 'paragraph' | 'quote'; content: Inline[] }
  | { kind: 'item'; mark: string; depth: number; content: Inline[] }
  | { kind: 'code'; text: string }
  | { kind: 'table'; rows: Inline[][][] }
  | { kind: 'rule' }

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)|(https?:\/\/[^\s<>)]+)/g

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) out.push({ kind: 'text', text: text.slice(last, match.index) })
    const [whole, code, bold, label, target, bare] = match
    const url = target ?? bare
    if (code !== undefined) out.push({ kind: 'code', text: code })
    else if (bold !== undefined) out.push({ kind: 'bold', text: bold })
    else if (/^https?:\/\//i.test(url)) out.push({ kind: 'link', text: label || url, url })
    // Relative targets need the server's page, which "open in Gitea" shows.
    else out.push({ kind: 'text', text: label || whole })
    last = match.index + whole.length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

const cells = (line: string): Inline[][] =>
  line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => parseInline(cell.trim().replace(/\\\|/g, '|')))

export function parse(source: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', content: parseInline(paragraph.join('\n')) })
    paragraph = []
  }
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fence = /^\s*(```+|~~~+)/.exec(line)?.[1]
    if (fence) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !lines[i].trim().startsWith(fence)) code.push(lines[i])
      blocks.push({ kind: 'code', text: code.join('\n') })
      continue
    }
    // Bots mark their comments this way; Gitea hides them too.
    if (/^\s*<!--/.test(line)) {
      flush()
      while (i < lines.length && !lines[i].includes('-->')) i++
      continue
    }
    if (line.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '') && lines[i + 1].includes('|')) {
      flush()
      const rows = [cells(line)]
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]))
      i--
      blocks.push({ kind: 'table', rows })
      continue
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line)
    const item = /^(\s*)([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line)
    const quote = /^>\s?(.*)$/.exec(line)
    if (!line.trim()) flush()
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) flush(), blocks.push({ kind: 'rule' })
    else if (heading) flush(), blocks.push({ kind: 'heading', content: parseInline(heading[1]) })
    else if (quote) flush(), blocks.push({ kind: 'quote', content: parseInline(quote[1]) })
    else if (item) {
      flush()
      const mark = item[3] === undefined ? (/\d/.test(item[2]) ? item[2] : '•') : item[3] === ' ' ? '☐' : '☑'
      blocks.push({ kind: 'item', mark, depth: Math.min(4, Math.floor(item[1].replace(/\t/g, '  ').length / 2)), content: parseInline(item[4]) })
    } else paragraph.push(line)
  }
  flush()
  return blocks
}
