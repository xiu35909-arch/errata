import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { apply, isTrustedApiRequest } from '../index.js'

test('api trust: loopback authorities pass, foreign hosts and cross-site requests fail', () => {
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080' }), true)
  assert.equal(isTrustedApiRequest({ host: '127.0.0.1:3080' }), true)
  assert.equal(isTrustedApiRequest({ host: '127.4.5.6:3080' }), true)
  assert.equal(isTrustedApiRequest({ host: '[::1]:3080' }), true)
  assert.equal(isTrustedApiRequest({ host: 'evil.example:3080' }), false)
  assert.equal(isTrustedApiRequest({}), false)

  // trustedHosts: a full host:port authority matches only that port; a bare
  // hostname matches any port of that host.
  assert.equal(isTrustedApiRequest({ host: 'box.lan:3080' }, ['box.lan:3080']), true)
  assert.equal(isTrustedApiRequest({ host: 'box.lan:9999' }, ['box.lan:3080']), false)
  assert.equal(isTrustedApiRequest({ host: 'box.lan:9999' }, ['box.lan']), true)

  // Same-origin browser requests pass; cross-site markers and mismatched
  // origins (including the literal "null" origin) are rejected.
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', origin: 'http://localhost:3080', 'sec-fetch-site': 'same-origin' }), true)
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', 'sec-fetch-site': 'cross-site' }), false)
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', origin: 'http://evil.example' }), false)
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', origin: 'null' }), false)
})

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'errata-api-trust-'))
  // Seed the store file so the mounted WorkspaceStore does not kick off an
  // asynchronous first save that could outlive the test's cleanup.
  await writeFile(join(directory, 'state.json'), JSON.stringify({ version: 5, hiddenSessionIds: [], workspaces: [] }))
  let handler
  apply({
    logger: { warn() {}, error() {} },
    sessions: { list: () => [] },
    effect: effect => effect(),
    webServer: { register(route) { if (route.path === '/errata/api') handler = route.handler; return () => {} } },
  }, { dataFile: join(directory, 'state.json'), autoProjection: false, trustedHosts: ['box.lan:3080', 'bare.lan'] })
  const server = createServer((req, res) => { void handler(req, res) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  t.after(async () => {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  const get = (path, headers = {}) => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method: 'GET', headers: { host: `127.0.0.1:${port}`, ...headers } }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }))
    })
    req.on('error', reject)
    req.end()
  })
  return { get, port }
}

test('cross-site and foreign-origin requests are rejected before reaching the API', async t => {
  const f = await fixture(t)
  const local = await f.get('/errata/api/info')
  assert.equal(local.status, 200)
  assert.equal(local.body.name, 'dsh-errata')

  assert.equal((await f.get('/errata/api/info', { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await f.get('/errata/api/info', { origin: 'http://evil.example' })).status, 403)
  assert.equal((await f.get('/errata/api/info', { origin: 'http://127.0.0.1:1' })).status, 403)
  assert.equal((await f.get('/errata/api/info', { origin: `http://127.0.0.1:${f.port}`, 'sec-fetch-site': 'same-origin' })).status, 200)

  assert.equal((await f.get('/errata/api/info', { host: `evil.example:${f.port}` })).status, 403)
  assert.equal((await f.get('/errata/api/info', { host: 'box.lan:3080' })).status, 200)
  assert.equal((await f.get('/errata/api/info', { host: 'box.lan:9999' })).status, 403)
  assert.equal((await f.get('/errata/api/info', { host: 'bare.lan:1234' })).status, 200)
})

test('api trust: default ports normalize under the origin scheme and bad entries fail load', async t => {
  assert.equal(isTrustedApiRequest({ host: 'localhost:80', origin: 'http://localhost' }), true)
  assert.equal(isTrustedApiRequest({ host: 'localhost:443', origin: 'https://localhost' }), true)
  assert.equal(isTrustedApiRequest({ host: 'localhost:443', origin: 'http://localhost' }), false)
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', origin: '' }), false)
  assert.equal(isTrustedApiRequest({ host: 'localhost:3080', origin: 'dsh-app://app' }), false)

  const directory = await mkdtemp(join(tmpdir(), 'errata-api-trust-bad-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'state.json'), JSON.stringify({ version: 5, hiddenSessionIds: [], workspaces: [] }))
  assert.throws(() => apply({
    logger: { warn() {}, error() {} }, sessions: { list: () => [] }, effect: effect => effect(),
    webServer: { register() { return () => {} } },
  }, { dataFile: join(directory, 'state.json'), autoProjection: false, trustedHosts: ['http://bad host'] }), /invalid trustedHosts/)
})
