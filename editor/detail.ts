// The page one pull request or issue opens into.
import type { Diff, PullFacts, Result, Remark, Task, TaskDetail } from '../src/protocol'
import { type FileDiff, parseDiff } from './diff'
import { confirmState, editAssignees, editLabels, editReviewers, mergeMenu, startAgent, submitReview } from './dialogs'
import { btn, type Child, el, icon, menu, toast } from './dom'
import { ask, avatar, CHECK, checkSummary, copy, delta, fullTime, isPull, keyOf, labelChip, markdown, mergeSummary, openExternal, relativeTime, stateBadge, VERDICT } from './parts'

export type Tab = 'talk' | 'checks' | 'files'
/** What was typed but not sent, kept while the tab is open. */
const drafts = new Map<string, string>()
const MAX_LINES = 1_500

const time = (at: number) => el('span', { className: 'muted', title: fullTime(at) }, relativeTime(at))

function card(remark: Pick<Remark, 'author' | 'at' | 'body' | 'verdict' | 'place'>, empty: string): HTMLElement {
  const verdict = remark.verdict && VERDICT[remark.verdict]
  return el(
    'article', 'card',
    el('header', {}, avatar(remark.author, 20), el('strong', {}, remark.author.login), verdict && el('span', `verdict ${verdict.tone}`, icon(verdict.icon, 12), verdict.text), time(remark.at), remark.place && el('code', 'place truncate', remark.place)),
    remark.body ? markdown(remark.body) : empty ? el('p', 'muted', empty) : null
  )
}

function fileView(file: FileDiff, open: boolean): HTMLElement {
  const body = el('div', 'code')
  const draw = (limit: number) => {
    body.replaceChildren(
      ...file.lines.slice(0, limit).map((line) =>
        el('div', `line ${line.kind}`, el('span', 'no', String(line.old ?? '')), el('span', 'no', String(line.new ?? '')), el('span', 'mark', line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '), el('span', 'src', line.text || ' '))
      ),
      ...(file.lines.length > limit ? [btn(`顯示其餘 ${file.lines.length - limit} 行`, { className: 'ghost', onclick: () => draw(Infinity) })] : []),
      ...(file.lines.length === 0 ? [el('p', 'muted pad', file.binary ? '二進位檔案。' : '沒有文字變更。')] : [])
    )
  }
  const node = el('details', { className: 'file', open })
  node.append(
    el('summary', {}, icon('chevron-right', 14, 'turn'), el('code', 'grow truncate', file.from ? `${file.from} → ${file.path}` : file.path), file.status !== 'modified' && el('span', 'muted', { added: '新增', deleted: '刪除', renamed: '重新命名' }[file.status]), el('span', 'good', `+${file.additions}`), el('span', 'bad', `−${file.deletions}`)),
    body
  )
  const fill = () => node.open && body.childElementCount === 0 && draw(MAX_LINES)
  node.addEventListener('toggle', fill)
  fill()
  return node
}

export type DetailPage = { node: HTMLElement; close: () => void }

export function detailPage(start: Task, tab: Tab, { onback, onchanged }: { onback: () => void; onchanged: () => void }): DetailPage {
  let task = start
  let full: TaskDetail | null = null
  let diff: Result<Diff> | null = null
  let problem: string | null = null
  let turn = 0
  const pull = isPull(start)
  const place = { repo: start.repo, number: start.number }
  const kind = pull ? 'pulls' : 'issues'
  const top = el('div', 'band top')
  const head = el('div', 'detail-head')
  const tabs = el('div', { className: 'tabs band', role: 'tablist' })
  const body = el('div', 'detail-body')
  const node = el('section', 'detail', top, head, tabs, body)

  const changed = () => {
    onchanged()
    void load()
  }

  function drawHead(): void {
    const facts = full?.pull ?? null
    const more = btn(null, {
      icon: 'ellipsis', className: 'ghost square', label: '更多',
      onclick: () =>
        menu(more, [
          { text: '在瀏覽器開啟', icon: 'external-link', run: () => openExternal(task.url) },
          { text: '複製連結', icon: 'copy', run: () => void copy(task.url) },
          ...(task.merged ? [] : [null, task.state === 'open'
            ? { text: pull ? 'Close PR' : 'Close Issue', icon: 'circle-x', danger: true, run: () => confirmState(task, 'closed', changed) }
            : { text: pull ? 'Reopen PR' : 'Reopen Issue', icon: 'circle-dot', run: () => confirmState(task, 'open', changed) }])
        ])
    })
    top.replaceChildren(
      btn(pull ? 'Pull requests' : 'Issues', { icon: 'arrow-left', className: 'ghost', onclick: onback }),
      el('span', 'muted truncate grow', keyOf(task)),
      btn(null, { icon: 'refresh-cw', className: 'ghost square', label: '重新整理', onclick: () => void load() }),
      ...(facts && task.state === 'open' ? [btn('Review', { icon: 'message-square', className: 'outline', onclick: () => submitReview(task, facts, changed) })] : []),
      btn('開始', { after: 'arrow-right', className: 'primary', onclick: () => void startAgent(task) }),
      more
    )
    head.replaceChildren(
      el('h1', {}, task.title, el('span', 'muted', ` #${task.number}`)),
      el(
        'div', 'meta',
        stateBadge(task), avatar(task.author, 18), el('span', {}, task.author.login),
        ...(facts ? [el('code', { className: 'branch', title: facts.base }, facts.base), icon('arrow-left', 12, 'muted'), el('code', { className: 'branch', title: facts.head }, facts.head), ...delta(facts)] : []),
        el('span', 'muted', '更新於'), time(task.updatedAt)
      )
    )
    const checks = facts && checkSummary(facts.checks)
    const names: [Tab, string, string, string][] = pull
      ? [['talk', 'Conversation', 'message-square', ''], ['checks', 'Checks', 'list-checks', checks ? String(facts!.checks.length) : ''], ['files', 'Files changed', 'files', facts ? String(facts.files) : '']]
      : [['talk', 'Conversation', 'message-square', '']]
    tabs.replaceChildren(
      ...names.map(([id, text, image, count]) => {
        const button = btn(text, { icon: image, className: 'tab', onclick: () => show(id) })
        button.role = 'tab'
        button.ariaSelected = String(id === tab)
        if (count) button.append(el('span', `count ${id === 'checks' && checks?.tone === 'bad' ? 'bad' : ''}`, count))
        return button
      })
    )
  }

  function side(title: string, content: Child[], edit?: (anchor: HTMLElement) => void): HTMLElement {
    const pencil: HTMLButtonElement | null = edit ? btn(null, { icon: 'pencil', className: 'ghost square small', label: `編輯${title}`, onclick: () => edit(pencil!) }) : null
    return el('section', 'side', el('h2', {}, title, pencil), ...(content.length > 0 ? content : [el('p', 'muted', '無')]))
  }

  function mergeBox(facts: PullFacts): HTMLElement | null {
    if (task.state !== 'open') return null
    const state = mergeSummary(task, facts)
    const checks = checkSummary(facts.checks)
    const go = btn('Merge', { icon: 'git-merge', after: 'chevron-down', className: state.ready ? 'primary' : 'outline', disabled: !state.ready, onclick: () => void mergeMenu(go, task, facts, changed) })
    return el(
      'section', 'merge-box',
      el('p', checks.tone, icon(checks.icon), `Checks：${checks.text}`),
      el('p', state.tone, icon(state.ready ? 'circle-check' : 'triangle-alert'), state.ready ? '這個 branch 沒有 conflict，可以 merge。' : task.draft ? 'Draft 不能 merge。' : 'Gitea 回報目前無法 merge，可能有 conflict 或 Checks 還在執行。'),
      go
    )
  }

  function talk(detail: TaskDetail): HTMLElement {
    const text = el('textarea', { rows: 4, placeholder: 'Comment（支援 Markdown），Ctrl+Enter 送出', ariaLabel: 'Comment', value: drafts.get(keyOf(task)) ?? '' })
    text.addEventListener('input', () => drafts.set(keyOf(task), text.value))
    const send = btn('Comment', {
      className: 'primary',
      onclick: async () => {
        if (send.disabled || !text.value.trim()) return
        send.disabled = text.disabled = true
        const answer = await ask(orca.plugin.request('comment', { ...place, body: text.value }))
        send.disabled = text.disabled = false
        if (!answer.ok) return toast(answer.error, true)
        drafts.delete(keyOf(task))
        toast('已送出 Comment')
        changed()
      }
    })
    text.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send.click()
    })
    const facts = detail.pull
    return el(
      'div', 'columns',
      el(
        'div', 'talk',
        card({ author: task.author, at: detail.createdAt, body: detail.body, verdict: null, place: null }, '沒有說明。'),
        detail.hidden > 0 && el('p', 'muted', `較早的 ${detail.hidden} 則內容請在 Gitea 查看。`),
        ...detail.thread.map((remark) => card(remark, '')),
        facts && mergeBox(facts),
        el('div', 'composer', text, el('div', 'end', task.merged ? null : btn(task.state === 'open' ? 'Close' : 'Reopen', { className: 'outline', onclick: () => confirmState(task, task.state === 'open' ? 'closed' : 'open', changed) }), send))
      ),
      el(
        'aside', {},
        facts && side('Reviewers', facts.reviewers.map((entry) => el('div', 'person', avatar(entry.user), el('span', 'grow truncate', entry.user.login), el('span', { className: VERDICT[entry.verdict].tone, title: VERDICT[entry.verdict].text }, icon(VERDICT[entry.verdict].icon)))), (anchor) => void editReviewers(anchor, task, facts, changed)),
        side('Assignees', task.assignees.map((user) => el('div', 'person', avatar(user), el('span', 'grow truncate', user.login))), (anchor) => void editAssignees(anchor, task, changed)),
        side('Labels', task.labels.length > 0 ? [el('div', 'chips', ...task.labels.map(labelChip))] : [], (anchor) => void editLabels(anchor, task, changed)),
        side('Milestone', detail.milestone ? [el('p', {}, detail.milestone)] : []),
        facts && side('Checks', facts.checks.length > 0 ? [btn(checkSummary(facts.checks).text, { icon: checkSummary(facts.checks).icon, className: `ghost flush ${checkSummary(facts.checks).tone}`, onclick: () => show('checks') })] : [])
      )
    )
  }

  function checksView(facts: PullFacts): HTMLElement {
    if (facts.checks.length === 0) return el('div', 'empty', el('h2', {}, '沒有 Checks'), el('p', 'muted', '這個 commit 沒有回報任何狀態。'))
    return el(
      'div', 'checks',
      ...facts.checks.map((check) => {
        // Gitea Actions reports addresses without the server's name.
        const url = /^https?:/.test(check.url) ? check.url : check.url.startsWith('/') ? new URL(task.url).origin + check.url : ''
        const look = CHECK[check.state]
        return el('div', 'check-row', el('span', look.tone, icon(look.icon, 16)), el('span', 'grow', el('strong', {}, check.name), el('span', 'muted', check.description || look.text)), url && btn('詳細資料', { after: 'external-link', className: 'ghost', onclick: () => openExternal(url) }))
      })
    )
  }

  async function filesView(): Promise<void> {
    const mine = turn
    if (!diff) {
      body.replaceChildren(el('p', 'muted pad', '載入變更中…'))
      const answer = await ask(orca.plugin.request('diff', place))
      if (mine !== turn) return
      diff = answer
      if (tab !== 'files') return
    }
    if (!diff.ok) return failed(diff.error)
    const files = parseDiff(diff.value.text)
    body.replaceChildren(
      el(
        'div', 'files',
        diff.value.truncated && el('p', 'alert', icon('triangle-alert'), '變更過大，這裡只顯示前面的部分。', btn('在 Gitea 查看', { className: 'outline', onclick: () => openExternal(`${task.url}/files`) })),
        files.length === 0 && el('p', 'muted pad', '沒有變更。'),
        ...files.map((file, index) => fileView(file, index < 20 && file.lines.length < 600))
      )
    )
  }

  function failed(message: string): void {
    body.replaceChildren(el('p', { className: 'alert bad', role: 'alert' }, icon('triangle-alert'), el('span', 'grow', message), btn('重試', { className: 'outline', onclick: () => void load() })))
  }

  function draw(): void {
    drawHead()
    if (problem && !full) return failed(problem)
    if (!full) return body.replaceChildren(el('div', 'talk pad', ...Array.from({ length: 3 }, () => el('div', 'bone tall'))))
    if (tab === 'files' && full.pull) return void filesView()
    body.replaceChildren(tab === 'checks' && full.pull ? checksView(full.pull) : talk(full))
  }

  function show(next: Tab): void {
    tab = next
    draw()
    body.scrollTop = 0
  }

  async function load(): Promise<void> {
    const mine = ++turn
    const answer = await ask(orca.plugin.request('task', { kind, ...place }))
    if (mine !== turn) return
    diff = null
    problem = answer.ok ? null : answer.error
    if (answer.ok) {
      full = answer.value
      task = full.task
    } else if (full) toast(answer.error, true)
    const at = body.scrollTop
    draw()
    body.scrollTop = at
  }

  draw()
  void load()
  return { node, close: () => void turn++ }
}
