// Cloudflare Pages Function: serves /city/* directly from the R2 bucket (CITY_BUCKET)
// with edge caching so Pages deployments only upload the ~35 MB client + audio bundle.

const CONTENT_TYPES = {
  json: 'application/json; charset=utf-8',
  webp: 'image/webp',
  rc: 'application/octet-stream',
}

function contentTypeFor(key) {
  const dot = key.lastIndexOf('.')
  if (dot < 0) return 'application/octet-stream'
  return CONTENT_TYPES[key.slice(dot + 1).toLowerCase()] || 'application/octet-stream'
}

function cacheControlFor(key) {
  if (key === 'city/city.json' || key === 'city/fronts.json') {
    return 'public, max-age=60, must-revalidate'
  }
  return 'public, max-age=31536000, immutable'
}

function resolveKey(params) {
  const raw = Array.isArray(params.path) ? params.path : params.path ? [params.path] : []
  // Keep the legacy inventory for old clients. A bad revision or a missing
  // object never falls back to another release (including the legacy keys).
  const key = raw.join('/')
  const match = /^(?:r\/([a-f0-9]{64})\/)?(.+)$/.exec(key)
  if (!match) return null
  const [, revision, name] = match
  const bundle = /^(?:paths|timetable|network|horizon|kartta|piers|traffic|walkers|marine|signals|metro)\.rc$/
  const tile = /^tiles\/-?\d+_-?\d+\.rc$/
  const known = ['city.json', 'fronts.json', 'map.webp'].includes(name)
  const regional = /^(?:service\.rc|(?:matinkyla|kivenlahti|vuosaari|mellunmaki)\.json)$/
  const archive = /^trunk\/(?:(?:release|city)\.json|metro(?:-world)?\.rc|tiles\/(?:-41_-3|24_-15|28_-2[12]|36_-23|37_-2[34]|38_-2[45])\.rc)$/
  const pinned = revision && (name === 'release.json' || name === 'metro-world.rc' || regional.test(name) || archive.test(name))
  if (!known && !bundle.test(name) && !tile.test(name) && !pinned) return null
  return 'city/' + key
}

async function serveCity(context, headOnly) {
  const bucket = context.env && context.env.CITY_BUCKET
  if (!bucket) {
    return new Response('CITY_BUCKET R2 binding is not configured', {status: 500})
  }
  const key = resolveKey(context.params)
  if (!key) return new Response('Not found', {status: 404})

  const cache = caches.default
  const cacheReq = new Request(context.request.url, {method: 'GET'})
  if (!headOnly) {
    const cached = await cache.match(cacheReq)
    if (cached) return cached
  }

  const obj = headOnly ? await bucket.head(key) : await bucket.get(key)
  if (!obj) return new Response('Not found', {status: 404})

  const headers = new Headers()
  headers.set('Content-Type', contentTypeFor(key))
  headers.set('Cache-Control', cacheControlFor(key))
  headers.set('X-Content-Type-Options', 'nosniff')
  if (obj.httpEtag) headers.set('ETag', obj.httpEtag)
  if (typeof obj.size === 'number') headers.set('Content-Length', String(obj.size))

  if (headOnly) {
    return new Response(null, {status: 200, headers})
  }

  const response = new Response(obj.body, {status: 200, headers})
  context.waitUntil(cache.put(cacheReq, response.clone()))
  return response
}

export function onRequestGet(context) {
  return serveCity(context, false)
}

export function onRequestHead(context) {
  return serveCity(context, true)
}
