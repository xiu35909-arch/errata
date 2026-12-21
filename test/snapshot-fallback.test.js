import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { collectLogEvents, WorkspaceStore } from '../index.js'

test('collectLogEvents gathers raw events from a scan and reports incomplete logs', async () => {
  const events = [{ seq: 0, type: 'user/message' }, { seq: 1, type: 'turn/end' }]
  const reader = { async scan(id, visit) { assert.equal(id, 's'); for (const event of events) visit(event); return true } }
  assert.deepEqual(await collectLogEvents(reader, 's'), events)
  assert.equal(await collectLogEvents({ async scan() { return false } }, 's'), null)
  assert.equal(await collectLogEvents({ async scan() { return null } }, 's'), null)
})

test('a session without snapshotEvents projects from pre-read log events', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'errata-snapshot-fallback-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const store = new WorkspaceStore(join(directory, 'state.json'))
  const events = [
    { seq: 0, time: 1, type: 'user/message', data: { content: [{ type: 'text', text: '问题' }] } },
    { seq: 1, time: 2, type: 'assistant/message', data: { turn: 1, step: 1, message: { content: [{ type: 'text', text: '回答' }] } } },
    { seq: 2, time: 3, type: 'turn/end', data: { reason: { kind: 'completed' } } },
  ]
  const session = { id: 'future-session', header: { cwd: '/work' }, inheritedEventCount: 0 }
  await store.projectSession(session, 0, 'DSH 任务', { events })
  const [summary] = await store.list()
  const thread = (await store.get(summary.id)).threads.find(item => item.dshSessionId === 'future-session')
  assert.equal(thread.projectionVersion, 2)
  assert.deepEqual(thread.messages.map(message => message.text), ['问题', '回答'])
  clearTimeout(store.flushTimer)
  await store.flush()
})
