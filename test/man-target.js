const t = require('node:test')
const requireInject = require('require-inject')

for (const isWindows of [true, false]) {
  t.test(isWindows ? 'win32' : 'posix', t => {
    const manTarget = requireInject('../lib/man-target.js', {
      '../lib/is-windows.js': isWindows,
      path: require('path')[isWindows ? 'win32' : 'posix'],
    })

    t.assert.snapshot(manTarget({
      path: '/path/to/node_modules/foo',
      top: true,
    }))

    t.assert.snapshot(manTarget({
      path: '/path/to/node_modules/foo',
    }))
  })
}
