import {growLump,type Lump} from './lumps.js'

self.onmessage=({data}:MessageEvent<Lump>)=>{
  const grown=growLump(data)
  self.postMessage(grown,{transfer:[grown.rows.buffer,grown.shapes.buffer]})
}
