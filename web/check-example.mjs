import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const md = readFileSync('README.md', 'utf8')
const match = md.match(/^```es\n([^]*?)\n```\n\n```text\n([^]*?)\n```/m)
assert.ok(match, 'Show a copyable es example with output in the README')
const [, script, expected] = match
const run = source => execFileSync(process.argv[2], ['-pc', source], {encoding:'utf8', env:{}})
assert.equal(run(script), expected + '\n')
assert.equal(run(script.replace("'Blue Hour'", "'Two more words'")), expected.replace('Blue Hour', 'Two more words') + '\n')
