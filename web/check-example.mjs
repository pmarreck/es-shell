import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const md = readFileSync('README.md', 'utf8')
const pairs = [...md.matchAll(/^```es\n((?:(?!^```).|\n)+?)\n```\n\n```text\n([^]*?)\n```$/gm)]
assert.ok(pairs.length >= 4, 'Show the playlist and three more runnable examples')
assert.equal(pairs.length, md.match(/^```es$/gm).length, 'Every example needs expected output')
const run = source => execFileSync(process.argv[2], ['-pc', source], {encoding:'utf8', env:{}})
for (const [, script, expected] of pairs) assert.equal(run(script), expected + '\n', script)
const [, script, expected] = pairs[0]
assert.equal(run(script.replace("'Blue Hour'", "'Two more words'")), expected.replace('Blue Hour', 'Two more words') + '\n')

// Feed only the user's input to Readline. Check the actual prompts, echoed
// commands, continuation lines and results together, including the last exit.
const transcript = md.match(/^```console\n([^]*?)\n```$/m)?.[1]
assert.ok(transcript, 'Show an interactive session')
const commands = [...transcript.matchAll(/^(?:; |mix> |\.\.\. )(.*)$/gm)]
const input = commands.map(([,line]) => line+'\n').join('')
assert.equal(execFileSync(process.argv[2], ['-ip'], {
  input, encoding:'utf8', env:{TERM:'dumb'}
}), transcript+'\n')
assert.match(md, /^## History$/m)
