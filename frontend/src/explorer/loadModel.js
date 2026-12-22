// Reads the packed files written by explorer_data/build_model.py (see the Pack class in common.py).
export async function loadModel(url, onBytes) {
  // JSON holding a gzipped block of packed number arrays
  const res = await fetch(url)
  if (!res.ok) throw new Error(url + ' ' + res.status)
  const rd = res.body.getReader(),
    parts = []
  let got = 0
  for (;;) {
    const { done, value } = await rd.read()
    if (done) break
    parts.push(value)
    got += value.length
    onBytes && onBytes(got)
  }
  const s = atob(JSON.parse(await new Blob(parts).text()).gz),
    z = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) z[i] = s.charCodeAt(i)
  const buf = await new Response(
    new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
  const C = {
    int8: Int8Array,
    uint8: Uint8Array,
    int16: Int16Array,
    uint16: Uint16Array,
    int32: Int32Array,
    uint32: Uint32Array,
    float32: Float32Array,
  }
  const a = {}
  for (const k in head.arrays) {
    const [t, o, len] = head.arrays[k]
    a[k] = new C[t](buf, 4 + n + o, len)
  }
  return { ...head, ...a }
}
