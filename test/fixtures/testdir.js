// Replacement for tap's t.testdir() and t.fixture('symlink', ...)
const fs = require('fs')
const os = require('os')
const { join } = require('path')

const SYMLINK = Symbol('symlink')
const symlink = target => ({ [SYMLINK]: target })

const write = (dir, tree) => {
  for (const [name, value] of Object.entries(tree)) {
    const p = join(dir, name)
    if (typeof value === 'string') {
      fs.writeFileSync(p, value)
    } else if (value[SYMLINK]) {
      fs.symlinkSync(value[SYMLINK], p)
    } else {
      fs.mkdirSync(p)
      write(p, value)
    }
  }
}

const testdir = (t, tree = {}) => {
  const dir = fs.realpathSync(fs.mkdtempSync(join(os.tmpdir(), 'bin-links-test-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  write(dir, tree)
  return dir
}

module.exports = { testdir, symlink }
