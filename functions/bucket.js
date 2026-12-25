// Serves one object of the R2 bucket (CITY_BUCKET) with edge caching. The routes beside this
// file choose the key, so nothing else in the bucket can be asked for.

const CONTENT_TYPES = {
  json: 'application/json; charset=utf-8',
  webp: 'image/webp',
  mp4: 'video/mp4',
  rc: 'application/octet-stream',
}

function contentTypeFor(key) {
  // The only .rc file that is plain text. As JSON it is compressed on the way, from 1.4 to 0.2 MB.
  if (key.endsWith('/metro-world.rc')) return CONTENT_TYPES.json
  const dot = key.lastIndexOf('.')
  if (dot < 0) return 'application/octet-stream'
  return CONTENT_TYPES[key.slice(dot + 1).toLowerCase()] || 'application/octet-stream'
}

// One range with a start. Anything else gets the whole file, as HTTP allows.
function simpleRange(header) {
  const match = /^bytes=(\d{1,12})-(\d{1,12})?$/.exec(header ?? '')
  if (!match) return null
  const offset = Number(match[1])
  if (match[2] === undefined) return {header, options: {offset}}
  const length = Number(match[2]) - offset + 1
  return length > 0 ? {header, options: {offset, length}} : null
}

async function store(bucket, key, cache, cacheReq, sent) {
  const whole = await bucket.get(key)
  if (!whole) return
  const headers = new Headers(sent)
  headers.delete('Content-Range')
  headers.set('Content-Length', String(whole.size))
  await cache.put(cacheReq, new Response(whole.body, {status: 200, headers}))
}

export async function serveObject(context, key, cacheControl, headOnly) {
  const bucket = context.env && context.env.CITY_BUCKET
  if (!bucket) {
    return new Response('CITY_BUCKET R2 binding is not configured', {status: 500})
  }
  if (!key) return new Response('Not found', {status: 404})

  const cache = caches.default
  const cacheReq = new Request(context.request.url, {method: 'GET'})
  // The game reads the terrain at the start of horizon.rc first, and Safari asks for films in parts.
  const range = headOnly ? null : simpleRange(context.request.headers.get('Range'))
  if (!headOnly) {
    // The cache cuts a stored file to the requested range by itself.
    const cached = await cache.match(range ? new Request(cacheReq, {headers: {Range: range.header}}) : cacheReq)
    if (cached) return cached
  }

  const obj = headOnly ? await bucket.head(key) : await bucket.get(key, range ? {range: range.options} : undefined)
  if (!obj) return new Response('Not found', {status: 404})

  const headers = new Headers()
  headers.set('Content-Type', contentTypeFor(key))
  headers.set('Cache-Control', cacheControl)
  headers.set('X-Content-Type-Options', 'nosniff')
  if (obj.httpEtag) headers.set('ETag', obj.httpEtag)
  if (typeof obj.size === 'number') headers.set('Content-Length', String(obj.size))

  if (headOnly) {
    return new Response(null, {status: 200, headers})
  }

  if (range) {
    const {offset} = range.options
    if (offset >= obj.size) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${obj.size}`}})
    const length = Math.min(range.options.length ?? obj.size, obj.size - offset)
    headers.set('Content-Length', String(length))
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`)
    // Only a whole file can be cached. Store it for the next reader.
    context.waitUntil(store(bucket, key, cache, cacheReq, headers))
    return new Response(obj.body, {status: 206, headers})
  }

  const response = new Response(obj.body, {status: 200, headers})
  context.waitUntil(cache.put(cacheReq, response.clone()))
  return response
}
