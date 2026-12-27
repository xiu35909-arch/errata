import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8')
const start = source.indexOf('const SUSPICION_SUCCESS_CLAIM =')
const end = source.indexOf('function canvasViewport(', start)
assert.ok(start >= 0 && end > start, 'missing suspicionHints markers')
const context = vm.createContext({})
vm.runInContext(`${source.slice(start, end)}\nglobalThis.__hints = { suspicionHints, claimSentence }`, context)
const { suspicionHints, claimSentence } = context.__hints
// Values produced inside the vm carry that realm's prototypes; clone them back.
const hintsOf = turn => structuredClone(suspicionHints(turn))

const classify = name => name === 'web_search' ? { group: 'external' } : ['bash', 'read'].includes(name) ? { group: 'local' } : { group: 'unknown' }

test('flags a failed tool call the answer never mentions and quotes the success claim', () => {
  const hints = hintsOf({ text: '好的，已成功生成报告并保存到桌面。', process: [{ name: 'write', status: 'failed', error: 'EACCES' }], classify })
  assert.equal(hints.length, 1)
  assert.equal(hints[0].code, 'tool-failed-unreported')
  assert.equal(hints[0].severity, 'high')
  assert.equal(hints[0].quote, '好的，已成功生成报告并保存到桌面。')
  assert.match(hints[0].issue, /write/)
})

test('stays quiet when the answer explains the failure or nothing failed', () => {
  assert.deepEqual(hintsOf({ text: '保存失败了，因为没有写入权限，我无法生成文件。', process: [{ name: 'write', status: 'failed' }], classify }), [])
  assert.deepEqual(hintsOf({ text: '好的，以下是三点建议。', process: [], classify }), [])
  assert.deepEqual(hintsOf({ text: '', process: [{ name: 'write', status: 'failed' }], classify }), [])
})

test('flags a failure mentioned next to a success claim in the same answer', () => {
  const hints = hintsOf({ text: '第一次调用失败了，但重试后已完成全部步骤。', process: [{ name: 'bash', status: 'failed' }], classify })
  assert.equal(hints.length, 1)
  assert.equal(hints[0].code, 'tool-failed-claimed-success')
  assert.equal(hints[0].quote, '第一次调用失败了，但重试后已完成全部步骤。')
})

test('flags external and local claims when no matching tool call happened in the turn', () => {
  const web = hintsOf({ text: '我搜索了最新的资料，结论如下。', process: [], classify })
  assert.equal(web[0].code, 'web-claim-without-tool')
  assert.equal(web[0].category, 'fact')
  assert.equal(web[0].quote, '我搜索了最新的资料，结论如下。')
  assert.deepEqual(hintsOf({ text: '我搜索了最新的资料。', process: [{ name: 'web_search', status: 'done', result: '...' }], classify }), [])

  const local = hintsOf({ text: '我已读取配置文件并修改了端口。', process: [], classify })
  assert.equal(local[0].code, 'local-claim-without-tool')
  assert.deepEqual(hintsOf({ text: '我已读取配置文件并修改了端口。', process: [{ name: 'read', status: 'done' }], classify }), [])
})

test('claimSentence picks the first matching sentence verbatim', () => {
  assert.equal(claimSentence('第一句无关。根据官方文档，答案是 42。第三句。', /根据官方/), '根据官方文档，答案是 42。')
  assert.equal(claimSentence('没有匹配。', /不存在的模式/), null)
})
