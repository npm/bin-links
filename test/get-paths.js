const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')

const both = {
  name: 'both',
  bin: {
    foo: 'bar',
  },
  man: ['foo.1.gz'],
}

const nobin = {
  name: 'nobin',
  man: ['foo.1.gz'],
}

const badman = {
  name: 'badman',
  man: ['hello.txt'],
}

for (const isWindows of [true, false]) {
  t.test(isWindows ? 'win32' : 'posix', async t => {
    for (const global of [true, false]) {
      await t.test(global ? 'global' : 'local', async t => {
        for (const top of [true, false]) {
          await t.test(top ? 'top' : 'nested', async t => {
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

            const getPaths = requireInject('../lib/get-paths.js', {
              path,
              '../lib/is-windows.js': isWindows,
            })

            for (const pkg of [both, nobin, badman]) {
              await t.test(pkg.name, t => {
                // unscoped package
                t.assert.snapshot(getPaths({
                  path: prefix + 'foo',
                  pkg,
                  global,
                  top,
                }))

                // scoped package
                t.assert.snapshot(getPaths({
                  path: prefix + '@foo/bar',
                  pkg,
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

for (const isWindows of [true, false]) {
  t.test(`${isWindows ? 'win32' : 'posix'} normalizes bin keys`, () => {
    const path = require('path')[isWindows ? 'win32' : 'posix']
    const getPaths = requireInject('../lib/get-paths.js', {
      path,
      '../lib/is-windows.js': isWindows,
    })
    const pkg = {
      name: 'evil',
      bin: {
        '../../../sentinel': 'bin/traversal.js',
        '/tmp/absolute': 'bin/absolute.js',
        '..\\..\\windows': 'bin/windows.js',
        'C:\\outside\\drive': 'bin/drive.js',
        invalid: 123,
      },
    }
    const originalBin = { ...pkg.bin }
    const packagePath = isWindows
      ? 'c:\\path\\to\\project\\node_modules\\evil'
      : '/path/to/project/node_modules/evil'
    const binTarget = isWindows
      ? 'c:\\path\\to\\project\\node_modules\\.bin'
      : '/path/to/project/node_modules/.bin'
    const expected = ['sentinel', 'absolute', 'windows', 'drive']
      .map(bin => path.resolve(binTarget, bin))
      .flatMap(bin => [
        bin,
        ...(isWindows ? [`${bin}.cmd`, `${bin}.ps1`] : []),
      ])

    assert.deepStrictEqual(getPaths({
      path: packagePath,
      pkg,
      global: false,
      top: false,
    }), expected)
    assert.deepStrictEqual(pkg.bin, originalBin, 'does not mutate package metadata')
  })
}
