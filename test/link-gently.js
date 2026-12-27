const t = require('tap')
const linkGently = require('../lib/link-gently.js')
const fs = require('fs')
const fsp = require('fs/promises')
const requireInject = require('require-inject')

t.test('restore execute permission when the bin link survived reinstall', {
  skip: process.platform === 'win32',
}, async t => {
  const binLinks = require('../')
  const dir = t.testdir({
    node_modules: {
      pkg: { 'hello.js': '#!/usr/bin/env node\n' },
      '.bin': { hello: t.fixture('symlink', '../pkg/hello.js') },
    },
  })
  const path = `${dir}/node_modules/pkg`
  const link = `${dir}/node_modules/.bin/hello`
  const before = await fsp.lstat(link)
  await fsp.chmod(`${path}/hello.js`, 0o644)
  await binLinks({ path, pkg: { bin: { hello: 'hello.js' } } })
  t.equal((await fsp.lstat(link)).ino, before.ino, 'keeps the existing link')
  t.ok((await fsp.stat(link)).mode & 0o100, 'target is executable by its owner')
})

t.test('make links gently', async t => {
  const dir = t.testdir({
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
    },
    pk: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('prefix collision')`,
    },
    otherpkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('other hello')`,
    },
    existingLink: t.fixture('symlink', './pkg/hello.js'),
    existingFile: 'hello',
  })

  let linkResult
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/hello`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  t.equal(linkResult, true)
  t.equal(fs.readlinkSync(`${dir}/bin/hello`), '../pkg/hello.js')
  linkGently.resetSeen()

  // An already executable bin needs no further work.
  await fsp.chmod(`${dir}/pkg/hello.js`, 0o755)
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/hello`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  t.equal(linkResult, false)
  linkGently.resetSeen()
  await t.rejects(linkGently({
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
  t.equal(linkResult, true)
  t.equal(fs.readlinkSync(`${dir}/bin/hello`), '../otherpkg/hello.js')

  await t.rejects(linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/existingFile/notadir`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  }), { code: 'ENOTDIR' })

  linkGently.resetSeen()
  await t.rejects(linkGently({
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
  t.equal(fs.readlinkSync(`${dir}/existingFile`), './pkg/hello.js')
  linkGently.resetSeen()

  await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/missing`,
    from: `../pkg/missing.js`,
    absFrom: `${dir}/pkg/missing.js`,
  })
  t.throws(() => fs.readlinkSync(`${dir}/bin/missing`), { code: 'ENOENT' })
  linkGently.resetSeen()

  // prefix collision: "pk" should NOT clobber a symlink owned by "pkg"
  linkResult = await linkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/collide`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  })
  t.equal(linkResult, true, 'legitimate link created')
  linkGently.resetSeen()
  await t.rejects(linkGently({
    path: `${dir}/pk`,
    to: `${dir}/bin/collide`,
    from: `../pk/hello.js`,
    absFrom: `${dir}/pk/hello.js`,
  }), { code: 'EEXIST' }, 'rejects prefix-colliding package name')
  t.equal(fs.readlinkSync(`${dir}/bin/collide`), '../pkg/hello.js', 'original symlink preserved')
  linkGently.resetSeen()
})

t.test('handles link errors', async t => {
  const dir = t.testdir({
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

  await t.rejects(mockedLinkGently({
    path: `${dir}/pkg`,
    to: `${dir}/bin/eperm`,
    from: `../pkg/hello.js`,
    absFrom: `${dir}/pkg/hello.js`,
  }), { code: 'EPERM' })
})

t.test('racey race', async t => {
  const fsMock = {
    ...fs,
    symlink: (path, dest, type, cb) => {
      // throw a lag on it to ensure that one of them doesn't finish
      // before the other even starts.
      setTimeout(() => fs.symlink(path, dest, type, cb), 200)
    },
  }
  const mockedLinkGently = requireInject('../lib/link-gently.js', {
    fs: fsMock,
  })
  const dir = t.testdir({
    pkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('hello')`,
    },
    otherpkg: {
      'hello.js': `#!/usr/bin/env node\nconsole.log('other hello')`,
    },
    existingLink: t.fixture('symlink', './pkg/hello.js'),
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
  t.ok(multipleLinked[0] || multipleLinked[1], 'should link one path succesfully')
  t.notSame(multipleLinked[0], multipleLinked[1], 'should fail to link the other path')
  const target = fs.readlinkSync(`${dir}/racecar`)
  t.match(target, /^\.\/(other)?pkg\/hello\.js$/, 'should link to one of them')
})
