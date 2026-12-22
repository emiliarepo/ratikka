// The trailer of the front page, too large for Pages and for Git. A new cut gets a new number.

import {serveObject} from '../bucket.js'

function serveFilm(context, headOnly) {
  const path = context.params.path
  const name = Array.isArray(path) ? path.join('/') : path || ''
  const key = /^trailer-\d+(?:-phone)?\.mp4$/.test(name) ? 'film/' + name : null
  return serveObject(context, key, 'public, max-age=31536000, immutable', headOnly)
}

export function onRequestGet(context) {
  return serveFilm(context, false)
}

export function onRequestHead(context) {
  return serveFilm(context, true)
}
