import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const profile=fs.mkdtempSync(path.join(process.env.TMPDIR, 'es-check-'))
const p=spawn('chromium',[...(process.env.IN_NIX_SANDBOX ? ['--no-sandbox'] : []),'--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let loaded, id=0,buf=''
const callbacks=new Map()
p.stdio[4].setEncoding('utf8').on('data',data=>{
 buf+=data
 while(buf.includes('\0')){
 const j=buf.indexOf('\0'),msg=JSON.parse(buf.slice(0,j))
 buf=buf.slice(j+1)
 if (msg.method==="Page.loadEventFired") loaded?.()
 if (msg.method==="Runtime.exceptionThrown") console.error(msg.params.exceptionDetails.text)
 if (msg.method==="Runtime.consoleAPICalled" && msg.params.type==="error") console.error(msg.params.args.map(x=>x.description||x.value))
 if(callbacks.has(msg.id)){callbacks.get(msg.id)(msg);callbacks.delete(msg.id)}
 }
})
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const current=++id
 if(process.env.TRACE_CDP) console.log(current,method,params.expression?.slice(0,60))
 callbacks.set(current,m=>m.error?reject(Error(m.error.message)):resolve(m.result))
 p.stdio[3].write(JSON.stringify({id:current,method,params,sessionId})+'\0')
})

// Step ghostty-web 0.4's 530 ms interval without delaying the render loop.
function controlBlink() {
  const start = window.setInterval, stop = window.clearInterval
  let id = 0
  const ticks = new Map()
  window.setInterval = (fn,ms,...args) => {
    if (ms !== 530) return start(fn,ms,...args)
    ticks.set(--id,fn)
    return id
  }
  window.clearInterval = key => { if (!ticks.delete(key)) stop(key) }
  window.cursorFrame = async step => {
    if (step) for (const tick of ticks.values()) tick()
    await new Promise(requestAnimationFrame)
    // Sample the whole blank cell after "es > " on the initial playlist.
    const tty = document.querySelector('#tty'), canvas = tty.querySelector('canvas')
    const w = canvas.width / Math.max(22, Math.floor(tty.clientWidth/10))
    const h = canvas.height / 8
    const pixels = canvas.getContext('2d').getImageData(5*w,4*h,w,h).data
    let gold = 0
    for (let i=0; i<pixels.length; i+=4) {
      if (pixels[i]===255 && pixels[i+1]===198 && pixels[i+2]===0) gold++
    }
    return [ticks.size, gold / (w*h)]
  }
  // The background tab won't get animation frames. Observe the timer on blur.
  window.onNextBlur = () => new Promise(resolve => {
    window.addEventListener('blur',() => queueMicrotask(() => resolve([document.hasFocus(),ticks.size])),{once:true})
  })
}

try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 const dom=(m,a)=>send(m,a,sessionId)
 const js=async expression=>{
 const r=await dom('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
 return r.result.value
 }
 await dom('Page.enable')
 await dom("Runtime.enable")
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'('+controlBlink.toString()+')()'})
 await dom("Page.addScriptToEvaluateOnNewDocument",{source:"window.terminalFocusCount=0;document.addEventListener('focusin',e=>{if(e.target.closest('#tty')) terminalFocusCount++})"})
 const url = process.argv[2] || pathToFileURL(path.resolve('README.html')).href
 const visit = async suffix => {
   const done = new Promise(resolve => { loaded=resolve })
   const result = await dom("Page.navigate",{url:url+suffix})
   assert.ok(!result.errorText,result.errorText)
   await done
 }
 for (const width of [1360,390]) {
   await dom('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600})
   await visit('?preview='+width)
   assert.equal(await js('document.querySelectorAll("script#frontmatter").length'),1)
   assert.equal(await js('JSON.parse(document.querySelector("#frontmatter").textContent).schema'),1)
   const initial='Play Blue Hour\nPlay Daybreak\nPlay Night Drive'
   assert.equal(await js('document.querySelector("#example").textContent'),initial)
   await js('window.ready')
   const output = () => js('document.querySelector("#output").textContent')
   assert.equal(await output(),initial)
   assert.equal(await js('!!document.querySelector("#tty canvas")'),true)
   assert.equal(await js('!!document.activeElement.closest("#tty")'),width>600)
   if (width < 600) assert.equal(await js("window.terminalFocusCount"),0)
   assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true)
   if (process.env.PREVIEW_DIR) {
     await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
     fs.writeFileSync(path.join(process.env.PREVIEW_DIR,width+'.png'),Buffer.from((await dom('Page.captureScreenshot')).data,'base64'))
   }
   const frame = () => js('cursorFrame(true)')
   const steady = [0,1], visible = [1,1], hidden = [1,0]
   const transparent = 'rgba(0, 0, 0, 0)'
   const focus = selector => js(`document.querySelector("${selector}").focus({preventScroll:true})`)
   const caret = selector => js(`getComputedStyle(document.querySelector("${selector}")).caretColor`)
   const initialFrame = await js('cursorFrame(false)')
   await focus('#tty')
   assert.deepEqual({
     host:await caret('#tty'), keyboard:await caret('#tty textarea'),
     initialFrame, blink:[await frame(),await frame()]
   }, {host:transparent,keyboard:transparent,initialFrame:width<600 ? steady : visible,blink:[hidden,visible]})
   await focus('#tty textarea')
   assert.deepEqual(await frame(),hidden)
   await focus('#source')
   assert.notEqual(await caret('#source'),transparent)
   assert.deepEqual(await frame(),steady)
   assert.deepEqual(await frame(),steady)
   await focus('#tty textarea')
   assert.deepEqual(await frame(),hidden)
   await js('window.blurred = onNextBlur(); void 0')
   const other = await send('Target.createTarget',{url:'about:blank'})
   assert.deepEqual(await js('window.blurred'),[false,0])
   await dom('Page.bringToFront')
   assert.deepEqual(await js('cursorFrame(false)'),visible)
   assert.deepEqual(await frame(),hidden)
   await send('Target.closeTarget',other)
   const click = button => js('document.querySelector("#'+button+'").click();window.ready')
   const execute = async code => {
     await js('document.querySelector("#source").value='+JSON.stringify(code))
     await click('run')
     return output()
   }
   const typeCommand = async command => {
     await js('document.querySelector("#tty textarea").focus()')
     for (const key of [...command,'Enter']) {
       await dom('Input.dispatchKeyEvent',{type:'keyDown',key,text:key==='Enter'?'\r':key,code:key==='Enter'?'Enter':''})
       await dom('Input.dispatchKeyEvent',{type:'keyUp',key})
     }
     await js('window.ready')
     return output()
   }
   assert.equal(await typeCommand('echo $#tracks'),initial+'\n3')
   assert.equal(await typeCommand('echo $tracks(3 1)'),initial+'\nNight Drive Blue Hour')
   const examples = await js('Array.from(document.querySelectorAll("#examples article"), a=>[a.querySelector("pre code").textContent, a.querySelector("samp").textContent])')
   assert.ok(examples.length >= 3, 'Three more runnable examples')
   const choose = index => js('document.querySelector("#program").selectedIndex='+index+';document.querySelector("#program").dispatchEvent(new Event("change"));window.ready')
   for (const [index,[script,expected]] of examples.entries()) {
     await js('document.querySelectorAll("#examples article button")['+index+'].click();window.ready')
     assert.equal(await js('document.querySelector("#program").selectedIndex'),index+1)
     assert.equal(await js('document.querySelector("#source").value'),script)
     assert.equal(await output(),expected)
   }
   await choose(examples.length+1)
   assert.equal(await js('document.querySelector("#source").value'),'')
   await js('document.querySelector("#source").focus()')
   await dom('Input.insertText',{text:"echo "+'a'.repeat(4096)})
   await click('run')
   assert.match(await output(),/4096 UTF-8 bytes/, 'Refuse oversized pastes in full')
   const custom = "fn twice f { $f; $f }\ntwice { echo 'one two' }"
   assert.equal(await execute(custom),'one two\none two')
   await choose(0)
   assert.equal(await output(),initial)
   await choose(examples.length+1)
   assert.equal(await js('document.querySelector("#source").value'),custom)
   await click('reset')
   assert.equal(await js('document.querySelector("#source").value'),'')
   await choose(0)
   assert.equal(await execute("x = ('blue sky' clouds)\necho $#x $x(1)"),'2 blue sky')
   assert.equal(await execute("echo test > demo.txt\necho *.txt"),'demo.txt')
   assert.equal(await execute("echo *.txt"),'*.txt')
   assert.match(await execute('no-such-command'),/not found|cannot|No such/i)
   assert.match(await execute('while {true} {echo abcdefghi}'),/limit/i)
   await js('document.querySelector("#source").value="while {true} {}";document.querySelector("#run").click();document.querySelector("#stop").click()')
   assert.match(await output(),/Stopped/)
   await click('reset')
   assert.equal(await output(),initial)
   assert.equal(await js('getComputedStyle(document.querySelector("summary")).cursor'),'pointer')
   await visit('?linked='+width+'#prompt')
   await js('window.ready')
   assert.equal(await js('window.terminalFocusCount'),0)
   assert.deepEqual(await frame(),steady)
   await dom('Emulation.setScriptExecutionDisabled',{value:true})
   await visit('?static='+width+'#demo')
   assert.equal(await js('document.querySelector("#example").textContent'),initial)
   assert.equal(await js('document.querySelector("#example").offsetHeight>0 && document.documentElement.scrollWidth<=innerWidth'),true)
   assert.equal(await js('document.querySelectorAll("#examples article samp").length'),examples.length)
   assert.match(await js('document.querySelector("#prompt").innerText'),/mix> exit/)
   assert.match(await js('document.querySelector("#history").innerText'),/Plan 9/)
   await dom('Emulation.setScriptExecutionDisabled',{value:false})
   console.log('Passed interactive and static README at', width)
 }
 // Focusing the hidden keyboard input must not move the canvas under a drag.
 await dom('Emulation.setDeviceMetricsOverride',{width:1360,height:860,deviceScaleFactor:1,mobile:false})
 await visit('?selection#demo')
 await js('window.ready')
 const [x,y,scroll,cell] = await js(`(() => {
   Object.defineProperty(navigator,'clipboard',{value:{
     writeText:async text => { window.copied = text }
   }})
   const canvas = document.querySelector('#tty canvas')
   canvas.scrollIntoView({block:'start'})
   const rect = canvas.getBoundingClientRect()
   // Cross five cell boundaries even if the sandbox has a different font.
   const columns = Math.max(22,Math.floor(canvas.parentElement.clientWidth/10))
   return [rect.left+3, rect.top+7, scrollY, rect.width/columns]
 })()`)
 assert.ok(scroll > 0)
 const positions = []
 for (const [type,offset] of [['mousePressed',0],['mouseMoved',5*cell],['mouseReleased',5*cell]]) {
   await dom('Input.dispatchMouseEvent',{type,x:x+offset,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
   positions.push(await js('scrollY'))
 }
 assert.deepEqual({positions,copied:await js('window.copied')},
   {positions:[scroll,scroll,scroll],copied:'Play B'})
 console.log('Selected Play B without moving the page at scrollY',scroll,'cell width',cell)
} finally {await send('Browser.close')}
