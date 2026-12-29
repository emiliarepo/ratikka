import {list,numbers,record} from '../../../core/rc.js'

export interface Flight {
  x:number; y:number; z:number; tx:number; tz:number
  source:readonly [string,string]; landing:number
  width:number; rise:number; run:number; count:number
}

export function readFlights(raw:unknown,h:Int16Array,i:number,k:number):Flight[]|undefined {
  if(raw===undefined)return
  if(!list(raw)||raw.length>32)throw Error('Bad stair inventory')
  const owners=new Set<string>(),samples=new Set<number>()
  return raw.map(row=>{
    if(!record(row)||!numbers(row.axis)||row.axis.length!==8||
       !list(row.bed)||row.bed.length>1024)throw Error('Bad stair section')
    const {source,landing=0}=row
    if(!list(source)||source.length!==2||(landing!==0&&landing!==.6))throw Error('Bad stair source or landing')
    const [support,way]=source
    if(typeof support!=='string'||!/^[sw][0-9]+$/.test(support)||typeof way!=='string'||!/^w[0-9]+$/.test(way)||
       support===way||owners.has(support)||owners.has(way))throw Error('Bad or duplicate stair owner')
    owners.add(support);owners.add(way)
    const [x,z,b,c,width,y,top,count]=row.axis
    const length=Math.hypot(b-x,c-z),rise=(top-y)/count,run=length/count
    if(!Number.isInteger(count)||count<1||count>128||rise<.1||rise>.22||
       run<.26||run>1.11||width<1.5||width>7||Math.abs(y)>320||
       [x,b].some(v=>Math.floor(v/192)!==i)||[z,c].some(v=>Math.floor(v/192)!==k))
      throw Error('Bad stair dimensions')
    for(const sample of row.bed){
      if(!numbers(sample)||sample.length!==2||!sample.every(Number.isInteger))
        throw Error('Bad stair bed')
      const [index,cm]=sample
      if(samples.has(index)||index<0||index>=h.length||Math.abs(cm)>32767||Math.abs(cm-h[index])>275)
        throw Error('Bad stair height')
      samples.add(index)
      h[index]=cm
    }
    return {source:[support,way],landing,x,y,z,tx:(b-x)/length,tz:(c-z)/length,width,rise,run,count}
  })
}

export function tread(flights:Flight[],x:number,z:number){
  for(const f of flights){
    const dx=x-f.x,dz=z-f.z
    if(Math.abs(dx*f.tz-dz*f.tx)>f.width/2)continue
    const q=(dx*f.tx+dz*f.tz)/f.run
    if(q>=-f.landing/f.run&&q<=f.count+f.landing/f.run)
      return f.y+(q<0?0:Math.min(f.count,1+Math.floor(q)))*f.rise
  }
}
