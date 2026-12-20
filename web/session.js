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
      this.listeners = new AbortController()
      this.addEventListener('paste',event=>{
        event.preventDefault()
        event.stopImmediatePropagation()
        const data = event.clipboardData?.getData('text/plain')
        if (data && !this.current.busy) dispatch({type:'paste',data:data.slice(0,4096)})
      },{capture:true,signal:this.listeners.signal})
      const term = this.term = new GhosttyWeb.Terminal({
        cols:this.current.columns,rows:8,fontSize:16,scrollback:500,cursorBlink:false,
        fontFamily:getComputedStyle(this).getPropertyValue('--mono').trim(),
        theme:{background:'#193549',foreground:'#fff',cursor:'#ffc600',yellow:'#ffc600'}
      })
      // open() would focus twice, including once on a deferred timer.
      const focus = term.focus
      term.focus = () => {}
      try { term.open(this) } finally { term.focus = focus }
      this.installCursor()
      this.setAttribute('aria-label','es command prompt')
      this.querySelector('textarea').setAttribute('aria-label','Enter one es command')
      this.input = term.onData(data=>{
        if (!this.current.busy) dispatch({type:'keys',data})
      })
      this.observer = new ResizeObserver(()=>this.fit())
      this.observer.observe(this)
      this.fit()
      dispatch({type:'ready'})
    } catch {
      dispatch({type:'offline',message:'Terminal unavailable. Reload the page or run es locally.'})
    }
  }

  // Ghostty 0.4 calls this pass only when the cursor is visible. Repaint the
  // bare cell first so consecutive frames don't accumulate layers of gold.
  installCursor() {
    const renderer = this.term.renderer
    const block = renderer.renderCursor.bind(renderer)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const options = {signal:this.listeners.signal}
    let since = 0, active = false, lastX = -1, lastY = -1
    const sync = () => {
      active = !motion.matches && !document.hidden && document.hasFocus() && this.matches(':focus-within')
      since = performance.now()
      // A background tab may receive no more animation frames after blur.
      if (!active && renderer.currentBuffer) {
        renderer.render(renderer.currentBuffer,false,this.term.viewportY,this.term,this.term.scrollbarOpacity)
      }
    }
    for (const [target,event] of [[this,'focusin'],[this,'focusout'],[window,'focus'],
      [window,'blur'],[document,'visibilitychange'],[motion,'change']]) {
      target.addEventListener(event,sync,options)
    }
    sync()
    renderer.renderCursor = (x,y) => {
      const now = performance.now()
      if (lastX!==x || lastY!==y) {
        since=now
        lastX=x
        lastY=y
      }
      const u=active ? Math.abs(1-((now-since)%1000)/500) : 1
      const strength=u*u*(3-2*u)
      const cell=renderer.currentBuffer.getLine(y)?.[x]
      if (!cell) return block(x,y)
      const ctx=renderer.ctx
      const {width,height}=renderer.getMetrics()
      ctx.save()
      ctx.fillStyle='#193549'
      ctx.fillRect(x*width,y*height,width,height)
      renderer.renderCellBackground(cell,x,y)
      renderer.renderCellText(cell,x,y)
      ctx.globalAlpha=strength
      block(x,y)
      // Keep the character under the insertion point legible on the block.
      renderer.renderCellText({...cell,fg_r:25,fg_g:53,fg_b:73},x,y)
      ctx.restore()
    }
  }

  fit() {
    const cell = this.term.renderer.getMetrics().width
    const cols = Math.max(10,Math.floor(this.clientWidth / cell))
    const changed = cols !== this.term.cols
    this.term.resize(cols,Number(getComputedStyle(this).getPropertyValue('--rows')))
    if (changed) dispatch({type:'resize',columns:cols})
    this.paint()
  }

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
    this.observer?.disconnect()
    this.listeners?.abort()
    this.input?.dispose()
    this.term?.dispose()
    this.term = null
  }
}
