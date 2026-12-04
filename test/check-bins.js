const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')
const checkBin = async ({ bin }) => {
  if (bin === 'fail') {
    throw new Error('fail')
  }
}
const checkBins = requireInject('../lib/check-bins.js', {
  '../lib/check-bin.js': checkBin,
})

const o = { global: true, force: false, top: true }
const bin = { foo: 'lib/foo.js', fail: 'fail.js' }

t.test('gets normalized', () =>
  assert.doesNotReject(checkBins({ pkg: { bin: 'lib/foo.js', name: 'foo' }, ...o })))

t.test('ok if all ok', () =>
  assert.doesNotReject(checkBins({ pkg: { bin: { foo: 'lib/foo.js' } }, ...o })))

t.test('no bin is fine', () =>
  assert.doesNotReject(checkBins({ pkg: {}, ...o })))

t.test('always ok if forced', () =>
  assert.doesNotReject(checkBins({ pkg: { bin }, ...o, force: true })))

t.test('always ok if not global', () =>
  assert.doesNotReject(checkBins({ pkg: { bin }, ...o, global: false })))

t.test('always ok if not top', () =>
  assert.doesNotReject(checkBins({ pkg: { bin }, ...o, top: false })))

t.test('fail if any fail', () =>
  assert.rejects(checkBins({ pkg: { bin }, ...o }), { message: 'fail' }))
