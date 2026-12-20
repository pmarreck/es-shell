// Own the worker, deadline and cancellation together. Discard stale replies.
function session(program, render, busy) {
  const url = URL.createObjectURL(new Blob([program], {type:'text/javascript'}))
  let active
  function stop() { active?.({text:'Stopped.',status:1}) }
  function run(source) {
    stop()
    // Check the complete paste. A textarea maxlength would silently execute a prefix.
    if (source.length > 4096 || source.includes('\0') || new TextEncoder().encode(source).length > 4096) {
      render('Use at most 4096 UTF-8 bytes with no NUL characters.',1)
      return Promise.resolve()
    }
    return new Promise((resolve,reject) => {
      const worker = new Worker(url)
      function finish({text,status},error) {
        if (active !== finish) return
        active = null
        clearTimeout(timer)
        worker.terminate()
        busy(false)
        if (error) return reject(error)
        render(text,status)
        resolve()
      }
      active = finish
      busy(true)
      const timer = setTimeout(()=>finish({text:'Time limit reached.',status:1}),5000)
      worker.onmessage = event => finish(event.data)
      worker.onerror = event => finish({},new Error(event.message))
      worker.postMessage(source)
    })
  }
  return {run, stop}
}

// Only printable text reaches the VT parser from a submitted program.
async function terminal(element, submit) {
  await GhosttyWeb.init()
  const term = new GhosttyWeb.Terminal({
    cols:32,rows:8,fontSize:16,scrollback:500,
    fontFamily:'"Berkeley Mono", monospace',
    theme:{background:'#193549',foreground:'#fff',cursor:'#ffc600',yellow:'#ffc600'}
  })
  // open() calls focus(), which also schedules a second focus on a timer.
  // Suppress the call at its source so only the page can request focus.
  const focus = term.focus.bind(term)
  term.focus = () => {}
  try { term.open(element) } finally { term.focus = focus }
  // The editable host and Ghostty's keyboard textarea share one block cursor.
  function syncCursor() {
    term.options.cursorBlink = document.hasFocus() && element.matches(':focus-within')
  }
  element.addEventListener('focusin',syncCursor)
  element.addEventListener('focusout',syncCursor)
  window.addEventListener('focus',syncCursor)
  window.addEventListener('blur',syncCursor)
  syncCursor()
  const resize = () => term.resize(Math.max(22, Math.floor(element.clientWidth/10)),8)
  resize()
  new ResizeObserver(resize).observe(element)
  element.querySelector('textarea')?.setAttribute('aria-label','Enter one es command')
  let line = '', locked = false
  term.onData(data => {
    if (locked || data.startsWith('\x1b')) return
    for (const c of data.slice(0,256)) {
      if (c==='\r' || c==='\n') {
        const command = line
        line = ''
        submit(command)
        return
      }
      if (c==='\x7f' || c==='\b') {
        if (line) {line=line.slice(0,-1);term.write('\b \b')}
      } else if (/^[ -~]$/.test(c) && line.length < 256) {
        line+=c
        term.write(c)
      }
    }
  })
  return {
    lock: value => { locked=value },
    show(text) {
      line=''
      const safe = text.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,'�').replaceAll('\n','\r\n')
      term.write('\x1b[3J\x1b[2J\x1b[H'+safe+'\r\n\r\n\x1b[33mes > \x1b[0m')
    },
    focus: () => term.focus()
  }
}
