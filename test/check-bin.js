const t = require('node:test')
const assert = require('node:assert')
const requireInject = require('require-inject')
const { testdir, symlink } = require('./fixtures/testdir.js')

t.test('always ok when forced ', async () => {
  const checkBin = requireInject('../lib/check-bin.js')
  await assert.doesNotReject(checkBin({ force: true }), 'ok when forced')
  await assert.doesNotReject(checkBin({ global: false }), 'ok when local')
  await assert.doesNotReject(checkBin({ global: true, top: false }), 'ok when not top')
})

t.test('windows', async t => {
  const checkBin = requireInject('../lib/check-bin.js', {
    '../lib/is-windows.js': true,
  })
  const dir = testdir(t, {
    foo: `#!/bin/sh
basedir=$(dirname "$(echo "$0" | sed -e 's,\\,/,g')")

case \`uname\` in
    *CYGWIN*|*MINGW*|*MSYS*) basedir=\`cygpath -w "$basedir"\`;;
esac

"$basedir/node_modules/foo"   "$@"
exit $?
`,
    'foo.cmd': `@ECHO off
SETLOCAL
CALL :find_dp0
"%dp0%\\node_modules\\foo"   %*
ENDLOCAL
EXIT /b %errorlevel%
:find_dp0
SET dp0=%~dp0
EXIT /b
`,
    'foo.ps1': `#!/usr/bin/env pwsh
$basedir=Split-Path $MyInvocation.MyCommand.Definition -Parent

$exe=""
if ($PSVersionTable.PSVersion -lt "6.0" -or $IsWindows) {
  # Fix case when both the Windows and Linux builds of Node
  # are installed in the same directory
  $exe=".exe"
}
& "$basedir/node_modules/foo"   $args
exit $LASTEXITCODE
`,
    notashim: 'this is not a shim',
    dir: {},
  })

  await assert.rejects(checkBin({
    bin: 'foo',
    global: true,
    top: true,
    path: `${dir}/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.rejects(checkBin({
    bin: 'notashim',
    global: true,
    top: true,
    path: `${dir}/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.rejects(checkBin({
    bin: 'dir',
    global: true,
    top: true,
    path: `${dir}/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.doesNotReject(checkBin({
    bin: 'foo',
    global: true,
    top: true,
    path: `${dir}/node_modules/foo`,
  }))

  await assert.doesNotReject(checkBin({
    bin: 'not-existing',
    global: true,
    top: true,
    path: `${dir}/node_modules/foo`,
  }))
})

t.test('not windows', async t => {
  const checkBin = requireInject('../lib/check-bin.js', {
    '../lib/is-windows.js': false,
  })

  const dir = testdir(t, {
    bin: {
      foo: symlink('../lib/node_modules/foo/foo.js'),
      notalink: 'hello',
      dir: {},
    },
  })

  await assert.rejects(checkBin({
    bin: 'foo',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.rejects(checkBin({
    bin: 'notalink',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.rejects(checkBin({
    bin: 'dir',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/bar`,
  }), { code: 'EEXIST' })

  await assert.doesNotReject(checkBin({
    bin: 'foo',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/foo`,
  }))

  await assert.doesNotReject(checkBin({
    bin: 'not-existing',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/foo`,
  }))

  // prefix collision: "fo" should NOT be treated as owner of "foo"'s symlink
  await assert.rejects(checkBin({
    bin: 'foo',
    global: true,
    top: true,
    path: `${dir}/lib/node_modules/fo`,
  }), { code: 'EEXIST' }, 'rejects prefix-colliding package name')
})
