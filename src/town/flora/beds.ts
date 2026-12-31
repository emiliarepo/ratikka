import {Group,InstancedBufferAttribute,InstancedBufferGeometry,Mesh,Sphere,type Camera} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,attribute,cameraViewMatrix,cos,distance,faceDirection,float,fract,min,mix,normalFlat,normalize,positionGeometry,positionWorld,sin,smoothstep,step,uniform,vec3,vec4,varyingProperty} from 'three/tsl'
import {random} from '../../core/random.js'
import type {Work} from '../../core/works.js'
import {initialLevel} from '../../render/levels.js'
import {steady} from '../../render/gpu/nodes.js'
import {blow,wind,yields} from '../../render/wind.js'
import {localSurface,surfaceId,type Tile} from '../ground/spatial.js'
import type {Season} from './atlas.js'
import {LowMaterial,pieces} from './low.js'
import {needled,spray,sunk,wood,type FloraUniforms} from './shader.js'
import {lot,vary} from './thicket.js'

// Flower beds, planted by rule wherever the map has one. A gardener sets low plants along the edge, drifts of one kind behind them and
// tall ones in the middle, and what is planted changes with the season.

type F=Node<'float'>
type Colour=readonly [r:number,g:number,b:number]
type Point=readonly [x:number,y:number,z:number]
export const BED=14
/** Metres along the side of the squares in which beds are planted, and between two plants. */
const CELL=12,SPACE=.26
/** Metres from the edge of a bed at which its depth is looked up, and the depth where low plants end and tall ones may begin. */
const RINGS=[.26,.42,.62,.95,1.4] as const,EDGE=.62,TALL=.95

export const summer=['tagetes','petunia','salvia','begonia','cosmos','lobelia','plume'] as const
export const flowers=[...summer,'tulip','daffodil','heather','cabbage','twig','bush'] as const
export type Flower=typeof flowers[number]

/** What blooms in which colours, and how many of the places in a bed hold a plant. */
const colours:Record<Flower,{share:number;dyes:readonly Colour[]}>={
  tagetes:{share:.86,dyes:[[.8,.25,.012],[.82,.47,.016],[.42,.07,.012]]},
  petunia:{share:.7,dyes:[[.52,.03,.2],[.68,.27,.42],[.68,.66,.64],[.2,.04,.33]]},
  salvia:{share:.8,dyes:[[.1,.075,.42],[.17,.1,.5],[.56,.018,.018]]},
  begonia:{share:.85,dyes:[[.58,.02,.03],[.7,.3,.33],[.7,.66,.62]]},
  cosmos:{share:.4,dyes:[[.66,.27,.45],[.7,.67,.66],[.45,.03,.17]]},
  lobelia:{share:.95,dyes:[[.055,.07,.5],[.2,.24,.58]]},
  plume:{share:.3,dyes:[[.4,.3,.2],[.3,.17,.15]]},
  tulip:{share:.9,dyes:[[.6,.02,.018],[.78,.46,.02],[.68,.2,.32],[.7,.67,.6],[.2,.03,.14]]},
  daffodil:{share:.75,dyes:[[.8,.56,.03],[.7,.68,.52]]},
  heather:{share:.85,dyes:[[.27,.075,.18],[.42,.21,.32],[.6,.57,.53]]},
  cabbage:{share:.88,dyes:[[.2,.045,.13],[.4,.4,.25],[.27,.11,.2]]},
  twig:{share:.5,dyes:[[1,1,1]]},
  bush:{share:1,dyes:[[.62,.22,.36]]}
}
const tau=Math.PI*2
const LEAF=[.05,.092,.027,0],DARK=[.028,.056,.02,0],FRESH=[.085,.14,.04,0],STEM=[.07,.11,.035,0],GREY=[.075,.105,.06,0]
/** Blossom takes the colour of its plant, times this. */
const bloom=(tone:number)=>[tone,tone,tone,1],EYE=[.75,.42,.02,0]
/** Down between the plants it is dark. */
const deep=(ink:readonly number[],t:number)=>[ink[0]*t,ink[1]*t,ink[2]*t,ink[3]]

type Kit=ReturnType<typeof pieces>&{r:()=>number;/** A round of petals that leans by `lean` away from level, towards `turn`. `tip` below 1 closes it. */
  head:(at:Point,petals:number,size:number,cup:number,wide:number,ink:readonly number[],lean?:number,turn?:number,tip?:number)=>void}
function kit(seed:number):Kit{
  const all=pieces()
  return {...all,r:random(seed),head([x,y,z],petals,size,cup,wide,ink,lean=0,turn=0,tip=1){
    const c=Math.cos(lean),s=Math.sin(lean),spot=(a:number,far:number,up:number):Point=>{
      const u=Math.cos(a)*far,v=Math.sin(a)*far,ahead=u*c+up*s
      return [x+Math.cos(turn)*ahead-Math.sin(turn)*v,y-u*s+up*c,z+Math.sin(turn)*ahead+Math.cos(turn)*v]
    }
    for(let i=0;i<petals;i++){
      const a=i/petals*tau,w=wide*Math.PI/petals
      // A petal is widest before its end. Its foot is darker.
      all.tri(spot(a,0,0),spot(a+w,size*.72,cup*.6),spot(a-w,size*.72,cup*.6),deep(ink,i%2?.72:.82))
      all.tri(spot(a-w,size*.72,cup*.6),spot(a+w,size*.72,cup*.6),spot(a,size*tip,cup),deep(ink,i%2?1:.9))
    }
  }}
}
export const built:Record<Flower,()=>InstancedBufferGeometry>={
  tagetes(){
    const {r,leaf,stalk,head,build}=kit(3)
    for(let i=0;i<16;i++){
      const t=i/16,a=i*2.4
      leaf([Math.cos(a)*.02,.02+t*.11,Math.sin(a)*.02],a,.1-.035*t,.012,.35+.7*t,.15,deep(DARK,.6+.8*t),2)
    }
    for(let i=0;i<6;i++){
      const a=i*2.4+.4,d=i?.045+.045*r():0,h=.16+.07*r(),at:Point=[Math.cos(a)*d,h,Math.sin(a)*d]
      stalk([0,.04,0],at,.002,STEM)
      head(at,7,.026,.004,1.25,bloom(.82),.25*r(),a)
      head([at[0],h+.007,at[2]],5,.017,.009,1.3,bloom(1.05),.2*r(),a)
    }
    return build()
  },
  petunia(){
    const {r,leaf,stalk,head,build}=kit(7)
    for(let i=0;i<22;i++){
      const a=i*2.4,d=.13*Math.sqrt(i/22)
      leaf([Math.cos(a)*d*.6,.02+.1*(1-i/22),Math.sin(a)*d*.6],a,.08,.022,.3+.4*r(),.2,deep(LEAF,.6+.5*(1-i/22)),2)
    }
    for(let i=0;i<8;i++){
      const a=i*2.4+1,d=.15*Math.sqrt((i+.3)/8),at:Point=[Math.cos(a)*d,.175-d*.5+.03*r(),Math.sin(a)*d]
      stalk([at[0]*.5,.05,at[2]*.5],at,.002,STEM)
      head(at,5,.033,.009,1.5,bloom(.95),.3+.5*d/.15,a)
    }
    return build()
  },
  salvia(){
    const {r,tri,leaf,stalk,build}=kit(11)
    for(let i=0;i<16;i++){
      const t=i/16,a=i*1.7
      leaf([Math.cos(a)*.035,.02+.19*t,Math.sin(a)*.035],a,.085-.025*t,.017,.5,.2,deep(GREY,.55+.6*t),2)
    }
    for(let i=0;i<5;i++){
      const a=i*2.4,d=i?.03+.05*r():0,h=.31+.13*r(),x=Math.cos(a)*d,z=Math.sin(a)*d
      stalk([x*.4,.03,z*.4],[x*1.06,h*.62,z*1.06],.0026,STEM)
      stalk([x*1.04,h*.6,z*1.04],[x*1.2,h,z*1.2],.0034,bloom(.4))
      // Small lips in rounds up the spike, smaller towards its tip.
      for(let j=0;j<20;j++){
        const t=j/20,b=j*2.2+i,w=.017*(1.2-t),y=h-.16*(1-t),far=.024*(1.15-t)
        const u=x*(1+.2*y/h),v=z*(1+.2*y/h)
        tri([u,y,v],[u+Math.cos(b-.5)*far,y+w*.4,v+Math.sin(b-.5)*far],[u+Math.cos(b+.5)*far,y+w*1.3,v+Math.sin(b+.5)*far],bloom(.7+.5*r()))
      }
    }
    return build()
  },
  begonia(){
    const {r,leaf,stalk,head,build}=kit(17)
    for(let i=0;i<17;i++){
      const t=i/17,a=i*2.4
      leaf([Math.cos(a)*.03,.02+.1*t,Math.sin(a)*.03],a,.085-.025*t,.031,.2+.5*t,.2,deep(i%3?LEAF:[.07,.065,.025,0],.55+.6*t),2)
    }
    for(let i=0;i<9;i++){
      const a=i*2.4+.8,d=.095*Math.sqrt((i+.2)/9),at:Point=[Math.cos(a)*d,.15+.05*r()-d*.25,Math.sin(a)*d]
      stalk([at[0]*.5,.05,at[2]*.5],at,.0018,deep(STEM,.9))
      head(at,4,.018,.004,1.1,bloom(.95),.5*r(),a)
      head([at[0],at[1]+.003,at[2]],3,.005,.004,1.2,EYE)
    }
    return build()
  },
  cosmos(){
    const {r,leaf,stalk,head,build}=kit(23)
    for(let i=0;i<6;i++){
      const a=i*2.4,d=.05+.12*r(),h=.5+.32*r(),top:Point=[Math.cos(a)*d,h,Math.sin(a)*d],half:Point=[top[0]*.35,h*.55,top[2]*.35]
      stalk([0,0,0],half,.0028,STEM)
      stalk(half,top,.0019,STEM)
      // Leaves as thin as threads.
      for(let j=0;j<7;j++){
        const t=.12+.1*j,b=j*2.4+i
        for(const side of [-.5,.5])leaf([top[0]*t*t,h*t,top[2]*t*t],b+side,.1-.007*j,.0028,.75,.25,deep(FRESH,.5+t*.7),1)
      }
      if(i===5){leaf(top,a,.018,.006,1.4,0,FRESH,1);continue}
      head(top,8,.036,.004,1.15,bloom(1),.2+.6*r(),a)
      head([top[0],h+.004,top[2]],5,.0085,.005,1.3,EYE,.2,a)
    }
    return build()
  },
  lobelia(){
    const {r,tri,leaf,build}=kit(29)
    for(let i=0;i<26;i++)leaf([0,.01,0],i*2.4,.09+.05*r(),.008,.35+.75*r(),.2,deep(LEAF,.6+.5*r()),2)
    for(let i=0;i<34;i++){
      const a=i*2.4,d=.125*Math.sqrt((i+.5)/34),x=Math.cos(a)*d,z=Math.sin(a)*d,y=.115-d*.45+.02*r(),w=.0135,b=r()*tau
      const at=(q:number,up:number):Point=>[x+Math.cos(b+q)*w,y+up,z+Math.sin(b+q)*w]
      tri(at(0,.003),at(2.1,.001),at(4.2,-.001),bloom(.75+.45*r()))
    }
    return build()
  },
  plume(){
    const {r,leaf,stalk,build}=kit(31)
    for(let i=0;i<26;i++){
      const a=i*2.4
      leaf([Math.cos(a)*.025,0,Math.sin(a)*.025],a,.42+.22*r(),.0042,1.35-.5*r(),.42,deep(i%5?[.1,.13,.045,0]:[.25,.2,.1,0],.75+.4*r()),3)
    }
    for(let i=0;i<8;i++){
      const a=i*2.4+.7,d=.09+.13*r(),h=.55+.2*r(),x=Math.cos(a)*d,z=Math.sin(a)*d
      stalk([0,0,0],[x,h-.1,z],.0015,[.2,.17,.08,0])
      // A tail of soft hairs that bows over.
      for(let j=0;j<14;j++)leaf([x*(1+j*.03),h-.1+.0085*j,z*(1+j*.03)],a+j*2.4,.036-.0014*j,.005,.95,.1,bloom(.75+.4*r()),1)
    }
    return build()
  },
  tulip(){
    const {r,leaf,stalk,head,build}=kit(37)
    for(let n=0;n<2;n++){
      const x=n*.1-.05,z=.04-n*.07,h=.33+.1*r()
      for(let i=0;i<3;i++)leaf([x,0,z],i*2.1+n+r(),.2+.07*r(),.02,1.2-.2*i,.25,deep(GREY,.8+.3*r()),3)
      stalk([x,0,z],[x,h,z],.0034,FRESH)
      // Three petals close to a cup, and three stand around them.
      head([x,h,z],3,.03,.056,1.5,bloom(.8),.08,n,.42)
      head([x,h,z],3,.034,.054,1.5,bloom(1),.08,n+Math.PI,.5)
    }
    return build()
  },
  daffodil(){
    const {r,leaf,stalk,head,build}=kit(41)
    for(let i=0;i<9;i++)leaf([Math.cos(i*2.4)*.03,0,Math.sin(i*2.4)*.03],i*2.4,.24+.08*r(),.0065,1.35-.2*r(),.15,deep(GREY,.8+.4*r()),3)
    for(let i=0;i<3;i++){
      const a=i*2.1+r(),d=.03+.05*r(),h=.29+.07*r(),at:Point=[Math.cos(a)*d,h,Math.sin(a)*d]
      stalk([d*.3,0,0],at,.0026,FRESH)
      // It looks out to the side, with a trumpet in the middle.
      head(at,6,.034,.002,1.1,bloom(1),1.15,a)
      head(at,5,.012,.024,1.5,[.8,.36,.012,0],1.15,a)
    }
    return build()
  },
  heather(){
    const {r,leaf,stalk,build}=kit(43)
    for(let i=0;i<20;i++){
      const a=i*2.4,d=.11*Math.sqrt(i/20),h=.23-.5*d+.04*r(),x=Math.cos(a)*d,z=Math.sin(a)*d
      stalk([x*.4,0,z*.4],[x*1.25,h,z*1.25],.0013,DARK)
      for(let j=0;j<10;j++){
        const t=.25+j*.08
        leaf([x*(.4+.85*t),h*t,z*(.4+.85*t)],j*2.4+i,.024,.0085,.8,0,j<3?DARK:bloom(.6+.5*r()),1)
      }
    }
    return build()
  },
  cabbage(){
    const {r,leaf,build}=kit(47)
    for(let i=0;i<38;i++){
      const t=i/38
      // Green outside, coloured in the heart, and every leaf broad, curled and a little out of line.
      leaf([0,.03+.08*t,0],i*2.4+.5*r(),.19-.12*t+.03*r(),.056-.03*t,.2+.95*t+.3*r(),.12,t<.45?deep(GREY,.7+.5*r()):bloom(.45+.6*t+.2*r()),3)
    }
    return build()
  },
  twig(){
    // A branch of spruce that covers the roots. The dead flat side lies on the soil.
    const {r,leaf,stalk,build}=kit(53),along=(t:number):Point=>[(t-.5)*.62,.025+.03*Math.sin(t*3.1),0]
    stalk(along(0),along(1),.004,[.08,.05,.03,0])
    for(let i=0;i<9;i++)for(const side of [-1,1]){
      const from=along(.1+i*.09),long=.2*(1-i*.08),turn=side*(.85+.1*r())
      stalk(from,[from[0]+Math.cos(turn)*long,from[1],Math.sin(turn)*long],.0022,[.07,.045,.028,0])
      for(let j=0;j<6;j++){
        const d=long*(j+.4)/6,x=from[0]+Math.cos(turn)*d,z=Math.sin(turn)*d
        for(const lay of [-.75,.75])leaf([x,from[1]+.006*r(),z],turn+lay,.052,.006,.12+.25*r(),.2,deep([.026,.048,.021,0],.75+.6*r()),1)
      }
    }
    return build()
  },
  bush(){
    const {r,leaf,stalk,head,build}=kit(59)
    for(let i=0;i<7;i++)stalk([0,0,0],[Math.cos(i*2.4)*.25,.4,Math.sin(i*2.4)*.25],.006,[.075,.05,.035,0])
    for(let i=0;i<190;i++){
      const up=1-(i+.5)/190,a=i*2.4,d=Math.sqrt(1-up*up),k=.7+.36*r()
      leaf([Math.cos(a)*d*.38*k,.1+up*.52*k,Math.sin(a)*d*.38*k],a+r()-.5,.15+.04*r(),.042,.15+up*.8,.2,deep(i%4?DARK:LEAF,.6+.7*up),2)
    }
    for(let i=0;i<9;i++){
      const a=i*2.4+1,up=.3+.6*r(),d=Math.sqrt(1-up*up)
      head([Math.cos(a)*d*.43,.12+up*.57,Math.sin(a)*d*.43],6,.05,.03,1.3,bloom(.9),.8*d,a)
    }
    return build()
  }
}

/** Where plants of one kind stand. `root` holds the place and the rank, from 0 for the last to go; `dye` the colour of what blooms, and the size. */
export interface Rows {n:number;root:Float32Array<ArrayBuffer>;dye:Float32Array<ArrayBuffer>}
/** A plant that something else has set, such as a box on a square. */
export type Spot=readonly [x:number,y:number,z:number,kind:Flower,size:number]
type Ground=Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'|'shift'>

const AROUND=[[1,0],[0,1],[-1,0],[0,-1],[.71,.71],[-.71,.71],[-.71,-.71],[.71,-.71]] as const
/** Metres from a place in a bed to its edge, rounded down to a ring. Below zero it is too close to the rim to plant. */
function depth(tile:Ground,x:number,z:number){
  // The next tile is another file, and a bed goes on there more often than it ends.
  const ends=(n:number,ring:number)=>{
    const a=x+AROUND[n][0]*ring,b=z+AROUND[n][1]*ring
    return a>=tile.x&&b>=tile.z&&a<tile.x+192&&b<tile.z+192&&surfaceId(tile,a,b)!==BED
  }
  let d=0
  for(const ring of RINGS){
    for(let n=0;n<8;n++)if(ends(n,ring))
      // A bed as narrow as one plant has its edge on both sides and goes on along them. It is planted down its middle. The steps of a
      // slanting edge have it on both sides too, but end in front.
      return d||([0,1,4,5].some(m=>ends(m,ring)&&ends(m+2,ring)&&!ends(m^1,ring)&&!ends((m^1)+2,ring))?0:-1)
    d=ring
  }
  return d
}
/** The kind that a gardener has set at a place, and the number of its colour. Nothing grows where the soil shows. */
export function setting(x:number,z:number,deep:number,season:Season):readonly [kind:Flower,dye:number]|undefined{
  const block=lot(Math.floor(x/38),Math.floor(z/38),71),pick=<T>(list:readonly T[],by:number)=>list[Math.min(list.length-1,Math.floor(by*list.length))]
  // Drifts of two or three metres with a soft outline.
  const u=Math.floor(x/2.3+vary(x/1.4,z/1.4,72)*1.1),v=Math.floor(z/2.3+vary(x/1.4,z/1.4,73)*1.1),drift=lot(u,v,74),dye=lot(u,v,75)
  if(vary(x/.62,z/.62,76)*.6+vary(x/2.1,z/2.1,77)*.4>.75)return
  if(season==='winter')return block<.55?['twig',0]:undefined
  if(season==='spring')return deep<EDGE?['daffodil',Math.floor(block*2)]:drift<.3?['daffodil',Math.floor(dye*2)]:['tulip',Math.floor(dye*5)]
  if(season==='autumn')return deep<EDGE||drift<.55?['heather',Math.floor(dye*3)]:drift<.86?['cabbage',Math.floor(dye*3)]:deep<TALL?['heather',0]:['plume',0]
  if(deep<EDGE)return [pick(['lobelia','begonia','tagetes'] as const,block),0]
  const kind=pick(deep<TALL?['petunia','begonia','tagetes','petunia','salvia'] as const:['salvia','cosmos','petunia','plume','tagetes','cosmos','begonia','salvia'] as const,drift)
  return [kind,Math.floor(dye*colours[kind].dyes.length)]
}

/** The plants of one cell. `gone` says whether something lies over a place or the ground is not there. */
export function* bedSteps(tile:Ground,i:number,k:number,season:Season,gone:(x:number,y:number,z:number)=>boolean=()=>false,spots:readonly Spot[]=[]):Work<Partial<Record<Flower,Rows>>>{
  const rows=new Map<Flower,number[][]>(),r=random(Math.imul(i,73856093)^Math.imul(k,19349663)^0x2be5)
  const stand=(kind:Flower,x:number,y:number,z:number,size:number,number:number)=>{
    const list=rows.get(kind)??[],{dyes}=colours[kind],[a,b,c]=dyes[(r()<.07?Math.floor(r()*dyes.length):number)%dyes.length],light=.82+.36*r()
    rows.set(kind,list)
    list.push([x,y,z,a*light,b*light,c*light,size])
  }
  const x0=i*CELL,z0=k*CELL,deepRow=SPACE*.87
  for(let row=Math.ceil(z0/deepRow);row*deepRow<z0+CELL;row++){
    if(row%6===0)yield
    for(let n=Math.ceil(x0/SPACE);n*SPACE<x0+CELL;n++){
      // Evenly apart, but in no rows that one could look along.
      const x=(n+(row&1)*.5+(r()-.5)*.8)*SPACE,z=(row+(r()-.5)*.8)*deepRow,keep=r(),size=.8+.4*r()
      if(x<tile.x||z<tile.z||x>=tile.x+192||z>=tile.z+192||surfaceId(tile,x,z)!==BED)continue
      const inside=depth(tile,x,z),found=inside<0?undefined:setting(x,z,inside,season)
      if(!found||keep>colours[found[0]].share||found[0]==='twig'&&inside<RINGS[1])continue
      const {y}=localSurface(tile,x,z)
      if(!gone(x,y,z))stand(found[0],x,y,z,size,found[1])
    }
  }
  for(const [x,y,z,kind,size] of spots)if(x>=x0&&z>=z0&&x<x0+CELL&&z<z0+CELL)stand(kind,x,y,z,size,Math.floor(lot(Math.round(x*9),Math.round(z*9),78)*5))
  const out:Partial<Record<Flower,Rows>>={}
  for(const [kind,list] of rows){
    // In random order, so that the first of them are an even part of all.
    for(let a=list.length-1;a>0;a--){const b=Math.floor(r()*(a+1));[list[a],list[b]]=[list[b],list[a]]}
    const root=new Float32Array(list.length*4),dye=new Float32Array(list.length*4)
    list.forEach(([x,y,z,...rest],n)=>{root.set([x,y,z,(n+.5)/list.length],n*4);dye.set(rest,n*4)})
    out[kind]={n:list.length,root,dye}
  }
  return out
}

interface Cell {group:Group;x:number;z:number;meshes:[Mesh<InstancedBufferGeometry>,number][]}
/** The beds around the eye. `spots` are plants that a place of its own has set, and `removed` says where a station has taken the ground. */
export function createBeds(u:FloraUniforms,removed:(tile:Tile)=>(x:number,y:number,z:number)=>boolean,spots:(tile:Tile,season:Season)=>readonly Spot[]=()=>[]){
  const group=new Group(),shapes=new Map<Flower,InstancedBufferGeometry>(),cells=new Map<string,Cell>()
  group.name='flower beds'
  // Plants farther away than `FULL` metres stand thinner and grow larger instead. Beyond `REACH` the ground has the colour of the bed.
  const [FULL,REACH]=initialLevel.deep?[17,80]:[13,50],thin=(away:number)=>Math.min(1,(FULL/Math.max(away,.1))**1.15)
  const eyes=u.eye.xz as unknown as Node<'vec2'>,tint=varyingProperty('vec3','bedTint'),far=varyingProperty('float','lowFar'),bloom=varyingProperty('float','lowBloom')
  const material=new LowMaterial(u,float(0),true,bloom),white=uniform(0)
  material.positionNode=Fn(()=>{
    const root=attribute<'vec4'>('root','vec4'),dye=attribute<'vec4'>('dye','vec4'),ink=attribute<'vec4'>('ink','vec4'),p=positionGeometry
    const own=fract(root.w.mul(7919.3)).toVar(),away=distance(root.xz,eyes).toVar(),share=min(1,float(FULL).div(away.max(.1)).pow(1.15)).toVar()
    const grown=smoothstep(root.w.mul(.85),root.w,share).mul(share.pow(-.42)).mul(dye.w).mul(smoothstep(REACH-9,REACH-1,away).oneMinus()).toVar()
    const turn=own.mul(tau),c=cos(turn),s=sin(turn),x=p.x.mul(c).sub(p.z.mul(s)),z=p.x.mul(s).add(p.z.mul(c)),tall=p.y.max(0).mul(grown).toVar()
    // A plant that stands for several is wider and not much taller.
    const at=root.xyz.add(vec3(x.mul(grown),p.y.mul(dye.w).mul(grown.div(dye.w).min(1.25)),z.mul(grown))).toVar()
    const shake=sin(u.time.mul(own.mul(3).add(4)).add(own.mul(70))).mul(.3).add(.8)
    at.xz.addAssign(wind.way.mul(yields(blow(root.xz))).mul(tall.mul(tall.add(.35))).mul(shake).mul(.9))
    far.assign(smoothstep(7,24,away))
    bloom.assign(ink.w)
    tint.assign(ink.rgb.mul(mix(vec3(own.mul(.3).add(.85)),dye.rgb,ink.w)))
    return at
  })()
  material.colorNode=Fn(()=>{
    wood.assign(0)
    needled.assign(1)
    sunk.assign(1)
    spray.assign(.05)
    // The back of a leaf or a petal is paler.
    const ink=tint.mul(step(faceDirection as unknown as F,0).mul(.12).add(1)),at=positionWorld
    // Snow stays in patches on the twigs of winter.
    const snowy=sin(at.x.mul(9).add(sin(at.z.mul(13)).mul(1.4))).add(sin(at.z.mul(11).add(at.x.mul(4)))).add(sin(at.x.mul(61).add(at.z.mul(47))).mul(.5))
    return vec4(mix(ink,vec3(.6,.59,.58),smoothstep(.2,.7,snowy).mul(.85).mul(white)),1)
  })()
  // The shapes carry no normals. A leaf shows its own side to the light of the houses, as the weeds of `low.ts` do.
  material.normalNode=initialLevel.passes===3?normalFlat:normalize(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
  material.roughnessNode=mix(.62,.9,far)
  steady(material)

  const shapeOf=(kind:Flower)=>{
    const known=shapes.get(kind)??built[kind]()
    shapes.set(kind,known)
    return known
  }
  function* fill(tile:Tile,i:number,k:number,season:Season):Work<Cell>{
    const x=(i+.5)*CELL,z=(k+.5)*CELL,cell:Cell={group:new Group(),x,z,meshes:[]},rows=yield* bedSteps(tile,i,k,season,removed(tile),spots(tile,season))
    for(const kind of flowers){
      const row=rows[kind]
      if(!row)continue
      const shape=shapeOf(kind),g=new InstancedBufferGeometry()
      for(const [name,data] of Object.entries(shape.attributes))g.setAttribute(name,data)
      g.setAttribute('root',new InstancedBufferAttribute(row.root,4))
      g.setAttribute('dye',new InstancedBufferAttribute(row.dye,4))
      let low=Infinity,high=-Infinity
      for(let n=1;n<row.n*4;n+=4){low=Math.min(low,row.root[n]);high=Math.max(high,row.root[n])}
      g.boundingSphere=new Sphere(undefined,9.6+(high-low)/2)
      g.boundingSphere.center.set(x,(low+high)/2,z)
      const mesh=new Mesh(g,material)
      mesh.receiveShadow=true
      mesh.matrixAutoUpdate=false
      cell.group.add(mesh)
      cell.meshes.push([mesh,row.n])
    }
    return cell
  }
  function drop(key:string,{group,meshes}:Cell){
    group.removeFromParent()
    for(const [{geometry}] of meshes){
      // Every cell shares these shapes. Disposing of them here would take them from the others too.
      for(const name of ['position','normal','ink'])geometry.deleteAttribute(name)
      geometry.dispose()
    }
    cells.delete(key)
  }
  let planted:Season|undefined,job:{key:string;tile:Tile;work:Work<Cell>}|undefined
  function clear(){job=undefined;for(const [key,cell] of cells)drop(key,cell)}
  function update(camera:Camera,active:ReadonlyMap<string,{tile:Tile}>,season:Season){
    if(planted!==season){clear();planted=season;white.value=season==='winter'?1:0}
    const {x,y,z}=camera.position,ci=Math.floor(x/CELL),ck=Math.floor(z/CELL),n=Math.ceil(REACH/CELL),apart=(a:number,b:number)=>Math.hypot(Math.max(0,Math.abs(a-x)-CELL/2),Math.max(0,Math.abs(b-z)-CELL/2))
    group.visible=y<400
    if(!group.visible)return
    const end=performance.now()+(cells.size?2:40)
    const wanted:[number,number,number][]=[]
    for(let i=ci-n;i<=ci+n;i++)for(let k=ck-n;k<=ck+n;k++){
      const d=apart((i+.5)*CELL,(k+.5)*CELL)
      if(d<REACH&&!cells.has(i+'_'+k))wanted.push([d,i,k])
    }
    wanted.sort((a,b)=>a[0]-b[0])
    for(const [,i,k] of wanted){
      const tile=active.get(Math.floor((i+.5)*CELL/192)+'_'+Math.floor((k+.5)*CELL/192))?.tile
      if(!tile)continue
      const key=i+'_'+k
      if(job?.key!==key||job.tile!==tile)job={key,tile,work:fill(tile,i,k,season)}
      let step=job.work.next()
      while(!step.done&&performance.now()<end)step=job.work.next()
      if(!step.done)break
      job=undefined
      cells.set(key,step.value)
      if(step.value.meshes.length)group.add(step.value.group)
      if(performance.now()>end)break
    }
    for(const [key,cell] of cells){
      const d=apart(cell.x,cell.z)
      if(d>REACH+CELL){drop(key,cell);continue}
      cell.group.visible=d<REACH
      // In eighths, as every change makes the renderer record this part of the city again.
      for(const [mesh,many] of cell.meshes)mesh.geometry.instanceCount=Math.ceil(many*Math.min(1,Math.ceil(thin(d)*1.18*8)/8))
    }
  }
  return {group,update,dispose(){clear();for(const shape of shapes.values())shape.dispose();material.dispose()}}
}
