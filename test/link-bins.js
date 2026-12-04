const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')
const pkg = {
  name: 'foo',
  bin: 'foo.js',
}

for (const isWindows of [true, false]) {
  t.test(isWindows ? 'win32' : 'posix', async t => {
    const linkBins = requireInject('../lib/link-bins.js', {
      '../lib/link-bin.js': ({ from, to }) => Promise.resolve(`LINK ${from} ${to}`),
      '../lib/shim-bin.js': ({ from, to }) => Promise.resolve(`SHIM ${from} ${to}`),
      '../lib/is-windows.js': isWindows,
      path: require('path')[isWindows ? 'win32' : 'posix'],
    })

    const { resolve } = require('path')[isWindows ? 'win32' : 'posix']

    await t.test('link bins', async () => {
      const linked = await linkBins({
        path: resolve('/path/to/lib/node_modules/foo'),
        top: true,
        pkg,
      })
      assert.deepStrictEqual(linked, [
        isWindows ? 'SHIM node_modules\\foo\\foo.js \\path\\to\\lib\\foo'
        : 'LINK ../lib/node_modules/foo/foo.js /path/to/bin/foo',
      ])
    })

    await t.test('no bins to link', async () => {
      const linked = await linkBins({
        path: resolve('/path/to/node_modules/foo'),
        top: true,
        pkg: { name: 'foo' },
      })
      assert.deepStrictEqual(linked, [])
    })
  })
}
