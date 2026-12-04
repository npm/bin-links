const t = require('node:test')
const assert = require('node:assert')
const getPrefix = require('../lib/get-prefix.js')
const { dirname } = require('path')

t.test('gets the prefix', () => {
  assert.strictEqual(getPrefix('/path/to/node_modules/foo'), dirname('/path/to/node_modules'))
  assert.strictEqual(getPrefix('/path/to/node_modules/@foo/bar'), dirname('/path/to/node_modules'))
})
