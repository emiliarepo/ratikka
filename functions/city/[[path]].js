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
  // Keep the legacy inventory for old clients. A bad revision or a missing
  // object never falls back to another release (including the legacy keys).
  const key = raw.join('/')
  const match = /^(?:r\/([a-f0-9]{64})\/)?(.+)$/.exec(key)
  if (!match) return null
  const [, revision, name] = match
  const bundle = /^(?:paths|timetable|network|horizon|kartta|minimap|piers|traffic|walkers|marine|signals|metro)\.rc$/
  const tile = /^tiles\/-?\d+_-?\d+\.rc$/
  const known = ['city.json', 'fronts.json', 'map.webp'].includes(name)
  const regional = /^(?:service\.rc|(?:matinkyla|kivenlahti|vuosaari|mellunmaki)\.json)$/
  const archive = /^trunk\/(?:(?:release|city)\.json|metro(?:-world)?\.rc|tiles\/(?:-41_-3|24_-15|28_-2[12]|36_-23|37_-2[34]|38_-2[45])\.rc)$/
  const pinned = revision && (name === 'release.json' || name === 'metro-world.rc' || regional.test(name) || archive.test(name))
  if (!known && !bundle.test(name) && !tile.test(name) && !pinned) return null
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
