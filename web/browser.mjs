import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {verifyRenderer} from './renderer-check.mjs'
const profile=fs.mkdtempSync(path.join(process.env.TMPDIR, 'es-check-'))
const p=spawn('chromium',[...(process.env.IN_NIX_SANDBOX ? ['--no-sandbox'] : []),'--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let loaded, id=0,buf=''
const errors=[]
const callbacks=new Map()
p.stdio[4].setEncoding('utf8').on('data',data=>{
 buf+=data
 while(buf.includes('\0')){
 const j=buf.indexOf('\0'),msg=JSON.parse(buf.slice(0,j))
 buf=buf.slice(j+1)
 if (msg.method==="Page.loadEventFired") loaded?.()
 if (msg.method==="Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)
 if (msg.method==="Runtime.consoleAPICalled" && msg.params.type==="error") errors.push(msg.params.args.map(x=>x.description||x.value))
 if(callbacks.has(msg.id)){callbacks.get(msg.id)(msg);callbacks.delete(msg.id)}
 }
})
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const current=++id
 if(process.env.TRACE_CDP) console.log(current,method,params.expression?.slice(0,60))
 callbacks.set(current,m=>m.error?reject(Error(m.error.message)):resolve(m.result))
 p.stdio[3].write(JSON.stringify({id:current,method,params,sessionId})+'\0')
})

// Control the pulse's clock, leaving the actual Ghostty render loop running.
function controlPulse() {
  let now = 0
  performance.now = () => now
  function pixel() {
    const tty=document.querySelector('#tty'), canvas=tty.querySelector('canvas')
    const w=canvas.width/tty.term.cols, h=canvas.height/tty.term.rows
    const pixels=canvas.getContext('2d').getImageData(5*w,4*h,w,h).data
    // Every pixel of this empty insertion cell must have the same color.
    if (!pixels.every((v,i)=>v===pixels[i%4])) throw Error('Partial block')
    return Array.from(pixels.slice(0,3))
  }
  window.cursorFrame = async elapsed => {
    now+=elapsed
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return pixel()
  }
  window.onNextBlur = () => new Promise(resolve=>{
    window.addEventListener('blur',()=>queueMicrotask(()=>resolve([document.hasFocus(),pixel()])),{once:true})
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
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'('+controlPulse.toString()+')()'})
 await dom("Page.addScriptToEvaluateOnNewDocument",{source:"window.terminalFocusCount=0;document.addEventListener('focusin',e=>{if(e.target.closest('#tty')) terminalFocusCount++})"})
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'('+installChecks.toString()+')()'})
 const url = process.argv[2] || pathToFileURL(path.resolve('README.html')).href
 const visit = async suffix => {
   const done = new Promise(resolve => { loaded=resolve })
   const result = await dom("Page.navigate",{url:url+suffix})
   assert.ok(!result.errorText,result.errorText)
   await done
 }
 for (const width of [1360,390,320,3440]) {
   await dom('Emulation.setDeviceMetricsOverride',{width,height:width===3440?1440:900,deviceScaleFactor:1,mobile:width<600})
   await visit('?preview='+width)
   assert.equal(await js('document.querySelectorAll("script#frontmatter").length'),1)
   assert.equal(await js('JSON.parse(document.querySelector("#frontmatter").textContent).schema'),1)
   const initial='Play Blue Hour\nPlay Daybreak\nPlay Night Drive'
   await js('window.ready')
   assert.equal(await js('document.querySelector("#state").textContent'),'Exit 0 · Local Wasm')
   const output = () => js('document.querySelector("#output").textContent')
   assert.equal(await output(),initial)
   assert.equal(await js('!!document.querySelector("#tty canvas")'),true)
   assert.equal(await js(`(() => {
     const tty=document.querySelector('#tty')
     const stack=getComputedStyle(tty).getPropertyValue('--mono').trim()
     return document.fonts.status==='loaded' && stack==='"Berkeley Mono", ui-monospace, monospace'
       && tty.term.options.fontFamily===stack
       && [...document.querySelectorAll('code,pre,textarea,select,input,#keys')].every(el=>
         getComputedStyle(el).fontFamily.replaceAll(', ',',')===stack.replaceAll(', ',','))
   })()`),true)
   assert.equal(await js(`(() => {
     const credit=document.querySelector('footer a[href="https://usgraphics.com/products/berkeley-mono"]')
     return credit?.textContent==='Berkeley Mono' && credit.offsetWidth>0 &&
       credit.getBoundingClientRect().right<=innerWidth && credit.parentNode.textContent.includes('U.S. Graphics Company')
   })()`),true)
   assert.equal(await js('!!document.activeElement.closest("#tty")'),width>600)
   if (width < 600) assert.equal(await js("window.terminalFocusCount"),0)
   assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true)
   assert.equal(await js('document.querySelector("#tty canvas").clientWidth<=document.querySelector("#tty").clientWidth'),true)
   assert.equal(await js('Array.from(document.querySelectorAll("button:enabled,select:enabled,a,summary")).every(e=>getComputedStyle(e).cursor==="pointer")'),true)
   if (process.env.PREVIEW_DIR) {
     await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
     fs.writeFileSync(path.join(process.env.PREVIEW_DIR,width+'.png'),Buffer.from((await dom('Page.captureScreenshot')).data,'base64'))
   }
   const frame = elapsed => js('cursorFrame('+elapsed+')')
   const full = [255,198,0], bare = [25,53,73]
   const transparent = 'rgba(0, 0, 0, 0)'
   const focus = selector => js(`document.querySelector("${selector}").focus({preventScroll:true})`)
   const caret = selector => js(`getComputedStyle(document.querySelector("${selector}")).caretColor`)
   assert.equal(await caret('#tty'),transparent)
   assert.equal(await caret('#tty textarea'),transparent)
   assert.notEqual(await caret('#source'),transparent)
   assert.equal(await js('document.querySelector("#tty").term.options.cursorBlink'),false)
   assert.deepEqual(await frame(0),full)
   assert.deepEqual(await frame(500),width<600 ? full : bare)
   await focus('#source')
   assert.deepEqual(await frame(0),full)
   assert.deepEqual(await frame(500),full)
   await focus('#tty')
   for (const [i,fraction] of [1,.5,0,.5,1].entries()) {
     const color=await frame(i===0?0:250)
     for (let k=0;k<3;k++) {
       const expected=bare[k]+fraction*(full[k]-bare[k])
       assert.ok(Math.abs(color[k]-expected)<=1,'cursor RGB '+color+' at '+i*250+' ms')
     }
   }
   await focus('#tty textarea')
   assert.deepEqual(await frame(500),bare)
   await js('window.blurred = onNextBlur(); void 0')
   const other = await send('Target.createTarget',{url:'about:blank'})
   assert.deepEqual(await js('window.blurred'),[false,full])
   await dom('Page.bringToFront')
   assert.deepEqual(await frame(0),full)
   assert.deepEqual(await frame(500),bare)
   await send('Target.closeTarget',other)
   await dom('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
   assert.deepEqual(await frame(0),full)
   assert.deepEqual(await frame(500),full)
   await dom('Emulation.setEmulatedMedia',{features:[]})
   if (width===3440) assert.ok(await js('document.querySelector("#demo").offsetWidth > 1650 && document.querySelector("#tty").term.rows===18'))
   await checkDisclosure(js,dom,width)
   const click = button => js('document.querySelector("#'+button+'").click();window.ready')
   const execute = async code => {
     await js('edit('+JSON.stringify(code)+')')
     await click('run')
     return output()
   }
   const press = async (...keys) => {
     for (const key of keys) {
       const code=key.length===1?'':key
       const text=key==='Enter'?'\r':key.length===1?key:''
       await dom('Input.dispatchKeyEvent',{type:'keyDown',key,text,code})
       await dom('Input.dispatchKeyEvent',{type:'keyUp',key,code})
     }
   }
   const typeCommand = async command => {
     await focus('#tty textarea')
     await press(...command,'Enter')
     await js('window.ready')
     return output()
   }
   assert.equal(await typeCommand('echo $#tracks'),initial+'\n3')
   assert.equal(await typeCommand('echo $tracks(3 1)'),initial+'\nNight Drive Blue Hour')
   await checkEditing(js,dom,press,output,initial,width)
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
   if (width===1360) {
     await js(`(() => {
       const file=document.querySelector("#file"), input=new DataTransfer()
       input.items.add(new File(["echo $1 $2 <={%read}"],"play.es"))
       file.files=input.files
       file.dispatchEvent(new Event('change'))
       return new Promise(resolve=>{
         const check=()=>document.querySelector('#source').value==="echo $1 $2 <={%read}" ? resolve() : requestAnimationFrame(check)
         check()
       })
     })()`)
     assert.equal(await js('document.querySelector("#state").textContent'),'Edited')
     for(const [field,value] of [['args','two words\n-x'],['stdin','Daybreak\n']]) {
       await js(`document.querySelector("#${field}").value=${JSON.stringify(value)};document.querySelector("#${field}").dispatchEvent(new Event('input'))`)
     }
     await click('run')
     assert.equal(await output(),'two words -x Daybreak')
     await click('trace')
     await click('run')
     assert.equal(await output(),'{echo $1 $2 <={%read}}\ntwo words -x Daybreak')
     await click('reset')
   }
   await js('document.querySelector("#source").focus()')
   await dom('Input.insertText',{text:"echo 'café'"})
   await press('ArrowLeft','!')
   await click('run')
   assert.equal(await output(),'café!')
   await click('reset')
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
   const transcript=Array.from({length:30},(_,i)=>'line'+i)
   assert.equal(await execute(transcript.map(line=>'echo '+line).join('\n')),transcript.join('\n'))
   assert.ok(await js('document.querySelector("#tty").term.wasmTerm.getScrollbackLength()')>0)
   assert.match(await execute('no-such-command'),/not found|cannot|No such/i)
   assert.equal(await execute("echo recovered"),'recovered')
   assert.match(await execute('while {true} {echo abcdefghi}'),/limit/i)
   await js('edit("while {true} {}");document.querySelector("#run").click();document.querySelector("#stop").click();window.ready')
   assert.match(await output(),/Stopped/)
   await click('reset')
   assert.equal(await output(),initial)
   assert.equal(await js('getComputedStyle(document.querySelector("summary")).cursor'),'pointer')
   await visit('?linked='+width+'#prompt')
   await js('window.ready')
   assert.equal(await js('window.terminalFocusCount'),0)
   assert.deepEqual(await frame(500),full)
   assert.equal(await js('location.hash'), '#prompt')
   if (width===1360) {
     const done=new Promise(resolve=>{loaded=resolve})
     await dom('Page.reload',{ignoreCache:true})
     await done
     await js('window.ready')
     assert.deepEqual(await js('[location.hash,terminalFocusCount]'),['#prompt',0])
     await dom('Emulation.setPageScaleFactor',{pageScaleFactor:2})
     assert.equal(await js('visualViewport.scale'),2)
     await dom('Emulation.setPageScaleFactor',{pageScaleFactor:1})
   }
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
   const columns = canvas.parentElement.term.cols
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
 // Worker and port failure paths must be visible and recoverable.
 await js('window.realWorker=window.Worker;window.Worker=class extends realWorker {postMessage(){this.onmessage({data:{status:null,text:"bad"}})}}')
 await js('document.querySelector("#run").click();window.ready')
 assert.match(await js('document.querySelector("#output").textContent'),/Invalid response/)
 await js('window.Worker=window.realWorker;edit("echo healthy");document.querySelector("#run").click();window.ready')
 assert.equal(await js('document.querySelector("#output").textContent'),'healthy')
 // Exercise fresh mounts and compare the glyph under the block to the same
 // font at the actual pixel boundaries, including fractional scaling.
 for (const deviceScaleFactor of [1,1.25,2]) {
   await dom('Emulation.setDeviceMetricsOverride',{width:1360,height:900,deviceScaleFactor,mobile:false})
   await verifyRenderer(js)
 }
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'window.Worker=class {constructor(){throw Error("blocked")}}'})
 await visit('?blocked')
 await js(`new Promise(resolve=>{
   const check=()=>document.querySelector('#demo[role="alert"]') ? resolve() : requestAnimationFrame(check)
   check()
 })`)
 assert.match(await js('document.querySelector("#demo").innerText'),/run es locally/i)
 assert.deepEqual(errors,[])
} finally {await send('Browser.close')}

// Wait for Elm's next paint, then any worker result, without racing a timer.
function installChecks() {
  window.edit = text => {
    const source = document.querySelector('#source')
    source.value = text
    source.dispatchEvent(new Event('input',{bubbles:true}))
  }
  Object.defineProperty(window,'ready',{get:async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const state = document.querySelector('#state')
    if (!state || !state.hasAttribute('data-request')) throw Error('Elm failed to mount')
    if (!['Loading…','Running…'].includes(state.textContent)) return
    await new Promise(resolve=>{
      const observer = new MutationObserver(()=>{
        if (!['Loading…','Running…'].includes(state.textContent)) {
          observer.disconnect()
          resolve()
        }
      })
      observer.observe(document.querySelector('#playground'),{childList:true,characterData:true,subtree:true})
    })
  }})
}

async function checkDisclosure(js,dom,width) {
  const [x,y,right] = await js(`(() => {
    const summary=document.querySelector('#licenses summary')
    summary.scrollIntoView({block:'center'})
    const rect=summary.getBoundingClientRect()
    return [rect.left+12,rect.top+rect.height/2,rect.right-5]
  })()`)
  for(const point of [x,right]) {
    assert.equal(await js('getComputedStyle(document.elementFromPoint('+point+','+y+')).cursor'),'pointer')
  }
  await js('document.querySelector("#licenses summary").focus()')
  assert.equal(await js('document.activeElement.matches("#licenses summary")'),true)
  for(const type of ['keyDown','keyUp']) {
    await dom('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',text:type==='keyDown'?'\r':'',windowsVirtualKeyCode:13})
  }
  assert.equal(await js('document.querySelector("#licenses").open'),true)
  assert.match(await js('document.querySelector("#licenses pre").innerText'),/elm\/browser 1\./)
  assert.match(await js('document.querySelector("#licenses pre").innerText'),/Ghostty adapter v1 and LineEditor v1\s+MIT License\s+Copyright \(c\) 2025 Peter Marreck/)
  if(width<600) {
    await dom('Emulation.setTouchEmulationEnabled',{enabled:true})
    await dom('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await dom('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await dom('Emulation.setTouchEmulationEnabled',{enabled:false})
  } else {
    await js('document.querySelector("#licenses summary").click()')
  }
  await js('window.ready')
  assert.equal(await js('document.querySelector("#licenses").open'),false)
  await js('document.querySelector("#demo").scrollIntoView()')
}

async function checkEditing(js,dom,press,output,initial,width) {
  const reset = async () => {
    await js('document.querySelector("#reset").click();window.ready')
    await js('document.querySelector("#tty textarea").focus({preventScroll:true})')
  }
  const at = async offset => {
    await js('window.ready')
    const [cell,focus] = await js(`(() => {
      const tty=document.querySelector('#tty'), canvas=tty.querySelector('canvas')
      const cols=tty.term.cols, w=canvas.width/cols, h=canvas.height/tty.term.rows
      const index=5+${offset}
      const x=(index%cols)*w, y=Math.min(tty.term.rows-1,4+Math.floor(index/cols))*h
      const pixel=canvas.getContext('2d').getImageData(x,y,1,1).data
      return [Array.from(pixel),tty.contains(document.activeElement)]
    })()`)
    assert.equal(focus,true)
    assert.deepEqual(cell,[255,198,0,255],'Gold insertion block at offset '+offset)
  }
  await reset()
  // Paint the reset cursor before advancing the clock from its new position.
  assert.deepEqual(await js('cursorFrame(0)'),[255,198,0])
  assert.deepEqual(await js('cursorFrame(500)'),[25,53,73])
  await press(...'echo 82 2','ArrowLeft')
  await at(8)
  await press('8')
  await at(9)
  await press('Enter')
  await js('window.ready')
  assert.equal(await output(),initial+'\n82 82')
  await press(...'echo 82 82','Enter')
  await js('window.ready')
  assert.equal(await output(),initial+'\n82 82')
  await press(...'echo axc','ArrowLeft','ArrowUp')
  await js('window.ready')
  assert.equal(await js('document.querySelector("#tty").current.line'),'echo 82 82')
  await press('ArrowDown','Backspace','Delete')
  const request=await js('document.querySelector("#state").dataset.request')
  await js(String.raw`(() => {
    const data=new DataTransfer()
    data.setData('text/plain','b\r\nc')
    document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true}))
  })()`)
  await js('window.ready')
  assert.equal(await js('document.querySelector("#state").dataset.request'),request,'Paste must not run es')
  await press('End','Delete','Home','Backspace','ArrowLeft','ArrowRight','Enter')
  await js('window.ready')
  assert.equal(await output(),initial+'\nabc')
  if (width===1360) {
    const ctrl = async key => {
      for (const type of ['keyDown','keyUp']) {
        await dom('Input.dispatchKeyEvent',{type,key,code:'Key'+key.toUpperCase(),modifiers:2})
      }
    }
    await press(...'hi')
    await ctrl('a')
    await press(...'echo ')
    await ctrl('e')
    await press('!','Enter')
    await js('window.ready')
    assert.equal(await output(),initial+'\nhi!')
    await reset()
    await press(...'echo 82 2','ArrowLeft')
    for (const [wide,rows] of [[1700,12],[3440,18],[width,8]]) {
      await dom('Emulation.setDeviceMetricsOverride',{width:wide,height:900,deviceScaleFactor:1,mobile:false})
      await js(`new Promise(resolve=>{
        const tty=document.querySelector('#tty')
        const fitted=()=>tty.term.rows===${rows} && tty.current.columns===tty.term.cols ? resolve() : requestAnimationFrame(fitted)
        fitted()
      })`)
      await at(8)
      assert.equal(await js('document.querySelectorAll("#tty canvas").length'),1)
    }
    await press('8','Enter')
    await js('window.ready')
    assert.equal(await output(),initial+'\n82 82')
  }
  if (width!==390) return
  await reset()
  const word='a'.repeat(49)
  await press(...'echo '+word,'ArrowLeft')
  await at(53)
  const before=await js('document.querySelector("#tty").term.cols')
  await dom('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:true})
  await js(`new Promise(resolve=>{
    const tty=document.querySelector('#tty')
    const fitted=()=>tty.term.cols < ${before} && tty.current.columns===tty.term.cols ? resolve() : requestAnimationFrame(fitted)
    fitted()
  })`)
  await at(53)
  await js('document.querySelector("#source").focus();document.querySelector("#tty textarea").focus()')
  await at(53)
  await press('z','Enter')
  await js('window.ready')
  assert.equal(await output(),initial+'\n'+word.slice(1)+'za')
  await dom('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:true})
}
