import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { zstdCompressSync } from 'node:zlib'
import { apply, WorkspaceStore } from '../index.js'

async function fixture(t, llm, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'errata-review-api-'))
  const dataFile = join(directory, 'state.json')
  const events = [
    { seq: 0, type: 'user/message', data: { content: [{ type: 'text', text: '总预算 1400' }] } },
    { seq: 1, type: 'tool/call', data: { callId: 'budget', name: 'calculate', arguments: '{"budget":1400,"unit":"person"}' } },
    { seq: 2, type: 'tool/result', data: { message: { source: { callId: 'budget' }, content: [{ type: 'text', text: '总价 9800' }] } } },
    { seq: 3, type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: '测试推理：把预算理解为每人 1400。' }, { type: 'text', text: '人均 1400，合计 9800' }] } } },
    { seq: 4, type: 'turn/end', data: { reason: { kind: 'completed' } } },
  ]
  for (const event of events) event.time = event.seq + 1
  const session = { id: 's', header: { cwd: '/example' }, snapshotEvents: () => events }
  const store = new WorkspaceStore(dataFile)
  await store.projectSession(session); await store.flush()
  const thread = (await store.threadsForSessions(['s']))[0]
  const workspace = (await store.list())[0]
  let handler
  const sessions = [session]
  apply({ llm, sessions: { list: () => sessions }, effect: fn => fn(), logger: { warn() {}, error() {} },
    inject(_deps, apply) { apply(this) }, systemPrompt: { context() {} }, on() {},
    webServer: { register(route) { if (route.path === '/errata/api') handler = route.handler; return () => {} } },
  }, { dataFile, autoProjection: false, ...(options.sessionsDir === true ? { sessionsDir: directory } : {}) })
  t.after(() => { clearTimeout(store.flushTimer); return rm(directory, { recursive: true, force: true }) })
  async function request(path, method = 'GET', data, host = 'localhost') {
    const req = Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))])
    Object.assign(req, { url: `/errata/api/reviews${path}`, method, headers: { host, 'content-type': 'application/json' } })
    let status, body
    await handler(req, { writeHead(code) { status = code }, end(value) { body = JSON.parse(value) } })
    return { status, body }
  }
  async function raw(path, method = 'GET', data, host = 'localhost') {
    const req = Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))])
    Object.assign(req, { url: `/errata/api${path}`, method, headers: { host, 'content-type': 'application/json' } })
    let status, body
    await handler(req, { writeHead(code) { status = code }, end(value) { body = JSON.parse(value) } })
    return { status, body }
  }
  return { dataFile, request, raw, events, thread, workspace, sessions, store, directory }
}

test('review API anchors evidence without changing original graph and rejects foreign quotes', async t => {
  const f = await fixture(t)
  const before = await readFile(f.dataFile, 'utf8')
  const path = `/source?threadId=${f.thread.id}&sourceSeq=3`
  const source = await f.request(path)
  assert.equal(source.status, 200)
  assert.equal(source.body.source.question, '总预算 1400')
  assert.equal(source.body.source.tools[0].callId, 'budget')
  const tool = await f.request(`${path}&callId=budget`)
  assert.match(tool.body.source.text, /unit/)
  assert.equal((await f.request(`${path}&callId=missing`)).status, 400)
  const input = { threadId: f.thread.id, sourceSeq: 3, quote: '合计 9800', category: 'requirement', scope: 'session', issue: '预算错误', reason: '原话总预算', expected: '不超预算', prevention: '先核对预算单位' }
  assert.equal((await f.request('', 'POST', { ...input, quote: '捏造文本' })).status, 400)
  const created = await f.request('', 'POST', input)
  assert.equal(created.status, 201)
  const item = created.body.review
  assert.equal((await f.request(`/${item.id}/prompt`, 'POST', { revision: 1, action: 'correction' })).status, 400)
  assert.equal((await f.request(`/${item.id}`, 'PATCH', { revision: 1, status: 'confirmed', enabled: true })).status, 200)
  const rules = await f.request(`/rules?workspaceId=${f.workspace.id}&sessionId=s`)
  assert.match(rules.body.text, /先核对预算单位/)
  assert.equal((await f.request(`/rules?workspaceId=${f.workspace.id}&sessionId=other`)).body.text, '')
  assert.equal((await f.request(`?workspaceId=${f.workspace.id}`, 'GET', undefined, 'evil.example')).status, 403)
  assert.equal(await readFile(f.dataFile, 'utf8'), before)
})

test('reasoning evidence is kept separate, validated against the correct source, and persisted immutably', async t => {
  const f = await fixture(t)
  const before = await readFile(f.dataFile, 'utf8')
  const path = `/source?threadId=${f.thread.id}&sourceSeq=3`
  const answer = (await f.request(path)).body.source
  const reasoning = (await f.request(`${path}&sourcePart=reasoning`)).body.source
  assert.equal(answer.hasReasoning, true)
  assert.doesNotMatch(answer.text, /测试推理/)
  assert.equal(reasoning.text, '测试推理：把预算理解为每人 1400。')
  assert.equal(reasoning.sourcePart, 'reasoning')
  assert.equal((await f.request(`${path}&sourcePart=reasoning&callId=budget`)).status, 400)
  assert.equal((await f.request(`${path}&sourcePart=secret`)).status, 400)
  const input = { threadId: f.thread.id, sourceSeq: 3, sourcePart: 'reasoning', category: 'reasoning', scope: 'session', quote: '把预算理解为每人 1400', issue: '预算含义错误', reason: '任务说的是总预算', expected: '先确认预算单位', prevention: '不得把总额当成人均' }
  assert.equal((await f.request('', 'POST', { ...input, quote: '合计 9800' })).status, 400)
  assert.equal((await f.request('', 'POST', { ...input, sourcePart: 'answer' })).status, 400)
  const created = await f.request('', 'POST', input)
  assert.equal(created.status, 201)
  const item = created.body.review
  assert.equal(item.sourcePart, 'reasoning')
  assert.equal(item.original, reasoning.text)
  const edited = await f.request(`/${item.id}`, 'PATCH', { revision: 1, sourcePart: 'answer', quote: '替换原文', status: 'confirmed' })
  assert.equal(edited.body.review.sourcePart, 'reasoning')
  assert.equal(edited.body.review.quote, input.quote)
  const prompt = await f.request(`/${item.id}/prompt`, 'POST', { revision: 2, action: 'correction' })
  assert.match(prompt.body.text, /"sourceType": "reasoning"/)
  const disk = JSON.parse(await readFile(`${f.dataFile}.reviews.json`, 'utf8'))
  assert.equal(disk.reviews[0].sourcePart, 'reasoning')
  assert.equal(await readFile(f.dataFile, 'utf8'), before)
  f.events[3].data.message.content.shift()
  assert.equal((await f.request(`${path}&sourcePart=reasoning`)).status, 400)
})

test('Chinese API derives source text on the host, caches generation and never accepts client-supplied replacements', async t => {
  let calls = 0, received
  const f = await fixture(t, { async prepareCall(config) { return { config, async *stream(options) {
    calls++; received = options
    yield { type: 'text-delta', index: 0, text: JSON.stringify({ summary: '模型把总预算误当成人均。', translation: '测试推理：把预算理解为每人 1400。' }) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } } } })
  f.events[3].data.message.source = { kind: 'model', provider: 'fixture', model: 'fixture' }
  const path = `/reasoning-zh?threadId=${f.thread.id}&sourceSeq=3`
  assert.equal((await f.request(path)).body.result, null)
  assert.equal(calls, 0)
  const input = { threadId: f.thread.id, sourceSeq: 3, text: '不能替换原文', provider: 'foreign' }
  const generated = await f.request('/reasoning-zh', 'POST', input)
  assert.equal(generated.status, 200)
  assert.equal(JSON.parse(received.messages[0].content[0].text).text, '测试推理：把预算理解为每人 1400。')
  assert.equal(received.provider, 'fixture')
  assert.equal((await f.request(path)).body.result.summary, '模型把总预算误当成人均。')
  assert.equal((await f.request('/reasoning-zh', 'POST', input)).status, 200)
  assert.equal(calls, 1)
  assert.equal((await f.request('/reasoning-zh')).status, 400)
  assert.equal((await f.request('/reasoning-zh', 'POST', { ...input, sourceSeq: 0 })).status, 400)
  assert.equal((await f.request('/reasoning-zh', 'POST', input, 'evil.example')).status, 403)
})

test('memory settings are persisted independently from rule confirmation and graph data', async t => {
  const f = await fixture(t)
  const before = await readFile(f.dataFile, 'utf8')
  assert.deepEqual((await f.request(`?workspaceId=${f.workspace.id}`)).body.memory, { enabled: false, available: true })
  assert.equal((await f.request('/memory', 'PATCH', { workspaceId: f.workspace.id, enabled: 'yes' })).status, 400)
  assert.equal((await f.request('/memory', 'PATCH', { workspaceId: f.workspace.id, enabled: true })).status, 200)
  assert.equal((await f.request(`?workspaceId=${f.workspace.id}`)).body.memory.enabled, true)
  const disk = JSON.parse(await readFile(`${f.dataFile}.reviews.json`, 'utf8'))
  assert.deepEqual(disk.memoryWorkspaces, [f.workspace.id])
  assert.equal(await readFile(f.dataFile, 'utf8'), before)
})

test('a pending or unrelated session cannot be recorded as a passing verification', async t => {
  const f = await fixture(t)
  const create = await f.request('', 'POST', { threadId: f.thread.id, sourceSeq: 3, quote: '合计 9800', category: 'requirement', scope: 'session', issue: '预算错误', reason: '用户限制', expected: '不超预算', prevention: '校验总额' })
  const item = create.body.review
  await f.request(`/${item.id}`, 'PATCH', { revision: 1, status: 'confirmed' })
  const later = []
  f.sessions.push({ id: 'test', header: { cwd: '/example' }, snapshotEvents: () => later })
  const run = await f.request(`/${item.id}/runs`, 'POST', { revision: 2, action: 'retest', sessionId: 'test', testQuestion: '总预算 1400' })
  assert.equal(run.status, 201)
  const check = { revision: 2, runId: run.body.run.id, sessionId: 'test', verdict: 'passed', note: '预算符合' }
  assert.equal((await f.request(`/${item.id}/checks`, 'POST', check)).status, 400)
  later.push({ seq: 0, type: 'user/message', data: { content: [{ type: 'text', text: '验证' }] } }, { seq: 1, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '合计 1300' }] } } }, { seq: 2, type: 'turn/end', data: { reason: { kind: 'completed' } } })
  const checked = await f.request(`/${item.id}/checks`, 'POST', check)
  assert.equal(checked.status, 201)
  assert.equal(checked.body.review.checks[0].answer, '合计 1300')
  assert.equal((await f.request(`/${item.id}/runs`, 'POST', { revision: 2, action: 'retest', sessionId: 'foreign' })).status, 404)
})

test('run results exclude inherited answers and stay bound to the first new completed turn', async t => {
  const f = await fixture(t)
  const created = await f.request('', 'POST', { threadId: f.thread.id, sourceSeq: 3, quote: '合计 9800', category: 'requirement', scope: 'session', issue: '预算错误', reason: '总预算', expected: '不超预算', prevention: '核验总额' })
  const id = created.body.review.id
  await f.request(`/${id}`, 'PATCH', { revision: 1, status: 'confirmed' })
  const started = await f.request(`/${id}/runs`, 'POST', { revision: 2, action: 'correction', sessionId: 's' })
  const path = `/result?reviewId=${id}&runId=${started.body.run.id}`
  assert.equal((await f.request(path)).body.pending, true)
  f.events.push({ seq: 5, type: 'user/message', data: {} }, { seq: 6, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '修正为 1300' }] } } }, { seq: 7, type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.equal((await f.request(path)).body.text, '修正为 1300')
  f.events.push({ seq: 8, type: 'user/message', data: {} }, { seq: 9, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '另一次结果' }] } } }, { seq: 10, type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.equal((await f.request(path)).body.text, '修正为 1300')
})

test('closed session logs yield retest results instead of staying pending', async t => {
  const f = await fixture(t, undefined, { sessionsDir: true })
  const created = await f.request('', 'POST', { threadId: f.thread.id, sourceSeq: 3, quote: '合计 9800', category: 'requirement', scope: 'session', issue: '预算错误', reason: '总预算', expected: '不超预算', prevention: '核验总额' })
  const id = created.body.review.id
  await f.request(`/${id}`, 'PATCH', { revision: 1, status: 'confirmed' })
  assert.equal((await f.raw(`/workspaces/${f.workspace.id}`, 'POST', { title: '复测', dshSessionId: 'closed-session' })).status, 201)

  // The retest session starts empty, so the run records afterSeq = -1.
  const started = await f.request(`/${id}/runs`, 'POST', { revision: 2, action: 'retest', sessionId: 'closed-session', testQuestion: '总预算 1400' })
  assert.equal(started.status, 201)
  const path = `/result?reviewId=${id}&runId=${started.body.run.id}`

  // After a DSH restart the session is closed: only its zstd log remains, and
  // the log reader returns normalized events (errataBody / errataEnd).
  f.sessions.length = 0
  const logDir = join(f.directory, 'workspace', 'closed-session')
  await mkdir(logDir, { recursive: true })
  const writeLog = events => writeFile(join(logDir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(events.map(event => JSON.stringify(event)).join('\n') + '\n')))
  await writeLog([
    { seq: 0, time: 1, type: 'user/message', data: { content: [{ type: 'text', text: '总预算 1400' }] } },
    { seq: 1, time: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '7 人合计 1300，未超预算' }] } } },
    { seq: 2, time: 3, type: 'turn/end', data: { reason: { kind: 'completed' } } },
  ])
  const result = await f.request(path)
  assert.equal(result.status, 200)
  assert.equal(result.body.pending, false)
  assert.equal(result.body.text, '7 人合计 1300，未超预算')
  assert.equal(result.body.sourceSeq, 1)

  // A cancelled turn is a terminal failure rather than an endless pending state.
  await new Promise(resolve => setTimeout(resolve, 20))
  await writeLog([
    { seq: 0, time: 1, type: 'user/message', data: { content: [{ type: 'text', text: '总预算 1400' }] } },
    { seq: 1, time: 2, type: 'turn/end', data: { reason: { kind: 'aborted' } } },
  ])
  const failed = await f.request(path)
  assert.equal(failed.status, 409)
})

test('import restores exported records as drafts, skips duplicates and is not active until confirmed', async t => {
  const f = await fixture(t)
  const exported = [
    { id: 'foreign-1', quote: '合计 9800', issue: '预算错误', reason: '总预算', expected: '不超预算', prevention: '核验总额', category: 'requirement', scope: 'session', status: 'confirmed', enabled: true, revision: 3, checks: [{ verdict: 'passed', ruleRevision: 3 }], runs: [{ id: 'r' }], threadId: 'missing-thread', sessionId: 'missing-session', sourceSeq: 3, question: '总预算 1400', original: '人均 1400，合计 9800' },
    { quote: '合计 9800', issue: '预算错误', reason: '总预算', expected: '不超预算', prevention: '核验总额', category: 'requirement', scope: 'session' },
  ]
  const imported = await f.request('/import', 'POST', { workspaceId: f.workspace.id, reviews: exported })
  assert.equal(imported.status, 200)
  assert.equal(imported.body.imported, 1)
  assert.equal(imported.body.skipped, 1)
  const item = (await f.request(`?workspaceId=${f.workspace.id}`)).body.reviews.find(entry => entry.imported)
  assert.equal(item.status, 'draft')
  assert.equal(item.enabled, false)
  assert.equal(item.revision, 1)
  assert.deepEqual(item.checks, [])
  assert.deepEqual(item.runs, [])
  assert.equal(item.prevention, '核验总额')
  const again = await f.request('/import', 'POST', { workspaceId: f.workspace.id, reviews: exported })
  assert.equal(again.body.imported, 0)
  assert.equal(again.body.skipped, 2)
  assert.equal((await f.request('/import', 'POST', { workspaceId: f.workspace.id, reviews: 'nope' })).status, 400)
  assert.equal((await f.request('/import', 'POST', { workspaceId: f.workspace.id, reviews: [{ category: 'requirement', scope: 'session', issue: '缺原文' }] })).status, 400)
  assert.equal((await f.request(`/rules?workspaceId=${f.workspace.id}&sessionId=missing-session`)).body.rules.length, 0)
  assert.equal((await f.request(`/${item.id}`, 'PATCH', { revision: 1, status: 'confirmed', enabled: true })).status, 200)
  assert.equal((await f.request(`/rules?workspaceId=${f.workspace.id}&sessionId=missing-session`)).body.rules.length, 1)
})

test('tool records can be explained through the same endpoint when called with a callId', async t => {
  let calls = 0, received
  const f = await fixture(t, { async prepareCall(config) { return { config, async *stream(options) {
    calls++; received = options
    yield { type: 'text-delta', index: 0, text: JSON.stringify({ summary: '调用 calculate 计算预算，返回总价 9800。', translation: 'calculate：{"budget":1400,"unit":"person"} → 总价 9800' }) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } } } })
  f.events[3].data.message.source = { kind: 'model', provider: 'fixture', model: 'fixture' }
  const path = `/reasoning-zh?threadId=${f.thread.id}&sourceSeq=3&callId=budget`
  assert.equal((await f.request(path)).body.result, null)
  assert.equal(calls, 0)
  const generated = await f.request('/reasoning-zh', 'POST', { threadId: f.thread.id, sourceSeq: 3, callId: 'budget' })
  assert.equal(generated.status, 200)
  const sent = JSON.parse(received.messages[0].content[0].text).text
  assert.match(sent, /calculate/)
  assert.match(sent, /总价 9800/)
  assert.match(received.system, /工具调用记录/)
  assert.equal((await f.request(path)).body.result.callId, 'budget')
  assert.equal((await f.request(path)).body.result.summary, '调用 calculate 计算预算，返回总价 9800。')
  assert.equal((await f.request('/reasoning-zh', 'POST', { threadId: f.thread.id, sourceSeq: 3, callId: 'budget' })).status, 200)
  assert.equal(calls, 1)
  // The reasoning explanation for the same message stays separate from the tool one.
  assert.equal((await f.request(`/reasoning-zh?threadId=${f.thread.id}&sourceSeq=3`)).body.result, null)
  assert.equal((await f.request('/reasoning-zh', 'POST', { threadId: f.thread.id, sourceSeq: 3, callId: 'missing' })).status, 400)
})
