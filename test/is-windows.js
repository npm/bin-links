const t = require('node:test')
const assert = require('node:assert')

const ENV = '__TESTING_BIN_LINKS_PLATFORM__'
const modulePath = require.resolve('../lib/is-windows.js')

const load = platform => {
  const original = process.env[ENV]
  if (platform === undefined) {
    delete process.env[ENV]
  } else {
    process.env[ENV] = platform
  }
  delete require.cache[modulePath]
  try {
    return require(modulePath)
  } finally {
    delete require.cache[modulePath]
    if (original === undefined) {
      delete process.env[ENV]
    } else {
      process.env[ENV] = original
    }
  }
}

t.test('uses process.platform by default', () => {
  assert.strictEqual(load(undefined), process.platform === 'win32')
})

t.test('respects testing platform override', () => {
  assert.strictEqual(load('win32'), true)
  assert.strictEqual(load('posix'), false)
})
