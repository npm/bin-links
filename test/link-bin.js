const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')
const linkBin = requireInject('../lib/link-bin.js', {
  // only link if forced, in this mock
  '../lib/link-gently.js': ({ force }) => Promise.resolve(force),
  '../lib/fix-bin.js': absFrom => Promise.resolve(absFrom),
})

t.test('if not linked, dont fix bin', async () => {
  assert.strictEqual(await linkBin({ absFrom: '/some/path', force: false }), false)
})

t.test('if linked, fix bin', async () => {
  assert.strictEqual(await linkBin({ absFrom: '/some/path', force: true }), '/some/path')
})
