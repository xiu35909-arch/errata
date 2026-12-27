// Renaming the plugin from `dsh-synapse` to `dsh-errata` must not strand the
// data an earlier installation wrote: the host moves $DSH_HOME/synapse/ to
// $DSH_HOME/errata/ on first start, and the browser copies `dsh-synapse:`
// preferences to the `dsh-errata:` prefix once.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { migrateLegacyDataDir } from '../index.js'

const appSource = await readFile(new URL('../app.js', import.meta.url), 'utf8')
const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function fakeStorage(entries = []) {
  const map = new Map(entries)
  return {
    get length() { return map.size },
    key: index => [...map.keys()][index] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    dump: () => Object.fromEntries(map),
  }
}

test('host migrates $DSH_HOME/synapse to $DSH_HOME/errata on first start', async () => {
  const home = await mkdtemp(join(tmpdir(), 'errata-migrate-'))
  const legacy = join(home, 'synapse')
  await mkdir(legacy)
  await writeFile(join(legacy, 'workspaces.json'), '{"version":5,"workspaces":[]}')
  await writeFile(join(legacy, 'workspaces.json.reviews.json'), '{"reviews":[]}')

  const dataFile = join(home, 'errata', 'workspaces.json')
  assert.equal(migrateLegacyDataDir(dataFile), true)
  assert.equal(await readFile(dataFile, 'utf8'), '{"version":5,"workspaces":[]}')
  assert.equal(await readFile(`${dataFile}.reviews.json`, 'utf8'), '{"reviews":[]}')
  assert.equal(existsSync(legacy), false)
})

test('host migration leaves existing data alone and does nothing without legacy data', async () => {
  const home = await mkdtemp(join(tmpdir(), 'errata-migrate-'))
  const dataFile = join(home, 'errata', 'workspaces.json')
  // No legacy file: nothing happens, not even an empty target directory.
  assert.equal(migrateLegacyDataDir(dataFile), false)
  assert.equal(existsSync(join(home, 'errata')), false)

  // Both files present: the new file wins and the legacy one is untouched.
  await mkdir(join(home, 'errata'))
  await writeFile(dataFile, '{"current":true}')
  await mkdir(join(home, 'synapse'))
  await writeFile(join(home, 'synapse', 'workspaces.json'), '{"legacy":true}')
  assert.equal(migrateLegacyDataDir(dataFile), false)
  assert.equal(await readFile(dataFile, 'utf8'), '{"current":true}')
  assert.equal(await readFile(join(home, 'synapse', 'workspaces.json'), 'utf8'), '{"legacy":true}')
})

test('host migration moves into a pre-existing empty target directory', async () => {
  const home = await mkdtemp(join(tmpdir(), 'errata-migrate-'))
  await mkdir(join(home, 'errata'))
  await mkdir(join(home, 'synapse'))
  await writeFile(join(home, 'synapse', 'workspaces.json'), '{"legacy":true}')
  await writeFile(join(home, 'synapse', 'workspaces.json.reviews.json'), '{"reviews":[1]}')
  const dataFile = join(home, 'errata', 'workspaces.json')
  assert.equal(migrateLegacyDataDir(dataFile), true)
  assert.equal(await readFile(dataFile, 'utf8'), '{"legacy":true}')
  assert.equal(await readFile(`${dataFile}.reviews.json`, 'utf8'), '{"reviews":[1]}')
  assert.equal(existsSync(join(home, 'synapse')), false)
})

test('host migration copies into a non-empty target directory and removes the legacy copies', async () => {
  const home = await mkdtemp(join(tmpdir(), 'errata-migrate-'))
  await mkdir(join(home, 'errata'))
  await writeFile(join(home, 'errata', 'other.txt'), 'keep')
  await mkdir(join(home, 'synapse'))
  await writeFile(join(home, 'synapse', 'workspaces.json'), '{"legacy":true}')
  await writeFile(join(home, 'synapse', 'workspaces.json.reviews.json'), '{"reviews":[1]}')
  const dataFile = join(home, 'errata', 'workspaces.json')
  assert.equal(migrateLegacyDataDir(dataFile), true)
  assert.equal(await readFile(dataFile, 'utf8'), '{"legacy":true}')
  assert.equal(await readFile(`${dataFile}.reviews.json`, 'utf8'), '{"reviews":[1]}')
  assert.equal(await readFile(join(home, 'errata', 'other.txt'), 'utf8'), 'keep')
  // No partial temp files are left behind and the legacy directory is gone.
  assert.deepEqual((await readdir(join(home, 'errata'))).filter(name => name.includes('.migrating-')), [])
  assert.equal(existsSync(join(home, 'synapse')), false)
  // A second run is a no-op because the new file exists.
  assert.equal(migrateLegacyDataDir(dataFile), false)
})

test('app.js copies legacy dsh-synapse localStorage keys once without overwriting', () => {
  const start = appSource.indexOf('function migrateLegacyStorage() {')
  const call = appSource.indexOf('\nmigrateLegacyStorage()\n', start)
  assert.ok(start >= 0 && call > start, 'missing app.js migration markers')
  const code = `${appSource.slice(start, call)}\nmigrateLegacyStorage()`
  const storage = fakeStorage([
    ['dsh-synapse:preferences:v1', '{"theme":"dark"}'],
    ['dsh-synapse:card-positions:v3', '[{"id":"a"}]'],
    ['dsh-errata:card-positions:v3', '[{"id":"new"}]'],
    ['unrelated', 'keep'],
  ])
  vm.runInNewContext(code, { localStorage: storage })
  assert.deepEqual(storage.dump(), {
    'dsh-synapse:preferences:v1': '{"theme":"dark"}',
    'dsh-synapse:card-positions:v3': '[{"id":"a"}]',
    'dsh-errata:card-positions:v3': '[{"id":"new"}]',
    'dsh-errata:preferences:v1': '{"theme":"dark"}',
    unrelated: 'keep',
  })
})

test('client.js copies legacy dsh-synapse localStorage keys before the switch pill reads them', () => {
  const start = clientSource.indexOf('function migrateLegacyStorage(storage) {')
  const marker = 'migrateLegacyStorage(window.localStorage)'
  const call = clientSource.indexOf(marker, start)
  assert.ok(start >= 0 && call > start, 'missing client.js migration markers')
  const code = clientSource.slice(start, call + marker.length)
  const storage = fakeStorage([['dsh-synapse:switch-position:v1', '{"left":12,"top":34}']])
  vm.runInNewContext(code, { window: { localStorage: storage } })
  assert.equal(storage.getItem('dsh-errata:switch-position:v1'), '{"left":12,"top":34}')
})
