const t = require('node:test')
const requireInject = require('require-inject')

for (const isWindows of [true, false]) {
  t.test(isWindows ? 'win32' : 'posix', t => {
    const path = require('path')[isWindows ? 'win32' : 'posix']
    const binTarget = requireInject('../lib/bin-target.js', {
      '../lib/is-windows.js': isWindows,
      path,
    })
    t.assert.snapshot(binTarget({
      path: '/path/to/node_modules/foo',
      top: true,
    }))

    t.assert.snapshot(binTarget({
      path: '/path/to/node_modules/foo',
    }))
  })
}
