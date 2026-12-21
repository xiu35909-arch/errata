import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { ReviewStore } from '../reviews.js'

test('Chinese reading cache lives in its own file and legacy entries move over', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'errata-review-store-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, 'state.json.reviews.json')
  // 0.5.x layout: the cache sat inside the review file.
  await writeFile(file, JSON.stringify({ version: 1, reviews: [], reasoningChinese: [{ key: 'k1', result: { summary: '旧', translation: '旧译文' } }] }))
  const store = new ReviewStore(file)
  assert.equal((await store.reasoningChinese('k1'))?.result.summary, '旧')
  await store.setMemory('workspace-1', true)
  const main = JSON.parse(await readFile(file, 'utf8'))
  assert.equal('reasoningChinese' in main, false)
  assert.equal(main.memoryWorkspaces[0], 'workspace-1')
  const cache = JSON.parse(await readFile(`${file}.reasoning.json`, 'utf8'))
  assert.equal(cache.items[0].key, 'k1')
  assert.equal((await store.reasoningChinese('k1'))?.result.translation, '旧译文')

  await store.saveReasoningChinese({ key: 'k2', result: { summary: '新', translation: '新译文' } })
  assert.equal((await store.reasoningChinese('k2'))?.result.summary, '新')
  assert.deepEqual(JSON.parse(await readFile(`${file}.reasoning.json`, 'utf8')).items.map(item => item.key), ['k2', 'k1'])

  // A cache-only save does not rewrite the review file.
  const before = await readFile(file, 'utf8')
  await store.saveReasoningChinese({ key: 'k2', result: { summary: '新2', translation: '新译文2' } })
  assert.equal(await readFile(file, 'utf8'), before)
  assert.deepEqual(JSON.parse(await readFile(`${file}.reasoning.json`, 'utf8')).items.map(item => item.key), ['k2', 'k1'])
})
