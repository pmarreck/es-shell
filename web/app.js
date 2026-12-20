// Elm owns the page. These ports connect it to the worker and device APIs.
const byId = id => document.getElementById(id)
const program = Uint8Array.from(atob(byId('worker').textContent), c => c.charCodeAt(0))
const url = URL.createObjectURL(new Blob([program], {type:'text/javascript'}))
customElements.define('es-terminal',EsTerminal)
const app = Elm.Main.init({node:byId('playground'), flags:JSON.parse(byId('scripts').textContent)})
const dispatch = event => app.ports.received.send(event)
let active
function cancel() {
  if (!active) return
  clearTimeout(active.timer)
  active.worker.terminate()
  active = null
}

function run(id, source, {args,stdin,trace}) {
  cancel()
  if (!Array.isArray(args) || args.length>64 || args.some(arg=>typeof arg!=='string') ||
      typeof stdin!=='string' || typeof trace!=='boolean') throw Error()
  const extra = args.join('\n') + stdin
  if (extra.includes('\0') || new TextEncoder().encode(extra).length>4096) throw Error()
  if (source.includes('\0') || new TextEncoder().encode(source).length > 4096) {
    dispatch({type:'result',id,status:1,text:'Use at most 4096 UTF-8 bytes with no NUL characters.'})
    return
  }
  const worker = new Worker(url)
  const finish = (status,text) => {
    if (active?.worker !== worker) return
    cancel()
    dispatch({type:'result',id,status,text})
  }
  active = {worker,id,timer:setTimeout(()=>finish(1,'Time limit reached.'),5000)}
  worker.onmessage = ({data}) => finish(data?.status,data?.text)
  worker.onerror = event => {
    event.preventDefault()
    finish(1,'Interpreter failed. Check the script and try again.')
  }
  worker.postMessage({source,args,stdin,trace})
}

async function readScript(id) {
  const input=byId('file')
  const file=input.files[0]
  if (!file) return
  input.value=''
  try {
    if (file.size>4096) throw Error()
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if (text.includes('\0')) throw Error()
    dispatch({type:'file',id,ok:true,text})
  } catch {
    dispatch({type:'file',id,ok:false,text:'Choose a UTF-8 script up to 4 KiB without NUL characters.'})
  }
}

function perform({type,id,text,options}) {
  try {
    if (!Number.isSafeInteger(id) || id < 0 || typeof text !== 'string') throw Error()
    switch (type) {
      case 'run': run(id,text,options); break
      case 'read': readScript(id); break
      case 'cancel': if (active?.id === id) cancel(); break
      case 'copy':
        Promise.resolve().then(()=>navigator.clipboard.writeText(text)).then(
          ()=>dispatch({type:'copied',id,ok:true}),
          ()=>dispatch({type:'copied',id,ok:false}))
        break
      case 'selectText': byId('source').select(); break
      case 'focusDemo':
        byId('demo').scrollIntoView({block:'start'})
        byId('program').focus({preventScroll:true})
        break
      default: throw Error()
    }
  } catch {
    cancel()
    dispatch({type:'offline',message:'Browser tools unavailable. Reload the page or run es locally.'})
  }
}

app.ports.perform.subscribe(perform)
window.addEventListener('pagehide',event=>{
  if (event.persisted) return
  app.ports.perform.unsubscribe(perform)
  byId('tty')?.dispose()
  cancel()
  URL.revokeObjectURL(url)
})
