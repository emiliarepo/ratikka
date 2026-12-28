import {blocks,pack,type PathsReply,type PathsRequest} from './paths.js'

const post=(value:PathsReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
self.onmessage=({data}:MessageEvent<PathsRequest>)=>{
  pack(data).then(parcel=>post({parcel},parcel?blocks(parcel):[]),(error:unknown)=>post({error:String(error)}))
}
