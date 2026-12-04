const t = require('node:test')
const assert = require('node:assert')
const linkGently = require('../lib/link-gently.js')
const fs = require('fs')
const fsp = require('fs/promises')
const requireInject = require('require-inject')
const { testdir, symlink } = require('./fixtures/testdir.js')

t.test('make links gently', async t => {
  const dir = testdir(t, {
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
    },
    pk: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('prefix collision')`,
    },
    otherpkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('other hello')`,
    },
    existingLink: symlink('./pkg/hello.js'),
    existingFile: 'hello',
  })

  let linkResult
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/hello`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  assert.strictEqual(linkResult, true)
  assert.strictEqual(fs.readlinkSync(`${dir}/bin/hello`), '../pkg/hello.js')
  linkGently.resetSeen()

  // call it again to test the 'SKIP' code path and ensure it returns false
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/hello`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  assert.strictEqual(linkResult, false)
  linkGently.resetSeen()
  await assert.rejects(linkGently({
    path: `${dir}/otherpkg`,
    to: `${dir}/bin/hello`,
    from: `../otherpkg/hello.js`,
    absFrom: `${dir}/otherpkg/hello.js`,
  }), { code: 'EEXIST' })
  linkGently.resetSeen()
  linkResult = await linkGently({
    path: `${dir}/otherpkg`,
    to: `${dir}/bin/hello`,
    from: `../otherpkg/hello.js`,
    absFrom: `${dir}/otherpkg/hello.js`,
    force: true,
  })
  assert.strictEqual(linkResult, true)
  assert.strictEqual(fs.readlinkSync(`${dir}/bin/hello`), '../otherpkg/hello.js')

  await assert.rejects(linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/existingFile/notadir`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  }), { code: 'ENOTDIR' })

  linkGently.resetSeen()
  await assert.rejects(linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/existingFile`,
    from: `./pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  }), { code: 'EEXIST' })
  linkGently.resetSeen()
  await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/existingFile`,
    from: `./pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
    force: true,
  })
  assert.strictEqual(fs.readlinkSync(`${dir}/existingFile`), './pkg/hello.js')
  linkGently.resetSeen()

  await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/missing`,
    from: `../pkg/missing.js`,
    absFrom: `${dir}/pkg/missing.js`,
  })
  assert.throws(() => fs.readlinkSync(`${dir}/bin/missing`), { code: 'ENOENT' })
  linkGently.resetSeen()

  // prefix collision: "pk" should NOT clobber a symlink owned by "pkg"
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/collide`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  assert.strictEqual(linkResult, true, 'legitimate link created')
  linkGently.resetSeen()
  await assert.rejects(linkGently({
    path: `${dir}/pk`,
    to: `${dir}/bin/collide`,
    from: `../pk/hello.js`,
    absFrom: `${dir}/pk/hello.js`,
  }), { code: 'EEXIST' }, 'rejects prefix-colliding package name')
  assert.strictEqual(fs.readlinkSync(`${dir}/bin/collide`), '../pkg/hello.js',
    'original symlink preserved')
  linkGently.resetSeen()
})

t.test('handles link errors', async t => {
  const dir = testdir(t, {
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
    },
  })
  const fspMock = {
    ...fsp,
    lstat: (ref) => {
      const code = (/\/(e\w+)$/.exec(ref) || [])[1]
      if (code) {
        return Promise.reject(Object.assign(new Error(), { code: code.toUpperCase() }))
      }

      return fsp.lstat(ref)
    },
  }
  const mockedLinkGently = requireInject('../lib/link-gently.js', {
    'fs/promises': fspMock,
  })
  await mockedLinkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/eacces`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })

  await mockedLinkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/enoent`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })

  await assert.rejects(mockedLinkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/eperm`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  }), { code: 'EPERM' })
})

t.test('retries symlink after it fails when clobbering', async t => {
  const dir = testdir(t, {
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
      'other.js': `#!/usr/bin/env node\nconsole.log('other')`,
    },
    bin: {
      ours: symlink('../pkg/other.js'),
    },
  })
  // simulate something else creating the link between our rm() and symlink()
  let failures = 0
  const fspMock = {
    ...fsp,
    symlink: (...args) => {
      if (failures++ === 0) {
        return Promise.reject(Object.assign(new Error('EEXIST'), { code: 'EEXIST' }))
      }
      return fsp.symlink(...args)
    },
  }
  const mockedLinkGently = requireInject('../lib/link-gently.js', {
    'fs/promises': fspMock,
  })

  await t.test('existing link owned by the package', async () => {
    failures = 0
    assert.strictEqual(await mockedLinkGently({
      path: `${dir}/pkg`,
      to: `${dir}/bin/ours`,
      from: '../pkg/hello.js',
      absFrom: `${dir}/pkg/hello.js`,
    }), true)
    assert.strictEqual(fs.readlinkSync(`${dir}/bin/ours`), '../pkg/hello.js')
  })

  await t.test('forced', async () => {
    failures = 0
    assert.strictEqual(await mockedLinkGently({
      path: `${dir}/pkg`,
      to: `${dir}/bin/forced`,
      from: '../pkg/hello.js',
      absFrom: `${dir}/pkg/hello.js`,
      force: true,
    }), true)
    assert.strictEqual(fs.readlinkSync(`${dir}/bin/forced`), '../pkg/hello.js')
  })

  await t.test('not forced and not ours', async () => {
    failures = 0
    await assert.rejects(mockedLinkGently({
      path: `${dir}/pkg`,
      to: `${dir}/bin/new`,
      from: '../pkg/hello.js',
      absFrom: `${dir}/pkg/hello.js`,
    }), { code: 'EEXIST' })
  })
})

t.test('racey race', async t => {
  const mockedLinkGently = requireInject('../lib/link-gently.js')
  const dir = testdir(t, {
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
    },
    otherpkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('other hello')`,
    },
    existingLink: symlink('./pkg/hello.js'),
    existingFile: 'hello',
  })
  const multipleLinked = await Promise.all([
    mockedLinkGently({
      path: `${dir}/pkg`,
      from: `./pkg/hello.js`,
      to: `${dir}/racecar`,
      absFrom: `${dir}/pkg/hello.js`,
      force: true,
    }),
    mockedLinkGently({
      path: `${dir}/otherpkg`,
      from: `./otherpkg/hello.js`,
      to: `${dir}/racecar`,
      absFrom: `${dir}/otherpkg/hello.js`,
      force: true,
    }),
    new Promise((res) => fs.symlink(__filename, `${dir}/racecar`, 'file', res)),
  ])
  assert.ok(multipleLinked[0] || multipleLinked[1], 'should link one path succesfully')
  assert.notDeepStrictEqual(multipleLinked[0], multipleLinked[1],
    'should fail to link the other path')
  const target = fs.readlinkSync(`${dir}/racecar`)
  assert.match(target, /^\.\/(other)?pkg\/hello\.js$/, 'should link to one of them')
})
