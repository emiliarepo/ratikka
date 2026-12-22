"""Small headless check for the emitted Blob worker. Requires the local city."""
from browser import ROOT, serve, sync_playwright

CHECK = """async () => {
  const {TileReader,file} = await import('/town/ground/files.js')
  const {hydrate} = await import('/town/ground/spatial.js')
  const reader = new TileReader()
  const worker = reader.worker
  if (!worker) throw Error('module worker unavailable')
  let replies = 0
  const reply = worker.onmessage
  worker.onmessage = event => { replies++; reply.call(worker,event) }
  try {
    const [tile,other] = await Promise.all([reader.read('0_0'),reader.read('-1_-1')])
    if (replies !== 2 || reader.worker !== worker || reader.jobs.size ||
        other.key !== '-1_-1' || tile.key !== '0_0' || !tile.edgePixels || !tile.buildings.length)
      throw Error(JSON.stringify([replies,reader.worker===worker,reader.jobs.size,other.key,tile.key,!!tile.edgePixels,tile.buildings.length]))
    const expected = hydrate(await file('tiles/0_0.rc'))
    function equal(a,b) {
      if (a.constructor !== b.constructor || a.length !== b.length || a.some((x,i)=>x!==b[i]))
        throw Error('buffer mismatch')
    }
    for (const k of ['h','ground','blocked']) equal(tile[k],expected[k])
    equal(tile.edgePixels.data,expected.edgePixels.data)
    if (tile.buildings.length !== expected.buildings.length) throw Error('missing buildings')
    tile.buildings.forEach((b,i)=>equal(b.tri,expected.buildings[i].tri))
    const error = await reader.read('broken').then(()=>'', e=>e.message)
    if (!error.includes('RC format') || reader.jobs.size || replies !== 3)
      throw Error('worker error not propagated')
    const plain = await reader.read('plain')
    equal(plain.h,tile.h)
    if (replies !== 4 || reader.worker !== worker) throw Error('worker did not recover')
    const meta = await file('city.json')
    if (meta.tileSize !== 192) throw Error('bad city metadata')
    return {replies, triangles:tile.buildings.reduce((n,b)=>n+b.tri.length/9,0)}
  } finally { worker.terminate() }
}"""

FALLBACK = """async () => {
  const {TileReader} = await import('/town/ground/files.js')
  const reader = new TileReader()
  const tile = await reader.read('0_0')
  if (reader.worker || reader.jobs.size || tile.key !== '0_0' || !tile.edgePixels)
    throw Error('worker restriction did not fall back to main-thread decoding')
  return tile.key
}"""

if __name__ == '__main__':
    import gzip
    root = ROOT / 'web'
    plain = gzip.decompress((root / 'city/tiles/0_0.rc').read_bytes())
    with serve(root) as origin, sync_playwright() as pw:
        for engine in (pw.chromium, pw.webkit):
            options = {'channel':'chromium'} if engine == pw.chromium else {}
            with engine.launch(headless=True, **options) as browser:
                page = browser.new_page()
                page.route('**/tiles/broken.rc', lambda r: r.fulfill(body='{}'))
                page.route('**/tiles/plain.rc', lambda r: r.fulfill(body=plain))
                page.goto(origin + '/city/city.json')
                result = page.evaluate(CHECK)
                page.route('**/blocked.html', lambda r: r.fulfill(
                    content_type='text/html', body='<!doctype html>',
                    headers={'Content-Security-Policy': "worker-src 'none'"}))
                page.goto(origin + '/blocked.html')
                print(engine.name, result, 'fallback', page.evaluate(FALLBACK))
