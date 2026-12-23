// Cloudflare Pages Function: serves /city/* directly from the R2 bucket (CITY_BUCKET)
// with edge caching so Pages deployments only upload the ~35 MB client + audio bundle.

import {serveObject} from '../bucket.js'

function cacheControlFor(key) {
  if (key === 'city/city.json' || key === 'city/fronts.json') {
    return 'public, max-age=60, must-revalidate'
  }
  return 'public, max-age=31536000, immutable'
}

function resolveKey(params) {
  const raw = Array.isArray(params.path) ? params.path : params.path ? [params.path] : []
  // A bad revision or a missing object never falls back to another release (including the legacy keys).
  const key = raw.join('/')
  const match = /^(?:r\/([a-f0-9]{64})\/)?(.+)$/.exec(key)
  if (!match) return null
  const [, revision, name] = match
  // A revision holds exactly the files of its reviewed inventory, so the bucket decides which exist.
  // Never list names here: this route would have to be released before a city with a new file.
  const pinned = /^(?:trunk\/)?(?:[a-z][a-z0-9-]*\.(?:json|rc|webp)|tiles\/-?\d+_-?\d+\.rc)$/
  // Clients from before revisions ask for these. The list never grows.
  const legacy = /^(?:(?:city|fronts)\.json|map\.webp|(?:paths|timetable|network|horizon|kartta|piers|traffic|walkers|marine|signals|metro)\.rc|tiles\/-?\d+_-?\d+\.rc)$/
  if (!(revision ? pinned : legacy).test(name)) return null
  return 'city/' + key
}

function serveCity(context, headOnly) {
  const key = resolveKey(context.params)
  return serveObject(context, key, key && cacheControlFor(key), headOnly)
}

export function onRequestGet(context) {
  return serveCity(context, false)
}

export function onRequestHead(context) {
  return serveCity(context, true)
}
