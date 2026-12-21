// Ghostty owns the canvas and hidden keyboard input. Elm owns the edit buffer.
class EsTerminal extends HTMLElement {
  set frame(next) {
    if (typeof next?.output !== 'string' || typeof next.line !== 'string' ||
        !/^[ -~]{0,256}$/.test(next.line) || typeof next.prefix !== 'string' ||
        ![next.columns,next.row,next.column].every(Number.isSafeInteger) ||
        next.row < 0 || next.column < 0 || next.column >= next.columns ||
        typeof next.busy !== 'boolean') {
      dispatch({type:'offline',message:'The terminal received an invalid frame.'})
      return
    }
    const previous = this.current
    this.current = next
    if (this.term && (!previous || Object.keys(next).some(key=>previous[key]!==next[key]))) this.paint()
  }

  async connectedCallback() {
    try {
      await Promise.all([GhosttyWeb.init(),document.fonts.ready])
      if (!this.isConnected) return
      this.mount()
      dispatch({type:'ready'})
    } catch {
      this.unavailable()
    }
  }

  unavailable() {
    this.dispose()
    dispatch({type:'offline',message:'Terminal unavailable. Reload the page or run es locally.'})
  }

  get rows() {
    return Number(getComputedStyle(this).getPropertyValue('--rows'))
  }

  mount() {
    const focused = this.contains(document.activeElement)
    this.dispose()
    const term = this.term = new GhosttyWeb.Terminal({
      cols:this.current.columns,rows:this.rows,fontSize:16,scrollback:500,
      fontFamily:ghosttyFont,cursorBlink:false,
      theme:{background:'#193549',foreground:'#fff',cursor:'#ffc600',cursorAccent:'#193549',yellow:'#ffc600'}
    })
    this.adapter = openGhostty(term,this,{
      label:'es command prompt',minCols:10,maxCols:1024,
      onFit:columns=>dispatch({type:'resize',columns}),
      onData:data=>{
        if (!this.current.busy) dispatch({type:'keys',data})
      },
      onPaste:data=>{
        if (data && !this.current.busy) dispatch({type:'paste',data:data.slice(0,4096)})
      }
    })
    const keyboard = this.querySelector('textarea')
    keyboard.setAttribute('aria-label','Enter one es command')
    this.listeners = new AbortController()
    const options = {signal:this.listeners.signal}
    // The shared adapter fits columns and fixes rows at open. Only rebuild
    // at height breakpoints. Elm keeps the draft, history and transcript.
    window.addEventListener('resize',()=>{
      if (this.rows !== term.rows) {
        try { this.mount() } catch { this.unavailable() }
      }
    },options)
    // Flush the adapter's steady cursor before a background tab stops painting.
    const flush = () => {
      const r = term.renderer
      if (r.currentBuffer) r.render(r.currentBuffer,false,term.viewportY,term,term.scrollbarOpacity)
    }
    window.addEventListener('blur',flush,options)
    document.addEventListener('visibilitychange',flush,options)
    this.paint()
    if (focused) keyboard.focus({preventScroll:true})
  }

  // Write the transcript directly to keep scrollback and long Unicode output.
  // The adapter's compact frame API only displays the visible rows.
  paint() {
    const {output,line,prefix,columns,row,column,busy} = this.current
    const {cols,rows} = this.term
    // Wait for Elm to position the editor at the new width.
    if (cols !== columns) return
    // Fresh runs clear scrollback. No program output can issue VT commands.
    const safe = output.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,'�').replaceAll('\n','\r\n')
    const full = prefix + line
    const start = Math.max(0,row-rows+1)
    const end = Math.min(start+rows-1,Math.floor(full.length/cols))
    let buffer = '\x1b[3J\x1b[2J\x1b[H'+safe+'\r\n\r\n'
    for (let i=start;i<=end;i++) {
      if (i>start) buffer+='\r\n'
      const part=full.slice(i*cols,(i+1)*cols)
      buffer+=i===0 ? '\x1b[33m'+prefix+'\x1b[0m'+part.slice(prefix.length) : part
    }
    buffer+='\r'
    if (end>row) buffer+='\x1b['+(end-row)+'A'
    if (column) buffer+='\x1b['+column+'C'
    this.term.write(buffer)
    if (!busy && !this.started) {
      this.started=true
      if (document.activeElement===document.body && !location.hash &&
          matchMedia('(min-width: 981px)').matches && !matchMedia('(pointer: coarse)').matches) {
        this.focus({preventScroll:true})
      }
    }
  }

  disconnectedCallback() { this.dispose() }

  dispose() {
    this.listeners?.abort()
    if (this.adapter) this.adapter.dispose()
    else this.term?.dispose()
    this.adapter = null
    this.term = null
  }
}
