const get = id => document.getElementById(id)
const source = get('source')
const program = get('program')
const examples = [...document.querySelectorAll('#examples article')]
const originals = [get('listing').textContent, ...examples.map(a=>a.querySelector('pre code').textContent), '']
const drafts = originals.slice()
const playlistTip = [...get('tip').childNodes]
function display(live) {
  for (const id of ['controls','reset','tty','source','hint','program','scratch']) get(id).hidden = !live
  for (const article of examples) article.querySelector('button').hidden = !live
  for (const id of ['listing','example','fallback']) get(id).hidden = live
}
function fallback(error) {
  console.error(error)
  display(false)
  get('state').textContent = 'Static example'
}
async function start() {
  display(true)
  const tty = await terminal(get('tty'), command => run(command))
  const runner = session(Uint8Array.from(atob(get('worker').textContent), c => c.charCodeAt(0)), (text,status) => {
    get('output').textContent = text
    get('state').textContent = status ? 'Exit '+status : 'Local Wasm'
    tty.show(text)
  }, busy => {
    tty.lock(busy)
    get('run').hidden = busy
    get('stop').hidden = !busy
    if (busy) get('state').textContent = 'Running…'
  })
  function run(command='') {
    window.ready = runner.run(source.value + (command ? '\n'+command : '')).catch(fallback)
    return window.ready
  }
  get('run').onclick = () => run()
  get('stop').onclick = runner.stop
  let current = 0
  function select(index) {
    drafts[current] = source.value
    current = program.selectedIndex = index
    source.value = drafts[index]
    get('suggest').textContent = index === 0 ? 'echo $#tracks' : 'echo hello'
    if (index === 0) get('tip').replaceChildren(...playlistTip)
    else get('tip').textContent = examples[index-1]?.querySelector('p').textContent || 'Try echo hello, then press Run.'
    get('copy').textContent = 'Copy code'
    run()
  }
  program.onchange = () => select(program.selectedIndex)
  examples.forEach((article,index) => {
    article.querySelector('button').onclick = () => {
      select(index+1)
      get('demo').scrollIntoView({block:'start'})
      program.focus({preventScroll:true})
    }
  })
  get('reset').onclick = () => {
    source.value = originals[current]
    select(current)
  }
  source.oninput = () => { get('copy').textContent = 'Copy code' }
  source.onkeydown = event => {
    if ((event.metaKey || event.ctrlKey) && event.key==='Enter') {
      event.preventDefault()
      run()
    }
  }
  get('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(source.value)
      get('copy').textContent = 'Copied'
    } catch {
      source.select()
      get('copy').textContent = 'Press Ctrl/Cmd+C'
    }
  }
  const untouched = document.activeElement === document.body
  await run()
  if (untouched && document.activeElement===document.body && !location.hash &&
      matchMedia('(min-width: 981px)').matches && !matchMedia('(pointer: coarse)').matches) {
    tty.focus()
  }
}
window.ready = start().catch(fallback)
