import {HalfFloatType,LinearFilter,LinearMipmapLinearFilter,NoColorSpace,RGBAFormat,RepeatWrapping,type Texture} from 'three'
import {StorageArrayTexture,type Node} from 'three/webgpu'
import {Fn,If,Loop,cos,exp,float,globalId,hash,instancedArray,int,localId,log,max,min,mix,pow,select,sin,smoothstep,sqrt,step,storageTexture,texture,uint,uvec2,vec2,vec4,workgroupArray,workgroupBarrier,workgroupId} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {number} from './gpu/nodes.js'
import {lull} from './calm.js'
import {wind} from './wind.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
type I=Node<'int'>
type U=Node<'uint'>

/** The waves of the sea as a real spectrum: what a wind raises over a few kilometres of a shallow bay, and a little old swell. Three
 * squares of water, large, middle and small, each hold the waves of their own lengths and repeat side by side. */
const N=256,LOG=8
/** Metres to a side of each square. They share no common measure, so that the whole never repeats. */
export const SQUARES=[167,37,7.3] as const
/** Metres of the longest wave that belongs to the middle square and to the small one. */
const SPLIT=[4.5,.8] as const
const GRAVITY=9.81,/** Surface tension of water, by its density. */TENSION=7.4e-5,/** Metres of open water before the wind. */FETCH=4000
/** How far crests lean together: 0 gives round hills, and above 1.2 they would fold over. */
const SHARP=1.15
/** The number of the shortest wave that the small square can hold, and the mean square of the slopes of all that are shorter. */
const FINEST=Math.PI*N/SQUARES[2]
export const UNSEEN=.0016
/** Metres of height and of length of the old swell from the open sea. */
const SWELL=.06,ROLL=31
/** Seconds after which all waves stand as they did. */
const AGAIN=2048
/** Seconds that foam stays. */
const LASTS=[3,1.6,.5] as const
/** A crest of each square breaks where the water is squeezed together to less than this share of its room. By the spectrum about a hundredth
 * of the sea is white in a wind of 10 m/s, and a tenth in one of 15. */
const BREAKS=[.785,.61,.52] as const
/** Metres a second over the sea for a `strength` of the one wind of the city. */
export const breeze=(strength:F)=>strength.mul(8.2).add(1).min(17).mul(lull.mul(-.62).add(1)) as unknown as F

const times=(a:V2,b:V2)=>vec2(a.x.mul(b.x).sub(a.y.mul(b.y)),a.x.mul(b.y).add(a.y.mul(b.x)))
/** `a` turned by a quarter: i times a. */
const quarter=(a:V2)=>vec2(a.y.negate(),a.x)
type Cells={element(i:Node):V4&{assign(v:Node):void}}

/** Layer `i` of the picture holds how far square `i` pushes the water to the east, up and to the south, and its foam. Layer `i+3` holds the
 * slope to the east and the south, and the mean squares of both. Of far water a pixel sees the mean, and the squares tell how rough it is. */
export function createWaves(){
  const map=Object.assign(new StorageArrayTexture(N,N,6),{name:'Waves',type:HalfFloatType,format:RGBAFormat,colorSpace:NoColorSpace,wrapS:RepeatWrapping,wrapT:RepeatWrapping,
    minFilter:LinearMipmapLinearFilter,magFilter:LinearFilter,anisotropy:8,generateMipmaps:true}) as unknown as Texture
  /** The spectrum, and what the transform makes of it: two pairs of numbers to a cell, two cells to a place. */
  const cells=instancedArray(N*N*6,'vec4') as unknown as Cells
  /** All sizes of the finished layers but the largest, one after the other, and before them the largest. */
  const starts=Array.from({length:LOG+1},(_,level)=>{let at=0;for(let l=0;l<level;l++)at+=(N>>l)**2;return at})
  const kept=instancedArray((starts[LOG]+1)*6,'vec4') as unknown as Cells,foam=instancedArray(N*N*3,'float') as unknown as {element(i:Node):F&{assign(v:Node):void}}
  const time=number(),dt=number(),speed=breeze(wind.strength as unknown as F)
  const store=(level:number,at:Node,layer:Node,value:Node)=>{
    const node=storageTexture(map as never) as unknown as {setMipLevel(l:number):{depth(d:Node):{store(at:Node,v:Node):void}}}
    node.setMipLevel(level).depth(layer).store(at,value)
  }
  const work=(name:string,fn:()=>void,count:readonly [number,number,number],group:readonly [number,number,number])=>{
    const node=Fn(fn)().compute(count as unknown as number,[...group])
    node.setName(name)
    return node
  }
  const pick=(list:readonly number[],i:I)=>select(i.equal(0),list[0],select(i.equal(1),list[1],list[2])) as unknown as F

  /** The square root of the energy of waves of the number `k` that run at an angle with this cosine to the wind. */
  const energy=(k:F,cosine:F)=>{
    const w=sqrt(k.mul(GRAVITY).add(k.pow(3).mul(TENSION))).toVar(),long=float(GRAVITY*FETCH).div(speed.mul(speed)).toVar()
    const peak=float(22*GRAVITY).div(speed).mul(pow(long,-.33)).toVar(),share=peak.div(w).toVar(),off=w.sub(peak).div(peak.mul(select(w.lessThan(peak),.07,.09))).toVar()
    const s=pow(long,-.22).mul(.076*GRAVITY*GRAVITY).div(w.pow(5)).mul(exp(share.pow(4).mul(-1.25))).mul(pow(3.3,exp(off.mul(off).mul(-.5))))
    // Long waves keep to the wind. The short ones run nearly every way.
    const narrow=pow(share,select(w.lessThan(peak),-5,2.5)).mul(6).clamp(.5,7).toVar(),spread=pow(max(cosine.add(1).mul(.5),1e-6),narrow).mul(sqrt(narrow.add(.5))).mul(.2821)
    const slope=k.mul(k).mul(3*TENSION).add(GRAVITY).div(w.mul(2)),old=2*Math.PI/ROLL,beside=k.sub(old).div(.03)
    const swell=exp(beside.mul(beside).mul(-.5)).div(k).mul(max(cosine,0).pow(8)).mul(SWELL**2/16*1.2/(Math.sqrt(2*Math.PI)*.03))
    // Waves of two or three points would show the squares of the picture. `UNSEEN` holds what is left out here.
    return sqrt(s.mul(slope).div(k).mul(spread).add(swell)).mul(smoothstep(FINEST*.45,FINEST*.8,k).oneMinus())
  }
  const begin=work('Wave spectrum',()=>{
    const at=vec2(globalId.xy as unknown as V2).toVar(),layer=int(globalId.z).toVar(),size=pick(SQUARES,layer).toVar()
    const n=at.sub(step(N/2,at).mul(N)).toVar(),unit=float(2*Math.PI).div(size).toVar(),q=n.mul(unit).toVar(),k=max(q.length(),1e-4).toVar()
    const low=pick([0,2*Math.PI/SPLIT[0],2*Math.PI/SPLIT[1]],layer),high=min(pick([2*Math.PI/SPLIT[0],2*Math.PI/SPLIT[1],1e9],layer),float(Math.PI*N*.98).div(size))
    const one=vec4(0).toVar(),two=vec4(0).toVar()
    If(k.greaterThanEqual(low).and(k.lessThan(high)).and(k.greaterThan(unit.mul(.5))),()=>{
      const pace=2*Math.PI/AGAIN,turn=sqrt(k.mul(GRAVITY).add(k.pow(3).mul(TENSION))).div(pace).round().mul(time).mod(AGAIN).mul(pace).toVar(),along=q.dot(wind.way).div(k).toVar()
      // Each wave has its own height and place, always the same.
      const lot=(p:V2)=>{
        const id=uint(p.y).mul(uint(N)).add(uint(p.x)).add(uint(layer).mul(uint(N*N))).mul(uint(2)).toVar(),far=sqrt(log(max(hash(id),1e-6)).mul(-2)),round=hash(id.add(uint(1))).mul(2*Math.PI)
        return vec2(cos(round),sin(round)).mul(far)
      }
      const mirrored=float(N).sub(at).mod(N),spin=vec2(cos(turn),sin(turn).negate()).toVar(),there=times(lot(mirrored as unknown as V2).mul(energy(k,along.negate())),spin)
      const h=times(lot(at as unknown as V2).mul(energy(k,along)),spin).add(vec2(there.x,there.y.negate())).mul(unit.mul(.5)).toVar(),up=quarter(h).toVar(),d=q.div(k).mul(SHARP).toVar()
      // Real numbers travel in pairs, as `a+ib`.
      const both=(a:V2,b:V2)=>a.add(quarter(b))
      one.assign(vec4(both(up.mul(d.x),up.mul(d.y)),both(h,h.mul(q.x).mul(d.y).negate())))
      two.assign(vec4(both(up.mul(q.x),up.mul(q.y)),both(h.mul(q.x).mul(d.x).negate(),h.mul(q.y).mul(d.y).negate())))
    })
    const cell=uint(at.y).mul(uint(N)).add(uint(at.x)).add(uint(layer).mul(uint(N*N*2))).toVar()
    cells.element(cell).assign(one)
    cells.element(cell.add(uint(N*N))).assign(two)
  },[N/8,N/8,3],[8,8,1])

  /** One group transforms one line of one cell in its own fast memory. */
  const lines=(down:boolean)=>work(down?'Waves down':'Waves across',()=>{
    const own=workgroupArray('vec4',N*2) as unknown as {element(i:Node):V4&{assign(v:Node):void}},j=uint(localId.x).toVar(),line=uint(workgroupId.y),from=uint(workgroupId.z).mul(uint(N*N))
    const place=(i:Node<'uint'>)=>from.add(down?i.mul(uint(N)).add(line):line.mul(uint(N)).add(i))
    for(let r=0;r<4;r++)own.element(j.add(uint(r*N/4))).assign(cells.element(place(j.add(uint(r*N/4)) as unknown as U)))
    workgroupBarrier()
    for(let pass=0;pass<LOG/2;pass++){
      const done=4**pass,read=pass%2*N,write=N-read,part=j.mod(uint(done)).toVar(),angle=float(part).mul(2*Math.PI/(done*4)).toVar()
      const [a,b,c,d]=[0,1,2,3].map(r=>{
        const v=own.element(j.add(uint(r*N/4+read)))
        if(!r)return v.toVar()
        const t=vec2(cos(angle.mul(r)),sin(angle.mul(r))).toVar(),v2=v.toVar()
        return vec4(times(v2.xy,t),times(v2.zw,t)).toVar()
      }) as unknown as [V4,V4,V4,V4]
      const e=a.add(c).toVar(),f=a.sub(c).toVar(),g=b.add(d).toVar(),h=b.sub(d).toVar(),i=vec4(h.y.negate(),h.x,h.w.negate(),h.z).toVar()
      const to=j.div(uint(done)).mul(uint(done*4)).add(part).add(uint(write)).toVar()
      ;[e.add(g),f.add(i),e.sub(g),f.sub(i)].forEach((v,r)=>own.element(to.add(uint(r*done))).assign(v))
      workgroupBarrier()
    }
    for(let r=0;r<4;r++)cells.element(place(j.add(uint(r*N/4)) as unknown as U)).assign(own.element(j.add(uint(r*N/4))))
  },[1,N,6],[N/4,1,1])

  const slot=(level:number,x:Node<'uint'>,y:Node<'uint'>,layer:Node<'uint'>)=>layer.mul(uint(starts[LOG]+1)).add(uint(starts[level])).add(y.mul(uint(N>>level))).add(x)
  const finish=work('Waves and foam',()=>{
    const {x,y,z}=globalId as unknown as {x:U;y:U;z:U},cell=y.mul(uint(N)).add(x).toVar(),layer=int(z).toVar()
    const one=cells.element(cell.add(z.mul(uint(N*N*2)))).toVar(),two=cells.element(cell.add(z.mul(uint(N*N*2)).add(uint(N*N)))).toVar()
    const east=two.z.add(1).toVar(),south=two.w.add(1).toVar(),room=east.mul(south).sub(one.w.mul(one.w)).toVar(),slope=two.xy.div(max(vec2(east,south),.35)).toVar()
    // A crest breaks where the water runs together. Only a fresh wind drives them so far.
    const breaks=smoothstep(0,.09,pick(BREAKS,layer).sub(room)).mul(smoothstep(6,8.5,speed))
    const old=foam.element(cell.add(z.mul(uint(N*N)))),white=max(old.mul(exp(dt.negate().div(pick(LASTS,layer)))),breaks).toVar()
    old.assign(white)
    const push=vec4(one.x,one.z,one.y,white).toVar(),lean=vec4(slope,slope.mul(slope)).toVar()
    kept.element(slot(0,x,y,z)).assign(push)
    kept.element(slot(0,x,y,z.add(uint(3)) as unknown as U)).assign(lean)
    store(0,uvec2(x,y),layer,push)
    store(0,uvec2(x,y),layer.add(3),lean)
  },[N/8,N/8,3],[8,8,1])
  const smaller=Array.from({length:LOG},(_,i)=>{
    const level=i+1,size=N>>level,group=Math.min(8,size)
    return work('Waves from afar',()=>{
      const {x,y,z}=globalId as unknown as {x:U;y:U;z:U},sum=vec4(0).toVar()
      for(const [a,b] of [[0,0],[1,0],[0,1],[1,1]])sum.addAssign(kept.element(slot(level-1,x.mul(uint(2)).add(uint(a)) as unknown as U,y.mul(uint(2)).add(uint(b)) as unknown as U,z)))
      sum.mulAssign(.25)
      kept.element(slot(level,x,y,z)).assign(sum)
      store(level,uvec2(x,y),int(z),sum)
    },[size/group,size/group,6],[group,group,1])
  })
  const all=[begin,lines(false),lines(true),finish,...smaller]
  let last=NaN
  return {map,kept,
    /** Once a picture, wherever the sea can be seen. */
    update(display:Pick<Display,'compute'>,now:number){
      const passed=now-last
      last=now
      dt.value=passed>=0&&passed<1?passed:20
      time.value=now%AGAIN
      display.compute(all as never)
    },
    dispose(){for(const one of [map,cells,kept,foam,...all])(one as {dispose?():void}).dispose?.()}}
}
export type Waves=ReturnType<typeof createWaves>
/** The slope to the east and south at a place and the mean squares of both, of square `i`. */
export const slopesAt=(waves:Waves,p:V2,i:number)=>(texture(waves.map,p.div(SQUARES[i])) as unknown as {depth(n:Node):V4}).depth(int(i+3))
