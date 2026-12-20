// A new Emscripten module and MEMFS for every request. No host mounts.
self.onmessage = async ({data: {source,args,stdin,trace}}) => {
  const input = new TextEncoder().encode(stdin)
  let offset = 0
  const bytes = new Uint8Array(8192)
  let used = 0, status = 0
  const overflow = new Error('Output or virtual file limit reached.')
  const put = byte => {
    if (byte == null) return
    if (used === bytes.length) throw overflow
    bytes[used++] = byte
  }
  try {
    await createEs({
      arguments: [trace ? '-pxc' : '-pc', source, '--', ...args],
      stdin: () => input[offset++] ?? null, stdout: put, stderr: put,
      onExit: code => { status = code },
      preRun: [({FS}) => {
        FS.mkdir('/music')
        FS.chdir('/music')
        // File data lives outside Wasm memory. Bound cumulative writes as
        // well as file creation, including repeated empty redirections.
        let remaining = 65536, nodes = 128
        const {write, mknod} = FS
        FS.write = (stream, buffer, start, length, ...args) => {
          if ((remaining -= length) < 0) throw overflow
          return write(stream, buffer, start, length, ...args)
        }
        FS.mknod = (...args) => {
          if (--nodes < 0) throw overflow
          return mknod(...args)
        }
      }]
    })
    const text = new TextDecoder().decode(bytes.subarray(0, used)).replace(/\n$/, '')
    self.postMessage({text, status})
  } catch (error) {
    self.postMessage({text: error === overflow ? error.message : 'Interpreter stopped. Check the program or reduce its size.', status: 1})
  }
}
