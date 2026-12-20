const get = id => document.getElementById(id)
const source = get('source')
const original = get('listing').textContent
function display(live) {
  for (const id of ['controls','reset','tty','source','hint']) get(id).hidden = !live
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
  get('reset').onclick = () => {
    source.value = original
    get('copy').textContent = 'Copy code'
    run()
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
