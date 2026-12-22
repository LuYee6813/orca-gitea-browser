// Orca's task page, for Gitea: in the sidebar panel, and in a tab of the main area.
// The file behind the tab only opens it: its content is ignored and never changed.
import type { Account, Board, Filters, Kind, PullFacts, Result, Task, TaskPage } from '../src/protocol'
import { type DetailPage, detailPage, type Tab } from './detail'
import { editAssignees, editReviewers, mergeMenu, newIssue, startAgent } from './dialogs'
import { btn, type Child, closePopover, el, icon, menu, picker, popover, toast } from './dom'
import { ask, avatar, avatars, checkSummary, copy, delta, factsOf, forget, fullTime, isPull, keyOf, labelChip, limiter, mergeSummary, openExternal, relativeTime, reviewSummary, stateBadge, stateIcon, toneOf } from './parts'
import { blank, formatQuery, pageNumbers, parseQuery, PEOPLE } from './query'
import { resolveSkin, type Skin, SKINS } from './skins'
import { css } from './style'

document.head.append(el('style', { textContent: css }))

const VIEW = 'tasks'
type Page = Kind | 'projects'
type View = { page: Page; repo: string | null; queries: Record<Kind, string>; board: number | null }
let view: View = { page: 'pulls', repo: null, queries: { pulls: 'is:pr is:open', issues: 'is:issue is:open' }, board: null }
let account: Account | null = null
let repos: string[] = []
let number = 1
let turn = 0
let open: DetailPage | null = null
/** Facts of pull requests, valid while the pull request has not been updated. */
const facts = new Map<string, Promise<Result<PullFacts>>>()
const queue = limiter(6)

const kindNow = (): Kind => (view.page === 'issues' ? 'issues' : 'pulls')
const filtersNow = (): Filters => {
  const filters = parseQuery(view.queries[kindNow()], kindNow())
  return { ...filters, repo: filters.repo ?? view.repo }
}

function save(next: Partial<View>): void {
  view = { ...view, ...next }
  void orca.storage.set(VIEW, view).catch(() => undefined)
}

function setQuery(query: string): void {
  save({ queries: { ...view.queries, [kindNow()]: query } })
  number = 1
  drawToolbar()
  void load()
}
/** Changes some filters and keeps the rest of the query. */
const setFilters = (next: Partial<Filters>) => setQuery(formatQuery({ ...parseQuery(view.queries[kindNow()], kindNow()), ...next }))

// ---- Look
const SKIN = 'skin'
let skin: Skin = 'orca'
const wear = () => (document.body.dataset.skin = resolveSkin(skin, document.documentElement.classList.contains('dark')))
const look = btn(null, {
  icon: 'palette', className: 'ghost square', label: '主題和帳號',
  onclick: () =>
    menu(look, [...SKINS.map(([id, text, image]) => ({
      text, icon: image, now: id === skin,
      run: () => {
        skin = id
        wear()
        void orca.storage.set(SKIN, id).catch(() => undefined)
      }
    })), null, { text: `中斷連線（${account?.login ?? ''}）`, icon: 'plug', danger: true, run: () => void disconnect() }])
})

// ---- Header band
const repoButton = btn('全部 repo', {
  icon: 'folder-git-2', after: 'chevron-down', className: 'outline repo', label: '選擇 repo',
  onclick: () =>
    picker(repoButton, {
      choices: [{ value: '', text: '全部 repo' }, ...repos.map((name) => ({ value: name, text: name }))],
      selected: [view.repo ?? ''],
      placeholder: '搜尋 repo',
      onpick: ([name]) => {
        save({ repo: name || null, board: null })
        number = 1
        drawToolbar()
        void load()
      }
    })
})
const external = btn(null, { icon: 'external-link', className: 'ghost square', label: '在瀏覽器開啟 Gitea', onclick: () => account && openExternal(view.repo ? `${account.url}/${view.repo}` : account.url) })
const refresh = btn(null, {
  icon: 'refresh-cw', className: 'ghost square', label: '重新整理',
  onclick: () => {
    facts.clear()
    forget()
    void load()
    void loadRepos()
  }
})
const create = btn('新增', {
  icon: 'plus', className: 'primary create', label: '新增 Issue',
  onclick: () =>
    newIssue(repos, view.repo, () => {
      if (view.page === 'issues') void load()
    })
})
const header = el('header', 'band header', el('h1', {}, '任務'), el('span', 'source', el('span', 'on', icon('tea', 16), 'Gitea')), repoButton, external, el('span', 'grow'), look, refresh, create)

// ---- Toolbar band
const tabs = (
  [['pulls', 'Pull requests', 'git-pull-request'], ['issues', 'Issues', 'circle-dot'], ['projects', 'Projects', 'list-checks']] as const
).map(([page, text, image]) => {
  const button = btn(text, {
    icon: image, className: 'tab',
    onclick: () => {
      save({ page })
      number = 1
      drawToolbar()
      void load()
    }
  })
  button.role = 'tab'
  return { page, button }
})
const badge = el('span', 'count')
const filterButton = btn('篩選條件', { icon: 'list-filter', className: 'outline', onclick: () => popover(filterButton, filterPanel(), { end: true, className: 'filters' }) })
filterButton.append(badge)
const search = el('input', { type: 'text', ariaLabel: '搜尋', placeholder: '搜尋', spellcheck: false })
const clear = btn(null, { icon: 'x', className: 'ghost square small', label: '清除', onclick: () => (setQuery(formatQuery({ ...blank(kindNow()), state: 'open' })), search.focus()) })
const searchBox = el('div', 'search', icon('search'), search, el('kbd', {}, 'Ctrl+F'), clear)
let typing = 0
search.addEventListener('input', (event) => {
  clearTimeout(typing)
  // An input method still composing has not produced words yet.
  if (!(event as InputEvent).isComposing) typing = window.setTimeout(typed, 300)
})
search.addEventListener('compositionend', () => (clearTimeout(typing), (typing = window.setTimeout(typed, 300))))
search.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.isComposing) clearTimeout(typing), typed()
})
function typed(): void {
  if (search.value.trim() !== view.queries[kindNow()]) setQuery(search.value.trim())
}
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'f' || !(event.ctrlKey || event.metaKey) || open || view.page === 'projects') return
  event.preventDefault()
  search.focus()
  search.select()
})
const toolbar = el('div', 'band toolbar', el('div', { className: 'tabs', role: 'tablist' }, ...tabs.map(({ button }) => button)), el('span', 'grow'), filterButton, searchBox)
const pills = el('div', 'pills')

const STATES: [Filters['state'], string][] = [['open', 'Open'], ['closed', 'Closed'], ['merged', 'Merged'], ['all', '任何']]
type Active = { text: string; drop: Partial<Filters> }
function activeFilters(filters: Filters): Active[] {
  const named: Record<keyof typeof PEOPLE, string> = { author: 'Author', assignee: 'Assignee', reviewer: 'Review requested', reviewedBy: 'Reviewed by', mentions: 'Mentions' }
  return [
    ...(filters.state !== 'open' ? [{ text: `狀態：${STATES.find(([state]) => state === filters.state)![1]}`, drop: { state: 'open' } as const }] : []),
    ...(filters.draft !== null ? [{ text: filters.draft ? '只看 Draft' : '不含 Draft', drop: { draft: null } }] : []),
    ...(Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]).filter((slot) => filters[slot]).map((slot) => ({ text: `${named[slot]}：${filters[slot] === '@me' ? '我' : filters[slot]}`, drop: { [slot]: null } })),
    ...filters.labels.map((label) => ({ text: `Label：${label}`, drop: { labels: filters.labels.filter((other) => other !== label) } }))
  ]
}

function filterPanel(): HTMLElement {
  const box = el('div', 'filter-panel')
  const people = el('datalist', { id: 'people' })
  let labels: string[] = []
  const draw = () => {
    const filters = parseQuery(view.queries[kindNow()], kindNow())
    const apply = (next: Partial<Filters>) => {
      setFilters(next)
      draw()
    }
    const chip = (text: string, on: boolean, next: Partial<Filters>) => {
      const button = btn(text, { className: 'choice', onclick: () => apply(next) })
      button.ariaPressed = String(on)
      return button
    }
    const group = (title: string, ...children: Child[]) => el('section', {}, el('h2', {}, title), el('div', 'choices', ...children))
    const nobody = { author: null, assignee: null, reviewer: null, reviewedBy: null, mentions: null }
    const who = (text: string, next: Partial<Filters>) => chip(text, Object.entries({ ...nobody, ...next }).every(([slot, value]) => filters[slot as keyof Filters] === value), { ...nobody, ...next })
    const person = (title: string, slot: 'author' | 'assignee') => {
      const input = el('input', { value: filters[slot] ?? '', placeholder: '使用者名稱或 @me', ariaLabel: title })
      input.setAttribute('list', 'people')
      input.addEventListener('change', () => apply({ [slot]: input.value.trim() || null }))
      return el('section', {}, el('h2', {}, title), input)
    }
    const pulls = view.page === 'pulls'
    const label = el('input', { placeholder: 'Label 名稱，按 Enter 加入', ariaLabel: 'Label' })
    label.addEventListener('change', () => label.value.trim() && apply({ labels: [...new Set([...filters.labels, label.value.trim()])] }))
    box.replaceChildren(
      group('狀態', ...STATES.filter(([state]) => pulls || state !== 'merged').map(([state, text]) => chip(text, filters.state === state, { state }))),
      group('快速篩選', who('所有人', {}), who('我建立的', { author: '@me' }), who('Assign 給我', { assignee: '@me' }), who('提到我', { mentions: '@me' }), ...(pulls ? [who('等我 Review', { reviewer: '@me' }), who('我 Review 過', { reviewedBy: '@me' })] : [])),
      ...(pulls ? [group('Draft', chip('任何', filters.draft === null, { draft: null }), chip('只看 Draft', filters.draft === true, { draft: true }), chip('不含 Draft', filters.draft === false, { draft: false }))] : []),
      el('div', 'two', person('Author', 'author'), person('Assignee', 'assignee')),
      el(
        'section', {}, el('h2', {}, 'Labels'),
        labels.length > 0
          ? el('div', 'choices scroll', ...labels.map((name) => chip(name, filters.labels.includes(name), { labels: filters.labels.includes(name) ? filters.labels.filter((other) => other !== name) : [...filters.labels, name] })))
          : label
      ),
      people,
      btn('清除全部', { className: 'ghost', onclick: () => apply({ ...blank(kindNow()), state: 'open' }) })
    )
  }
  draw()
  if (view.repo)
    void factsOf(view.repo).then((answer) => {
      if (!answer.ok || !box.isConnected) return
      labels = answer.value.labels.map(({ name }) => name)
      people.replaceChildren(...answer.value.people.map((user) => el('option', { value: user.login })))
      draw()
    })
  return box
}

function drawToolbar(): void {
  for (const { page, button } of tabs) button.ariaSelected = String(page === view.page)
  repoButton.querySelector('span')!.textContent = view.repo ?? '全部 repo'
  const projects = view.page === 'projects'
  filterButton.hidden = searchBox.hidden = projects
  const query = view.queries[kindNow()]
  if (search.value.trim() !== query) search.value = query
  const active = projects ? [] : activeFilters(parseQuery(query, kindNow()))
  badge.textContent = String(active.length)
  badge.hidden = active.length === 0
  pills.hidden = active.length === 0
  pills.replaceChildren(
    ...active.map(({ text, drop }) => btn(text, { after: 'x', className: 'pill', label: `移除 ${text}`, onclick: () => setFilters(drop) })),
    btn('清除全部', { className: 'ghost small', onclick: () => setQuery(formatQuery({ ...blank(kindNow()), state: 'open' })) })
  )
}

// ---- List
const notice = el('div', 'notice')
const list = el('div', 'list')
const pager = el('nav', { className: 'pager', ariaLabel: '分頁' })
const home = el('section', 'home', header, toolbar, pills, notice, list, pager)
const app = el('main', {}, home)

function factsFor(task: Task, wanted: () => boolean): Promise<Result<PullFacts> | null> {
  const key = `${keyOf(task)}@${task.updatedAt}`
  const known = facts.get(key)
  if (known) return known
  return queue(async () => {
    // The person moved on before this row's turn came.
    if (!wanted()) return null
    const answer = ask(orca.plugin.request('pullFacts', { repo: task.repo, number: task.number }))
    facts.set(key, answer)
    if (!(await answer).ok) facts.delete(key)
    return answer
  })
}

function show(task: Task, tab: Tab = 'talk'): void {
  closePopover()
  let dirty = false
  open?.close()
  open = detailPage(task, tab, {
    onchanged: () => {
      dirty = true
      facts.clear()
    },
    onback: () => {
      open?.close()
      open = null
      app.replaceChildren(home)
      list.scrollTop = at
      if (dirty) void load()
    }
  })
  const at = list.scrollTop
  app.replaceChildren(open.node)
}

function reload(): void {
  facts.clear()
  void load()
}

function row(task: Task, wanted: () => boolean): HTMLElement {
  const pull = isPull(task)
  const tone = toneOf(task)
  const second = el('span', 'second', el('span', 'author', avatar(task.author, 16), el('span', 'truncate', task.author.login)), task.draft && el('span', {}, 'Draft'))
  const size = el('span', 'delta')
  second.append(size, ...task.labels.slice(0, 3).map(labelChip), ...(task.labels.length > 3 ? [`+${task.labels.length - 3}`] : []))
  if (task.comments > 0) second.append(el('span', 'inline', icon('message-square', 12), String(task.comments)))
  const title = el('button', { type: 'button', className: 'title truncate', title: task.title, textContent: task.title })
  const more = btn(null, {
    icon: 'chevron-down', className: 'outline tiny square', label: '更多動作',
    onclick: () =>
      menu(more, [
        { text: '在瀏覽器開啟', icon: 'external-link', run: () => openExternal(task.url) },
        { text: '複製連結', icon: 'copy', run: () => void copy(task.url) }
      ])
  })
  const start = el('span', 'split', btn('開始', { after: 'arrow-right', className: 'outline tiny', onclick: () => void startAgent(task) }), more)
  const cells: Child[] = [
    el('span', 'cell id', el('span', `number tone-${tone}`, stateIcon(task), el('span', {}, `#${task.number}`))),
    el('span', 'cell name', el('span', 'first', title, tone === 'merged' || tone === 'closed' ? stateBadge(task) : null, view.repo ? null : el('span', { className: 'from truncate', title: task.repo }, task.repo)), second)
  ]
  const updated = el('span', { className: 'cell time', title: fullTime(task.updatedAt) }, relativeTime(task.updatedAt))
  if (pull) {
    const [reviewers, checks, merge] = ['', '', ''].map(() => el('span', 'cell', el('span', 'bone')))
    cells.push(reviewers, checks, merge, updated)
    void factsFor(task, wanted).then((answer) => {
      if (!answer) return
      if (!answer.ok) {
        for (const cell of [reviewers, checks, merge]) cell.replaceChildren(el('span', { className: 'muted', title: answer.error }, '—'))
        return
      }
      const known = answer.value
      size.append(icon('files', 12), ...delta(known))
      const review = reviewSummary(known.reviewers)
      const ask = btn(review.text, { className: `ghost flush ${review.tone}`, label: known.reviewers.map(({ user }) => user.login).join('、') || 'Request review', onclick: () => void editReviewers(ask, task, known, reload) })
      if (known.reviewers.length > 0) ask.prepend(avatars(known.reviewers.map(({ user }) => user), 18))
      reviewers.replaceChildren(ask)
      if (known.reviewers.length === 0) reviewers.classList.add('idle')
      const check = checkSummary(known.checks)
      checks.replaceChildren(btn(check.text, { icon: check.icon, className: `pill ${check.tone}`, onclick: () => show(task, 'checks') }))
      const state = mergeSummary(task, known)
      const button = btn(state.text, { icon: 'git-merge', after: state.ready ? 'chevron-down' : undefined, className: `pill ${state.tone}`, onclick: () => (state.ready ? void mergeMenu(button, task, known, reload, () => show(task)) : show(task)) })
      merge.replaceChildren(button)
    })
  } else {
    const people = btn(task.assignees.length > 0 ? null : 'Assign', { className: 'ghost flush muted', label: task.assignees.map(({ login }) => login).join('、') || 'Assign', onclick: () => void editAssignees(people, task, reload) })
    if (task.assignees.length > 0) people.append(avatars(task.assignees))
    cells.push(el('span', task.assignees.length > 0 ? 'cell' : 'cell idle', people), el('span', 'cell', stateBadge(task)), updated)
  }
  cells.push(el('span', 'cell action', start))
  // The title is a button for the keyboard; the rest of the row only makes a bigger target.
  return el('div', { className: 'row', onclick: () => show(task) }, ...cells)
}

const skeleton = () => Array.from({ length: 12 }, () => el('div', 'row', ...Array.from({ length: view.page === 'pulls' ? 7 : 6 }, (_, index) => el('span', index < 2 ? `cell ${['id', 'name'][index]}` : 'cell', el('span', 'bone')))))
const empty = (title: string, about: string) => el('div', 'empty', icon('inbox', 24), el('h2', {}, title), el('p', 'muted', about))

function problem(message: string): void {
  notice.replaceChildren(el('p', { className: 'alert bad', role: 'alert' }, icon('triangle-alert'), el('span', 'grow', message), btn('重試', { className: 'outline', onclick: () => void load() })))
}

function drawPager({ total, pageSize }: TaskPage): void {
  const last = Math.max(1, Math.ceil(total / pageSize))
  const go = (page: number) => () => {
    number = page
    list.scrollTop = 0
    void load()
  }
  pager.replaceChildren(
    el('span', 'muted', `共 ${total} 項`), el('span', 'grow'),
    ...(last < 2 ? [] : [
      btn('上一頁', { icon: 'chevron-left', className: 'ghost', disabled: number <= 1, onclick: go(number - 1) }),
      ...pageNumbers(number, last).map((page) => {
        if (page === null) return el('span', 'muted', '…')
        const button = btn(String(page), { className: `ghost page ${page === number ? 'on' : ''}`, onclick: go(page) })
        if (page === number) button.setAttribute('aria-current', 'page')
        return button
      }),
      btn('下一頁', { after: 'chevron-right', className: 'ghost', disabled: number >= last, onclick: go(number + 1) })
    ])
  )
}

async function load(): Promise<void> {
  const mine = ++turn
  const wanted = () => mine === turn
  refresh.classList.add('busy')
  notice.replaceChildren()
  list.className = `list ${view.page}`
  if (view.page === 'projects') await loadBoards(wanted)
  else {
    const names = view.page === 'pulls' ? ['ID', '標題 / 上下文', 'Reviewers', 'Checks', 'Merge', '已更新', ''] : ['ID', '標題 / 上下文', 'Assignees', '狀態', '已更新', '']
    const heading = el('div', 'row heading', ...names.map((name, index) => el('span', index < 2 ? `cell ${['id', 'name'][index]}` : 'cell', name)))
    list.replaceChildren(heading, ...skeleton())
    pager.replaceChildren()
    const answer = await ask(orca.plugin.request('tasks', { filters: filtersNow(), page: number }))
    if (!wanted()) return
    if (answer.ok) {
      const { items, partial } = answer.value
      list.replaceChildren(heading, ...items.map((task) => row(task, wanted)), ...(items.length === 0 ? [empty(view.page === 'pulls' ? '沒有符合的 PR' : '沒有符合的 Issue', '請調整篩選條件或搜尋文字。')] : []))
      if (partial) notice.replaceChildren(el('p', 'alert', icon('triangle-alert'), 'Gitea 不支援這個篩選組合，所以只檢查了最前面的 500 項。請選擇 repo 或縮小範圍。'))
      drawPager(answer.value)
    } else {
      list.replaceChildren(heading)
      problem(answer.error)
    }
  }
  if (wanted()) refresh.classList.remove('busy')
}

// ---- Project boards
async function loadBoards(wanted: () => boolean): Promise<void> {
  pager.replaceChildren()
  const { repo } = view
  if (!repo) return list.replaceChildren(empty('請先選擇 repo', 'Gitea 的 Project 屬於單一 repo。請在上方選擇一個。'))
  list.replaceChildren(el('p', 'muted pad', '載入 Project 中…'))
  const boards = await ask(orca.plugin.request('boards', { repo }))
  if (!wanted()) return
  if (!boards.ok) return list.replaceChildren(), problem(boards.error)
  if (boards.value.length === 0) return list.replaceChildren(empty('沒有 Project', '這個 repo 沒有 Open 的 Project。'))
  const chosen: Board = boards.value.find(({ id }) => id === view.board) ?? boards.value[0]
  const columns = await ask(orca.plugin.request('board', { repo, id: chosen.id }))
  if (!wanted()) return
  if (!columns.ok) return list.replaceChildren(), problem(columns.error)
  list.replaceChildren(
    el('div', 'boards', ...boards.value.map((board) => {
      const button = btn(board.title, { className: 'choice', onclick: () => (save({ board: board.id }), void load()) })
      button.ariaPressed = String(board.id === chosen.id)
      return button
    })),
    el('div', 'columns-view', ...columns.value.map((column) =>
      el('section', 'column', el('h2', {}, column.title, el('span', 'count', String(column.items.length))), ...column.items.map((task) =>
        el('div', { className: 'tile', onclick: () => show(task) }, el('button', { type: 'button', className: 'title', textContent: task.title }), el('span', 'second', el('span', `number tone-${toneOf(task)}`, stateIcon(task), `#${task.number}`), ...task.labels.slice(0, 3).map(labelChip), avatars(task.assignees, 18)))
      ))
    ))
  )
}

// ---- Account, shared with the sidebar panel
let signedInAs: string | null | undefined

async function loadRepos(): Promise<void> {
  const answer = await ask(orca.plugin.request('repos'))
  if (answer.ok) repos = answer.value
  else toast(answer.error, true)
}

function connectForm(failure: string): HTMLElement {
  const url = el('input', { placeholder: 'https://git.example.com', ariaLabel: '網址', spellcheck: false })
  const token = el('input', { type: 'password', placeholder: 'Access token', ariaLabel: 'Token', autocomplete: 'off' })
  const error = el('p', { className: 'error', role: 'alert' }, failure)
  const go = btn('連線', {
    icon: 'plug', className: 'primary',
    onclick: async () => {
      go.disabled = true
      error.textContent = ''
      const answer = await ask(orca.plugin.request('connect', { url: url.value, token: token.value }))
      go.disabled = false
      if (!answer.ok) return void (error.textContent = answer.error)
      await useAccount()
    }
  })
  const box = el('section', 'connect', el('h1', {}, '連線到 Gitea'), el('p', 'muted', 'token 存在 Orca 的加密儲存區。寫入功能需要 repository 和 issue 的寫入權限，以及 user 的讀取權限。'), url, token, error, go)
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && event.target !== go) go.click()
  })
  return box
}

async function disconnect(): Promise<void> {
  const answer = await ask(orca.plugin.request('disconnect'))
  if (!answer.ok) return toast(answer.error, true)
  await useAccount()
}

async function useAccount(): Promise<void> {
  const answer: Result<Account | null> = await ask(orca.plugin.request('account'))
  account = answer.ok ? answer.value : null
  const identity = account && `${account.login}@${account.url}`
  if (answer.ok && identity === signedInAs) return
  signedInAs = answer.ok ? identity : undefined
  open?.close()
  open = null
  facts.clear()
  forget()
  if (!account) {
    turn++
    document.body.replaceChildren(connectForm(answer.ok ? '' : answer.error))
    return
  }
  app.replaceChildren(home)
  document.body.replaceChildren(app)
  drawToolbar()
  void load()
  void loadRepos()
}

// Orca reports an editor that never asks for its document as broken.
void orca.document?.get().catch(() => undefined)

const saved = (await orca.storage.get(VIEW).catch(() => null)) as View | null
if (saved) view = { ...view, ...saved }
const worn = await orca.storage.get(SKIN).catch(() => null)
skin = SKINS.find(([id]) => id === worn)?.[0] ?? 'orca'
wear()
new MutationObserver(wear).observe(document.documentElement, { attributeFilter: ['class'] })
orca.storage.onDidChange(({ key }) => {
  if (key === 'account') void useAccount()
})
// Orca may have to start the worker first, which takes a moment.
drawToolbar()
list.className = `list ${view.page}`
if (view.page !== 'projects') list.replaceChildren(...skeleton())
document.body.replaceChildren(app)
await useAccount()
