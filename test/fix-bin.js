const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')
const fixBin = require('../lib/fix-bin.js')
const { testdir } = require('./fixtures/testdir.js')
const umask = process.umask()
const fs = require('fs')
const { readFileSync, statSync, chmodSync } = fs

t.test('fix windows hashbang', async t => {
  const dir = testdir(t, {
    whb: `#!/usr/bin/env node\r\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/whb`, 0o644)
  await fixBin(`${dir}/whb`)
  assert.strictEqual((statSync(`${dir}/whb`).mode & 0o777), 0o777 & (~umask), 'has exec perms')
  assert.strictEqual(readFileSync(`${dir}/whb`, 'utf8'),
    `#!/usr/bin/env node\nconsole.log('hello')\r\n`, 'fixed \\r on hashbang line')
})

t.test('dont fix non-windows hashbang file', async t => {
  const dir = testdir(t, {
    goodhb: `#!/usr/bin/env node\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/goodhb`, 0o644)
  await fixBin(`${dir}/goodhb`)
  assert.strictEqual((statSync(`${dir}/goodhb`).mode & 0o777), 0o777 & (~umask), 'has exec perms')
  assert.strictEqual(readFileSync(`${dir}/goodhb`, 'utf8'),
    `#!/usr/bin/env node\nconsole.log('hello')\r\n`, 'left non-hashbang \\r alone')
})

t.test('failure to read means not a windows hash bang file', async t => {
  const fsMock = {
    ...fs.promises,
    open: async (...args) => {
      const fh = await fs.promises.open(...args)
      fh.read = async () => {
        throw new Error('witaf')
      }
      return fh
    },
  }

  const mockedFixBin = requireInject('../lib/fix-bin.js', {
    'fs/promises': fsMock,
  })

  const dir = testdir(t, {
    whb: `#!/usr/bin/env node\r\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/whb`, 0o644)
  await mockedFixBin(`${dir}/whb`)
  assert.strictEqual((statSync(`${dir}/whb`).mode & 0o777), 0o777 & (~umask), 'has exec perms')
  assert.strictEqual(readFileSync(`${dir}/whb`, 'utf8'),
    /* eslint-disable-next-line max-len */
    `#!/usr/bin/env node\r\nconsole.log('hello')\r\n`, 'did not fix \\r on hashbang line (failed read)')
})

t.test('failure to close is ignored', async t => {
  const fsMock = {
    ...fs.promises,
    open: async (...args) => {
      const fh = await fs.promises.open(...args)
      const close = fh.close.bind(fh)
      fh.close = async () => {
        await close()
        throw new Error('witaf')
      }
      return fh
    },
  }
  const mockedFixBin = requireInject('../lib/fix-bin.js', {
    'fs/promises': fsMock,
  })

  const dir = testdir(t, {
    whb: `#!/usr/bin/env node\r\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/whb`, 0o644)
  await mockedFixBin(`${dir}/whb`)
  assert.strictEqual((statSync(`${dir}/whb`).mode & 0o777), 0o777 & (~umask), 'has exec perms')
  assert.strictEqual(
    readFileSync(`${dir}/whb`, 'utf8'),
    `#!/usr/bin/env node\nconsole.log('hello')\r\n`,
    'fixed \\r on hashbang line (ignored failed close)'
  )
})

t.test('custom exec mode', async t => {
  const dir = testdir(t, {
    goodhb: `#!/usr/bin/env node\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/goodhb`, 0o644)
  await fixBin(`${dir}/goodhb`, 0o755)
  assert.strictEqual((statSync(`${dir}/goodhb`).mode & 0o755), 0o755 & (~umask), 'has exec perms')
  assert.strictEqual(readFileSync(`${dir}/goodhb`, 'utf8'),
    `#!/usr/bin/env node\nconsole.log('hello')\r\n`, 'left non-hashbang \\r alone')
})

t.test('skip chmod if file already has exec permissions', async t => {
  const fsMock = {
    ...fs.promises,
    chmod: async () => {
      throw new Error('chmod should not be called')
    },
  }
  const mockedFixBin = requireInject('../lib/fix-bin.js', {
    'fs/promises': fsMock,
  })

  const dir = testdir(t, {
    execfile: `#!/usr/bin/env node\nconsole.log('hello')\n`,
  })
  chmodSync(`${dir}/execfile`, 0o755)
  // should not throw even though chmod is mocked to throw
  await mockedFixBin(`${dir}/execfile`, 0o755)
  assert.strictEqual((statSync(`${dir}/execfile`).mode & 0o755), 0o755 & (~umask),
    'still has exec perms')
})

t.test('custom exec mode in windows', async t => {
  const dir = testdir(t, {
    goodhb: `#!/usr/bin/env node\r\nconsole.log('hello')\r\n`,
  })
  chmodSync(`${dir}/goodhb`, 0o644)
  await fixBin(`${dir}/goodhb`, 0o755)
  assert.strictEqual((statSync(`${dir}/goodhb`).mode & 0o755), 0o755 & (~umask), 'has exec perms')
  assert.strictEqual(readFileSync(`${dir}/goodhb`, 'utf8'),
    `#!/usr/bin/env node\nconsole.log('hello')\r\n`, 'fixed \\r on hashbang line')
})
