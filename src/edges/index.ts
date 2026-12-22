// Pure data, no renderer lifetime or texture cache. Ground remains authoritative.
type Grid = string | Uint8Array
interface EdgeTile {factor:number; ground:Grid; edges?:Grid}

export function decodeBase64(value:string) {
  const codec: {fromBase64?:(s:string)=>Uint8Array<ArrayBuffer>} & Uint8ArrayConstructor = Uint8Array
  if(codec.fromBase64)return codec.fromBase64(value)
  const binary=atob(value),result=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)result[i]=binary.charCodeAt(i)
  return result
}

function bytes(value:Grid) {
  return typeof value === "string" ? decodeBase64(value) : value
}

export function decodeEdges(tile:EdgeTile) {
  if (!tile.edges) return null
  const size = tile.factor * 192 + 2
  const src = bytes(tile.edges), ground = bytes(tile.ground)
  const n = size * size
  if ((tile.factor !== 1 && tile.factor !== 3) || ground?.length !== n) throw Error('Bad RC edge grid')
  const data = new Uint8Array(n*4)
  let pos = 0
  for (let i = 0; i < n; ++i) {
    if ((i+1)%size && ground[i] !== ground[i+1]) data[i*4] = src[pos++]
  }
  for (let i = 0; i < n-size; ++i) {
    if (ground[i] !== ground[i+size]) data[i*4+1] = src[pos++]
  }
  for (const channel of [2,3]) {
    let i = 0
    while (i < n) {
      const value = src[pos++], end = i + src[pos++] + 1
      if (!(end <= n)) throw Error('Bad RC edge run')
      if (value) for (; i < end; ++i) data[i*4+channel] = value
      else i = end
    }
  }
  if (pos !== src.length) throw Error('Bad RC edge length')
  return {data, width:size, height:size}
}
