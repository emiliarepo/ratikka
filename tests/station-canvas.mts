export function stationCanvas(){
  return new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
}
export function mockCanvas(){
  const context=stationCanvas()
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
}
