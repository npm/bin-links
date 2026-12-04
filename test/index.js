const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')

const mockLinkBins = opt => Promise.resolve(opt)

// root unit test.  go through each combination and snapshot them all.
// the index just sets up paths and calls the appropriate functions,
// so this is enough to test that functionality.
const pkg = {
  bin: {
    foo: 'bar',
  },
  man: ['foo.1.gz'],
}
for (const isWindows of [true, false]) {
  t.test(isWindows ? 'win32' : 'posix', async t => {
    for (const global of [true, false]) {
      await t.test(global ? 'global' : 'local', async t => {
        for (const top of [true, false]) {
          await t.test(top ? 'top' : 'nested', async t => {
            for (const force of [true, false]) {
              await t.test(`force=${force}`, async t => {
                const path = require('path')[isWindows ? 'win32' : 'posix']
                const prefix = isWindows ? (
                  global ? (
                    top ? 'c:\\path\\to\\prefix\\node_modules\\'
                    : 'c:\\path\\to\\prefix\\node_modules\\xyz\\node_modules\\'
                  ) : (
                    top ? 'c:\\path\\to\\'
                    : 'c:\\path\\to\\project\\node_modules\\'
                  )
                ) : (
                  global ? (
                    top ? '/usr/local/lib/node_modules/'
                    : '/usr/local/lib/node_modules/xyz/node_modules/'
                  ) : (
                    top ? '/path/to/'
                    : '/path/to/project/node_modules/'
                  )
                )

                const binLinks = requireInject('../', {
                  path,
                  '../lib/is-windows.js': isWindows,
                  '../lib/link-bins.js': mockLinkBins,
                })

                // unscoped pkg
                t.assert.snapshot(await binLinks({
                  path: prefix + 'foo',
                  pkg,
                  force,
                  global,
                  top,
                }))

                // scoped pkg
                t.assert.snapshot(await binLinks({
                  path: prefix + '@foo/bar',
                  pkg,
                  force,
                  global,
                  top,
                }))
              })
            }
          })
        }
      })
    }
  })
}

t.test('the resetSeen() method calls appropriate resets', () => {
  const called = []
  const binLinks = requireInject('../', {
    '../lib/shim-bin.js': { resetSeen: () => called.push('shimBin') },
    '../lib/link-gently.js': { resetSeen: () => called.push('linkGently') },
  })
  binLinks.resetSeen()
  assert.deepStrictEqual(called, ['shimBin', 'linkGently'])
})
