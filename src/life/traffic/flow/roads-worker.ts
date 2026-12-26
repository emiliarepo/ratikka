import {readRoads,type RoadReply,type RoadRequest} from './roads.js'

const post=(value:RoadReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
self.onmessage=({data}:MessageEvent<RoadRequest>)=>{
  try{
    const net=readRoads(data)
    post({net},Object.values(net).map(a=>a.buffer))
  }catch(error){post({error:String(error)})}
}
