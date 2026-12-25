// The map and the height survey that the map checks on GitHub read. Players never load them.
// Every set lies under the digest of its own list of files, so it never changes.

import {serveObject} from '../bucket.js'

const FILE = /^[a-f0-9]{64}\/(?:release\.json|manifest\.json|README\.txt|ways\.jsonl\.gz|survey-\d{3}\.tif)$/

function serveCheckData(context, headOnly) {
  const path = context.params.path
  const name = Array.isArray(path) ? path.join('/') : path || ''
  return serveObject(context, FILE.test(name) ? 'checks/' + name : null, 'public, max-age=31536000, immutable', headOnly)
}

export function onRequestGet(context) {
  return serveCheckData(context, false)
}

export function onRequestHead(context) {
  return serveCheckData(context, true)
}
