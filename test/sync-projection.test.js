import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { WorkspaceStore } from '../index.js'

test('sessions first seen in the DSH list stay unprojected until their log is replayed', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'errata-sync-projection-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const store = new WorkspaceStore(join(directory, 'state.json'))
  await store.syncSessions([{ id: 'closed', title: '已关闭会话', cwd: '/work', blank: false }])
  await store.flush()
  const [summary] = await store.list()
  const graph = await store.get(summary.id)
  const thread = graph.threads.find(item => item.dshSessionId === 'closed')
  // Synced only: no projection marker yet, so repairStoredSessions will replay
  // the log instead of treating the empty thread as fully projected.
  assert.equal(thread.projectionVersion, null)
  assert.equal(thread.messages.length, 0)

  const events = [
    { seq: 0, time: 1, type: 'user/message', data: { content: [{ type: 'text', text: '历史问题' }] } },
    { seq: 1, time: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '历史回答' }] } } },
    { seq: 2, time: 3, type: 'turn/end', data: { reason: { kind: 'completed' } } },
  ]
  const reader = {
    async scan(sessionId, visit) {
      if (sessionId !== 'closed') return false
      for (const event of events) visit(event)
      return true
    },
  }
  await store.repairStoredSessions(reader)
  const repaired = (await store.get(summary.id)).threads.find(item => item.dshSessionId === 'closed')
  assert.equal(repaired.projectionVersion, 2)
  assert.deepEqual(repaired.messages.map(message => message.text), ['历史问题', '历史回答'])

  // Live projection still stamps new threads immediately.
  const live = { id: 'live', header: { cwd: '/work' }, inheritedEventCount: 0, snapshotEvents: () => [] }
  await store.projectEvents(live, [{ seq: 0, time: 1, type: 'user/message', data: { content: [{ type: 'text', text: '现场问题' }] } }])
  const liveThread = (await store.get(summary.id)).threads.find(item => item.dshSessionId === 'live')
  assert.equal(liveThread.projectionVersion, 2)
  clearTimeout(store.flushTimer)
  await store.flush()
})
