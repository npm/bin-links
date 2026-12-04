const t = require('node:test')
const assert = require('node:assert')
const getNodeModules = require('../lib/get-node-modules.js')

t.test('finds the node_modules folder', () => {
  assert.strictEqual(getNodeModules('/path/to/node_modules/foo'),
    '/path/to/node_modules')
  assert.strictEqual(getNodeModules('/path/to/node_modules/@foo/bar'),
    '/path/to/node_modules')

  // call again to hit the memoizing code path
  assert.strictEqual(getNodeModules('/path/to/node_modules/foo'),
    '/path/to/node_modules')
  assert.strictEqual(getNodeModules('/path/to/node_modules/@foo/bar'),
    '/path/to/node_modules')
})
