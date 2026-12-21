import fs from 'node:fs'
import assert from 'node:assert/strict'

const [, , interpreter, out, elm, sharedLicense, renderer] = process.argv
const read = file => fs.readFileSync(file, 'utf8')
const md = read('README.md')
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const code = s => escape(s).replace(/`([^`]+)`/g,'<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\((https:\/\/[^"\s)]+)\)/g,'<a href="$2">$1</a>')
const block = language => md.split('```'+language+'\n')[1].split('\n```')[0]
const section = title => md.split('## '+title+'\n\n')[1].split('\n## ')[0].trim()
const paragraphs = text => text.split('\n\n').map(p=>'<p>'+code(p)+'</p>').join('\n')
const programs = section('More examples').split(/^### /m).slice(1).map(chunk=>{
  const [title, description, script, output] = chunk.trim().split('\n\n')
  const unfence = (block, language) => {
    assert.ok(block.startsWith('```'+language+'\n') && block.endsWith('\n```'),title)
    return block.slice(language.length+4,-4)
  }
  return {title,description,source:unfence(script,'es'),output:unfence(output,'text')}
})
assert.equal(programs.length+1,md.match(/^```es$/gm).length)
const [beforePrompt, , afterPrompt] = section('At the native prompt').split('\n\n')
const repo = 'https://github.com/pmarreck/es-shell'
const url = 'https://pmarreck.github.io/es-shell/'
const meta = {
  schema:1,kind:'guide',language:'en',demo:'playlist.es',
  revision:process.env.revision,commit:process.env.commit,
  sources:[repo+'/blob/'+(process.env.commit || 'master')+'/README.md']
}
const record = read('web/record.svg')
const pieces = {
  META:JSON.stringify(meta).replaceAll('<','\\u003c'), REVISION:meta.revision,
  DESCRIPTION:md.split('\n\n')[1].split('. ')[0]+'. Edit a playlist and run es in your browser.',
  ALT:'A vinyl record and three song titles printed by es.',
  URL:url, REPO:repo, RECORD:record, STYLE:read('web/page.css'),
  LEAD:code(md.split('\n\n')[1]), SOURCE:escape(block('es')), CONSOLE:escape(block('text')),
  TRY:code(md.match(/^Try removing .+$/m)[0]),
  HINT:paragraphs(md.match(/^At the browser’s [^]*?(?=\n\n## )/m)[0]),
  SCRIPTS:JSON.stringify([
    {title:'Playlist',source:block('es'),description:md.match(/^Try removing .+$/m)[0],output:''},
    ...programs,
    {title:'Blank script',source:'',description:'Try echo hello, then press Run.',output:''}
  ]).replaceAll('<','\\u003c'),
  ELM:read(elm+'/elm.min.js'),
  EXAMPLES:programs.map(p=>`<article>
    <h3>${escape(p.title)}</h3><p>${code(p.description)}</p>
    <pre><code>${escape(p.source)}</code></pre>
    <pre><samp>${escape(p.output)}</samp></pre>
  </article>`).join('\n'),
  PROMPT:paragraphs(beforePrompt)+'<pre><code>'+escape(block('console'))+'</code></pre>'+paragraphs(afterPrompt),
  HISTORY:paragraphs(section('History')),
  INSTALL:md.match(/^## (Run it on .+)$/m)[1], BUILD:escape(block('sh')),
  LICENSE:escape([
    read('COPYING'),read('package/LICENSE'),read('web/Ghostty-LICENSE'),
    'Ghostty adapter v1 and LineEditor v1',read(sharedLicense),read(elm+'/licenses'),read(interpreter+'/licenses')
  ].join('\n')),
  GHOSTTY:read('package/dist/ghostty-web.umd.cjs'),
  RENDERER:read(renderer),
  WORKER:Buffer.concat([fs.readFileSync(interpreter+'/es.js'),Buffer.from('\n'+read('web/worker.js'))]).toString('base64'),
  SESSION:read('web/session.js'), APP:read('web/app.js')
}
for (const key of ['WORKER','GHOSTTY','RENDERER','ELM','SESSION','APP']) assert.doesNotMatch(pieces[key],/<\/script/i)
const html = read('web/page.html').replace(/@@([A-Z]+)@@/g,(_,key)=>{
  assert.ok(Object.hasOwn(pieces,key),key)
  return pieces[key]
})
assert.doesNotMatch(html, /\/nix\/store\/|\/home\/|@@[A-Z]+@@/)
fs.writeFileSync(out+'/README.html',html)
fs.writeFileSync('card.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#f7f5ed"/>
<g font-family="DejaVu Sans" fill="#112a3a">
<text x="80" y="150" font-weight="bold" font-size="80">es-shell</text>
<text x="80" y="230" font-size="42">Higher-order functions</text>
<g font-family="DejaVu Sans Mono" font-size="46" fill="#07675e">
${block('text').split('\n').map((line,i)=>'<text x="80" y="'+(358+70*i)+'">'+escape(line)+'</text>').join('')}
</g></g><g transform="translate(690 100) scale(2.65)">${record}</g></svg>`)
