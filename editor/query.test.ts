import { assert, test } from 'orca/testing'
import { parseDiff } from './diff'
import { parse } from './markdown'
import { blank, formatQuery, pageNumbers, parseQuery } from './query'

test('reads a query and writes the same one back', () => {
  const query = 'is:pr is:open draft:false author:@me review-requested:@me label:"needs work" label:bug repo:a/b crash on save'
  const filters = parseQuery(query, 'pulls')
  assert.deepEqual(filters, { ...blank('pulls'), state: 'open', draft: false, author: '@me', reviewer: '@me', labels: ['needs work', 'bug'], repo: 'a/b', text: 'crash on save' })
  assert.equal(formatQuery(filters), query)
})

test('searches for words it does not know, addresses included', () => {
  assert.equal(parseQuery('is:pr foo:bar https://e.test/x', 'pulls').text, 'foo:bar https://e.test/x')
  assert.equal(parseQuery('is:pr', 'issues').kind, 'issues')
})

test('offers the first, last and nearby pages', () => {
  assert.deepEqual(pageNumbers(5, 9), [1, null, 4, 5, 6, null, 9])
  assert.deepEqual(pageNumbers(1, 1), [1])
})

test('reads a diff, and does not take removed dashes for a header', () => {
  const files = parseDiff(
    ['diff --git a/x y.sql b/x y.sql', '--- a/x y.sql\t', '+++ b/x y.sql\t', '@@ -3,2 +3,2 @@ fn', ' keep', '--- old', '+++ new', '\\ No newline at end of file',
      'diff --git a/o.ts b/n.ts', 'rename from o.ts', 'rename to n.ts', 'diff --git a/p.png b/p.png', 'new file mode 100644', 'Binary files /dev/null and b/p.png differ', ''].join('\n')
  )
  assert.deepEqual(files.map(({ path, from, status, binary, additions, deletions }) => ({ path, from, status, binary, additions, deletions })), [
    { path: 'x y.sql', from: null, status: 'modified', binary: false, additions: 1, deletions: 1 },
    { path: 'n.ts', from: 'o.ts', status: 'renamed', binary: false, additions: 0, deletions: 0 },
    { path: 'p.png', from: null, status: 'added', binary: true, additions: 0, deletions: 0 }
  ])
  assert.deepEqual(files[0].lines.slice(1), [
    { kind: 'same', old: 3, new: 3, text: 'keep' },
    { kind: 'del', old: 4, new: null, text: '-- old' },
    { kind: 'add', old: null, new: 4, text: '++ new' }
  ])
})

test('reads a table', () => {
  const [table, after] = parse('| a | b |\n|---|:-:|\n| `x` | y \\| z |\n\nend')
  assert.ok(table.kind === 'table' && table.rows.length === 2)
  assert.deepEqual(table.kind === 'table' && table.rows[1][1], [{ kind: 'text', text: 'y | z' }])
  assert.equal(after.kind, 'paragraph')
})
