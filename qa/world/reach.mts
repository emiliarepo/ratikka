// Get from every door and Metro entrance to a street.
import type {World,Point} from './ground.mjs'
import {stride,type Stop} from './walk.mjs'
import {landings,metroEntrances,type Landing} from './doors.mjs'

const STEP=.4,NEAR=8,MOST=60000
type Cell=[key:string,p:Point]

/** Streets in square bins, to find the nearest and to know when somebody stands on one. */
export class Streets{
  private readonly bins=new Map<number,[number,number][]>()
  constructor(lines:readonly (readonly number[])[]){
    for(const p of lines)for(let i=3;i<p.length;i+=2){
      const n=Math.ceil(Math.hypot(p[i-1]-p[i-3],p[i]-p[i-2])/2)||1
      for(let k=0;k<=n;k++)this.add(p[i-3]+(p[i-1]-p[i-3])*k/n,p[i-2]+(p[i]-p[i-2])*k/n)
    }
  }
  private readonly known=new Map<number,number>()
  /** The same to the metre, once for each place. */
  about(x:number,z:number){
    const key=Math.round(x)+65536*Math.round(z)
    let d=this.known.get(key)
    if(d===undefined)this.known.set(key,d=this.distance(Math.round(x),Math.round(z)))
    return d
  }
  private add(x:number,z:number){
    const key=Math.floor(x/NEAR)+65536*Math.floor(z/NEAR),row=this.bins.get(key)
    if(row)row.push([x,z])
    else this.bins.set(key,[[x,z]])
  }
  /** Distance to the nearest street within `rings` bins. */
  distance(x:number,z:number,rings=30){
    const i=Math.floor(x/NEAR),k=Math.floor(z/NEAR)
    let best=Infinity
    for(let r=0;r<=rings&&best>(r-1)*NEAR;r++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
      if(Math.max(Math.abs(a),Math.abs(b))!==r)continue
      for(const [u,v] of this.bins.get(i+a+65536*(k+b))??[])best=Math.min(best,Math.hypot(u-x,v-z))
    }
    return best
  }
}

/** Walk out from a place, always from the spot nearest to a street, until somebody stands on one. Returns what stopped them. */
export function escape(world:World,streets:Streets,start:Point,free:Set<string>):{out:boolean;spots:number;nearest:Point;stop?:Stop}{
  const id=(p:Point)=>[Math.round(p[0]/STEP),Math.round(p[2]/STEP),Math.round(p[1]/1.2)].join()
  // Queues by whole metres to the street.
  const queue:Cell[][]=[],seen=new Map<string,string>()
  let least=Infinity,nearest=start,stop:Stop|undefined
  const push=(p:Point,from:string)=>{
    const key=id(p)
    if(seen.has(key))return
    seen.set(key,from)
    const d=Math.min(400,streets.about(p[0],p[2]))
    if(d<least){least=d;nearest=p}
    ;(queue[Math.floor(d)]??=[]).push([key,p])
  }
  push(start,'')
  for(let spots=0;spots<MOST;spots++){
    const row=queue.find(q=>q?.length)
    if(!row)break
    const [key,p]=row.pop()!
    if(free.has(key)||streets.about(p[0],p[2])<2&&Math.abs(p[1]-world.bare(p[0],p[2]))<.5){
      for(let k:string|undefined=key;k;k=seen.get(k))free.add(k)
      return {out:true,spots,nearest:p}
    }
    for(const [dx,dz] of [[STEP,0],[-STEP,0],[0,STEP],[0,-STEP]]){
      const q=stride(world,p,p[0]+dx,p[2]+dz)
      if(Array.isArray(q))push(q,key)
      else if(q.why==='edge')return {out:true,spots,nearest:p}
      else if(p===nearest)stop=q
    }
  }
  return {out:false,spots:seen.size,nearest,stop}
}

/** Stops and entrances from which nobody comes to a street. The doors of one train share their platform. */
export function* trapped(world:World,streets:Streets,wanted:(x:number,z:number)=>boolean){
  const free=new Set<string>(),told=new Set<string>(),doors=new Map<string,Landing[]>()
  // One platform is reached from any of its doors, but each part of a long one is told about by itself.
  for(const l of [...landings(world,wanted),...metroEntrances(world,wanted)]){
    const name=l.mode==='metro'?l.stop:[l.stop,l.mode,...l.at].join(),row=doors.get(name)
    if(row)row.push(l)
    else doors.set(name,[l])
  }
  for(const row of doors.values()){
    const tries=row.map(l=>({l,got:null as ReturnType<typeof escape>|null}))
    const out=tries.some(t=>(t.got=escape(world,streets,t.l.at,free)).out),{l:{stop,mode,line,at},got}=tries[0]
    const name=[stop,mode,Math.round(at[0]/40),Math.round(at[2]/40)].join()
    if(out||!got||told.has(name)){yield null;continue}
    told.add(name)
    yield {t:'reach',stop,mode,line,at,spots:got.spots,nearest:got.nearest,why:got.stop?.why,by:got.stop?.id}
  }
}
