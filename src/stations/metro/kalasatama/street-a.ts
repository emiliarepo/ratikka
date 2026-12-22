import {complete,type Steps} from '../../../core/works.js'
import {plainCuts,type Cut} from '../../rail/ground-cuts.js'
import {signSymbol} from '../../parts/platforms/wayfinding.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {CanvasTexture,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace} from 'three'
import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'
import type {StreetPortal,StreetThreshold} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {createRediRoutes} from './redi.js'
import {createKalaNorthLift,kalaNorthLift,createKalaSouthLift,kalaSouthLift} from './north-lift.js'

export const kalaStreetStation='1000107'
export const kalaNorthA='n1110673069',kalaSouthA='n1721173720'
const theta=Math.atan2(.222,.975),C=Math.cos(theta),S=Math.sin(theta)
export const kalaWorld=([u,y,v]:Point):Point=>[1742+C*u-S*v,y,-1942+S*u+C*v]
export const kalaLocal=([x,y,z]:Point):Point=>[C*(x-1742)+S*(z+1942),y,C*(z+1942)-S*(x-1742)]
const face=-21.41,ground=3.741,top=13.3,middle=8.5205,rise=(top-ground)/4
const outside=Math.atan2(C,-S)
export const kalaExtensions=[
  {entrance:'kalasatama-b',label:'B',streetName:'Hermannin rantatie · B',threshold:{point:kalaWorld([-33.2,3.97,-24]),outward:theta,halfWidth:1.28}},
  {entrance:'kalasatama-redi',label:'C/D',streetName:'REDI · Hermannin rantatie',threshold:{point:kalaWorld([20,3.19,-8.63]),outward:theta-Math.PI/2,halfWidth:1.37}},
  {entrance:'kalasatama-katu',label:'C/D',streetName:'REDI · Kalasatamankatu',threshold:{point:kalaWorld([93,3.19,-19]),outward:outside,halfWidth:1.55}},
  {entrance:'kalasatama-ita',label:'22',streetName:'REDI · Kalasatamankatu · Itäväylä',threshold:{point:kalaWorld([107,3.05,49]),outward:theta-Math.PI/2,halfWidth:1.55}},
] as const
const centres=[-16.878,-10.579] as const
const threshold=(i:0|1):StreetThreshold=>({point:kalaWorld([i===0?-21.458:-21.375,i===0?3.701:3.742,centres[i]]),
  outward:outside,halfWidth:1.34})
export const kalaADoors=[threshold(0),threshold(1)] as const
type Bank={inner:number;west:number;lower:number;upper:number;half:number}
const south={inner:-25.01,west:-29.38,lower:-2.865,upper:-4.669,half:.795}
const north={inner:-24.84,west:-29.14,lower:-21.535,upper:-23.135,half:.688}
const {inner,west,lower:lowerLane,upper:upperLane,half}=south
const banks=[south,north] as const
const roof=16.73
const dark=0x344449,metal=0x617780,light=0xf5f2d9,ash=0xb5b6ae,brick=0x745b50
const terrazzo=0xb19d83
const saturate=(t:number)=>Math.min(1,Math.max(0,t))
const between=(v:number,a:number,b:number)=>v>=a&&v<=b
const lever=(u:number,{inner,west}:Bank)=>saturate((u-west)/(inner-west))
const riser=(i:number)=>ground+i*rise
const stepY=(i:number,u:number,b:Bank)=>riser(i)+(i%2===0?1-lever(u,b):lever(u,b))*rise
const flight=(b:Bank,i:number,t:number):Point=>{
  if(!Number.isInteger(i)||i<0||i>3)throw Error('Each Kalasatama bank has four stair flights')
  const {inner,west,upper,lower}=b,u=i%2?west+t*(inner-west):inner-t*(inner-west)
  return kalaWorld([u,stepY(i,u,b),i%2?upper:lower])
}
export const kalaSouthFlight=(i:number,t:number)=>flight(south,i,t)
export const kalaNorthFlight=(i:number,t:number)=>flight(north,i,t)
export const kalaGround=ground,kalaSouthDeck=top,kalaMiddle=middle

type Slab=readonly [a:number,b:number,l:number,r:number,y:number]
const concourse:Slab=[-28.42,face,-19.91,-2.03,ground]
const rest0:Slab=[inner-.16,-23.58,lowerLane-.80,lowerLane+.79,ground]
const westRest=(i:0|2):Slab=>[west-1.53,west+.16,upperLane-half,lowerLane+half,riser(i+1)]
const rest2:Slab=[inner-.14,-22.12,upperLane-half,lowerLane+half,middle]
const dock:Slab=[inner-.17,-22.42,-7.30,upperLane+half,top]
const northHall:Slab=[-27.61,-22.85,-21.85,-19.52,ground]
const northStart:Slab=[north.inner-.14,-23.12,north.lower-.69,north.lower+.69,ground]
const northRest=(i:0|2):Slab=>[north.west-1.37,north.west+.16,north.upper-north.half,north.lower+north.half,riser(i+1)]
const northMiddle:Slab=[north.inner-.15,-22.95,north.upper-north.half,north.lower+north.half,middle]
const northDock:Slab=[north.inner-.20,-22.98,north.upper-north.half,-20.28,top]
const northSlabs=[northHall,northStart,northRest(0),northMiddle,northRest(2),northDock]
const northMouth=[-25.37,-23.23] as const
const southMouth=[inner-.19,-22.42] as const
const readers=[-18.5,-8.23,-6.01]
export function kalaPhysicalDeck(at:Point):0|1|undefined{
  const [u,y,v]=kalaLocal(at)
  if(Math.abs(y-top)>.04||u< -26.1||u> -22.45)return
  if(v>=-8.48&&v<=-6.60)return 0
  if(v>=-22.36&&v<=-20.02)return 1
}
const atSlab=(u:number,v:number,[a,b,l,r]:Slab,pad=0)=>between(u,a+pad,b-pad)&&between(v,l+pad,r-pad)
const notBelowUpperStair=(u:number,v:number)=>!(u<inner+.20&&v>upperLane-half&&v<lowerLane+.9)
const doorGround=(u:number,i:0|1)=>{
  const h=kalaADoors[i].point[1],t=saturate((u-(i===0?-21.458:-21.375))/.92+.96)
  return ground+(h-ground)*t*t*(3-2*t)
}
const ramp=(u:number,v:number)=>{
  for(const i of [0,1] as const){const home=i===0?-21.458:-21.375
    if(Math.abs(v-centres[i])<1.336&&u>=home-.925&&u<=home+1.04)return doorGround(u,i)}
}

function granules(){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas');c.width=c.height=256
  const p=c.getContext('2d')!,im=p.createImageData(256,256)
  let seed=2607
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    seed=Math.imul(seed,1664525)+1013904223>>>0
    const i=(x+y*256)*4,g=seed>>>24,offset=((x>>5)%2)*32
    const seam=x%32===0||(y+offset)%64===0
    const light=12*Math.sin(Math.PI*x/256)*Math.sin(Math.PI*y/256)
    const variation=((x>>5)*17+((y+offset)>>6)*13)%11
    const t=seam?168:199+variation+g*.099-(g<19?22:0)+light
    im.data[i]=t;im.data[i+1]=t;im.data[i+2]=t-5;im.data[i+3]=255
  }
  p.putImageData(im,0,0)
  const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.wrapT=t.wrapS=RepeatWrapping;t.anisotropy=4;return t
}

function brickwork(){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas');c.width=c.height=256
  const p=c.getContext('2d')!,im=p.createImageData(256,256)
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const row=y>>4, shifted=(x+(row%2)*16)&255,col=shifted>>5
    const seed=Math.imul(1117+col*139+row*79,1103515245)>>>0
    const grain=(Math.imul(y*257+x+91,1597334677)>>>28)-8
    const edge=y%16===0||shifted%32<1
    const variation=(seed>>>28)-8
    const at=(y*256+x)*4
    im.data[at]=edge?179:217+variation+grain
    im.data[at+1]=edge?181:208+variation+grain
    im.data[at+2]=edge?176:201+variation+grain
    im.data[at+3]=255
  }
  p.putImageData(im,0,0)
  const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.wrapT=t.wrapS=RepeatWrapping;t.anisotropy=4
  return t
}
function* finishSurfaces(g:Group,tile:Batch,masonry:Batch,tex:ReturnType<typeof granules>,brickTex:ReturnType<typeof brickwork>):Steps<(()=>void)[]>{
  const floors=yield* tile.finishing(g)
  yield
  if(tex){const mesh=g.children.at(-1) as Mesh,pos=mesh.geometry.getAttribute('position'),uv:number[]=[]
    for(let i=0;i<pos.count;i++){const [u,,v]=kalaLocal([pos.getX(i),pos.getY(i),pos.getZ(i)]);uv.push(u/2.11,v/2.11)}
    mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  }
  const walls=yield* masonry.finishing(g)
  yield
  if(brickTex){
    const mesh=g.children.at(-1) as Mesh,pos=mesh.geometry.getAttribute('position'),uv:number[]=[]
    for(let j=0;j<pos.count;j+=4){
      const a=kalaLocal([pos.getX(j),pos.getY(j),pos.getZ(j)]),b=kalaLocal([pos.getX(j+1),pos.getY(j+1),pos.getZ(j+1)])
      const axis=Math.abs(a[0]-b[0])>Math.abs(a[2]-b[2])?0:2
      for(let i=j;i<j+4;i++){const q=kalaLocal([pos.getX(i),pos.getY(i),pos.getZ(i)]);uv.push(q[axis]/1.88,q[1]/1.02)}
    }
    mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  }
  return [floors,walls]
}

export function createKalasatamaStreetA(quality:'high'|'light',station:Station,withLift=false,withSouthLift=false,extended=false,defer=false){
  if(station.id!==kalaStreetStation||!station.platforms||station.platforms.some(p=>p.some(g=>Math.abs(g[1]-top)>.03)))
    throw Error('Kalasatama A requires the reviewed separated platform pack')
  const g=new Group();g.name='Kalasatama A, two doors and both platform banks'
  const lift=withLift?createKalaNorthLift({world:kalaWorld,local:kalaLocal,levels:[top,ground]}):undefined
  const southLift=withSouthLift?createKalaSouthLift({world:kalaWorld,local:kalaLocal,levels:[top,ground]}):undefined
  const lifts=[lift,southLift].filter(d=>d!==undefined)
  // Keep the entire stair turn but end its landing before the real shaft.
  const southMiddle:Slab=southLift?[rest2[0],kalaSouthLift.door-.18,rest2[2],rest2[3],rest2[4]]:rest2
  const land=[concourse,rest0,westRest(0),southMiddle,westRest(2),dock]
  // The actual upper south aisle goes west of the shaft before turning
  // toward the same H0027 doorway as the stair, clear of the upper treads.
  const southHall:Slab=[-24.98,kalaSouthLift.door,-3.62,-2.023,ground]
  const southLanding:Slab=[-24.98,kalaSouthLift.door,-3.62,-2.023,top]
  const southLeg:Slab=[-24.98,-23.89,-6.14,-3.26,top]
  const southLiftSlabs=[southHall,southLanding,southLeg]
  // Stop the grade wing and the upper landing short of the first and
  // fourth stair treads. A flat lift slab over either used to catch the
  // contact solver and stop a normal stair walk with the lift enabled.
  const liftHall:Slab=[-25.29,kalaNorthLift.door,-24.16,-22.34,ground]
  const liftLeg:Slab=[north.inner+.008,kalaNorthLift.door,-22.61,-20.80,ground]
  const liftDeck:Slab=[north.inner-.028,kalaNorthLift.door,-24.10,-22.55,top]
  const liftSlabs=[liftHall,liftLeg,liftDeck]
  const fixedLiftSlabs=[...(lift?liftSlabs:[]),...(southLift?southLiftSlabs:[])]
  const tex=granules(),brickTex=brickwork(),solid=new Batch(kalaWorld),tile=new Batch(kalaWorld,tex)
  const masonry=new Batch(kalaWorld,brickTex),glass=new Batch(kalaWorld)
  const redi=extended?createRediRoutes(quality,defer,()=>{
    if(!defer)return {tile,masonry,*finishing(){return []}}
    const floor=new Batch(kalaWorld,tex),wall=new Batch(kalaWorld,brickTex)
    return {tile:floor,masonry:wall,finishing:host=>finishSurfaces(host,floor,wall,tex,brickTex)}
  }):undefined
  if(redi)g.add(redi.group,redi.interior.group)
  const frees:(()=>void)[]=[]
  function quad(a:Point,b:Point,c:Point,d:Point,t:number){solid.quad(a,b,c,d,t,[.76,.83,1,.92])}
  function floor(a:number,b:number,l:number,r:number,y:number,t=ash){
    if(!extended||t!==terrazzo||r-l<3||b-a<3){
      tile.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],t)
      return
    }
    const falloff=(x:number,z:number)=>{
      const edge=Math.min(1,(x-a+.2)*1.25)
      const lane=Math.min(1,Math.abs(x+25.1)/1.31)
      return .63+.25*edge+.36*lane*(.52+.48*Math.cos(z*3.46+(x< -25?1.66:-1.66)))
    }
    const cols=9,rows=22
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const u=a+i*(b-a)/cols,v=l+j*(r-l)/rows,x=u+(b-a)/cols,z=v+(r-l)/rows
      tile.quad([u,y,v],[x,y,v],[x,y,z],[u,y,z],t,[falloff(u,v),falloff(x,v),falloff(x,z),falloff(u,z)])
    }
  }
  function wall(a:number,l:number,b:number,r:number,y:number,h:number,t:number){
    const p:Point=[a,y,l],q:Point=[b,y,r],s:Point=[b,h,r],v:Point=[a,h,l]
    if(t===brick&&brickTex)masonry.quad(p,q,s,v,0x93716b,[.81,.85,1,.96])
    else quad(p,q,s,v,t)
  }
  function box(u:number,y:number,v:number,w:number,h:number,d:number,c:number){solid.box(u,y,v,w,h,d,c)}
  function reserve(a:number,b:number,l:number,r:number,y:number,t:number){solid.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],t)}
  function aroundSouthShaft(a:number,b:number,l:number,r:number,emit:(a:number,b:number,l:number,r:number)=>void){
    if(!southLift){emit(a,b,l,r);return}
    const {door,back,v,side}=kalaSouthLift
    // The aligned material aperture wraps only the authenticated car
    // envelope; no clip of the supporting hall, stair or deck outside it.
    const lo=Math.max(a,door),hi=Math.min(b,back+.018)
    const front=Math.max(l,v-side-.016),rear=Math.min(r,v+side+.016)
    if(lo>=hi||front>=rear){emit(a,b,l,r);return}
    if(a<lo)emit(a,lo,l,r)
    if(hi<b)emit(hi,b,l,r)
    if(l<front)emit(lo,hi,l,front)
    if(rear<r)emit(lo,hi,rear,r)
  }
  const groundFinish=(a:number,b:number,l:number,r:number,y:number)=>
    aroundSouthShaft(a,b,l,r,(A,B,L,R)=>floor(A,B,L,R,y,terrazzo))
  const hallCeil=7.19
  function approachGlass(a:number,b:number,z:number){
    const y=ground+.22,h=hallCeil-.19
    wall(a,z,b,z,ground,hallCeil,0x26373e)
    for(let i=0;i<3;i++){
      const w=(b-a)/3,x=a+i*w
      solid.quad([x,y,z+.016],[x+w,y,z+.016],[x+w,h,z+.016],[x,h,z+.016],
        [0x27373a,0x344349,0x18272d,0x12212a])
      box(x+.025,y,z+.053,.048,h-y,.049,metal)
      if(i<2)box(x+.54*w,ground+2.18,z+.026,w*.82,.033,.014,0xc0ad83)
      box(x+.46*w,ground+.036,z+.112,.042,.974,.048,metal)
      for(const d of [.7,1.3,1.8])box(x+.8*w,ground+d,z+.025,.031,.091,.012,0x897362)
    }
    box((a+b)/2,ground+.055,z+.103,b-a,.143,.1,0xc2bbb2)
    box((a+b)/2,ground+1.009,z+.124,b-a,.043,.063,0xd4cdc6)
    for(const dy of [.088,1.02,2.52,3.21])box((a+b)/2,ground+dy,z+.076,b-a,.056,.053,metal)
    glass.quad([a,y,z+.042],[b,y,z+.042],[b,h,z+.042],[a,h,z+.042],0x758682,[.18,.44,1,.67])
  }
  for(const [i,[a,b,l,r,y]] of land.entries()){
    if(i===0){
      // OSM's two portals open east into the actual sidewalk. Their packed
      // pavement is slightly sloped; the hall floor must not flicker against it.
      const second=[-19.91,centres[0]-1.34,centres[0]+1.34,centres[1]-1.34,centres[1]+1.34,-2.03]
      floor(a,face-.94,l,-5.61,y,terrazzo)
      groundFinish(inner+.16,face-.94,-5.61,r,y)
      for(let j=1;j<second.length;j++){
        if(j%2===1)groundFinish(face-.94,face,second[j-1],second[j],y)
        else{
          const door=j===2?0:1,L=second[j-1],R=second[j],p=kalaLocal(kalaADoors[door].point)[0]
          for(let k=0;k<12;k++){
            const U=face-.94+(p+1.04-(face-.94))*k/12,V=face-.94+(p+1.04-(face-.94))*(k+1)/12
            tile.quad([U,doorGround(U,door),L],[V,doorGround(V,door),L],
              [V,doorGround(V,door),R],[U,doorGround(U,door),R],terrazzo)
          }
        }
      }
    }else{
      floor(a,b,l,r,y+.001)
      // Finish the underside as real landings, not floating top faces.
      box((a+b)/2,y-.17,(l+r)/2,b-a,.163,r-l,0x848782)
    }
  }
  for(const [i,[a,b,l,r,y]] of northSlabs.entries()){
    // Close at the west service ramp and the future lift corner: only the
    // published ground corridor and its public switchback stairs are open.
    if(i===0)floor(a,b,-20.795,-19.907,y+.001,terrazzo)
    else if(i>1)floor(a,b,l,i===5?-20.799:r,y+.001,ash)
    if(i>1){const end=i===5?-20.799:r;box((a+b)/2,y-.17,(l+end)/2,b-a,.163,end-l,0x848782)}
  }
  reserve(-28.44,face,-19.91,-5.66,hallCeil,0x4e5151)
  reserve(-27.61,-22.85,-21.23,-19.903,hallCeil,0x4e5151)
  aroundSouthShaft(inner+.08,face,-5.66,-2.03,(a,b,l,r)=>reserve(a,b,l,r,hallCeil,0x4e5151))
  if(redi){
    wall(-28.44,-19.91,-28.44,-18.95,ground,hallCeil,brick)
    wall(-28.44,-15.75,-28.44,-5.66,ground,hallCeil,brick)
  }else wall(-28.44,-19.91,-28.44,-5.66,ground,hallCeil,brick)
  wall(-28.44,-19.91,-27.61,-19.91,ground,hallCeil,dark)
  wall(-22.85,-19.91,face,-19.91,ground,hallCeil,dark)
  wall(-27.61,-19.91,-27.61,-20.79,ground,hallCeil,brick)
  wall(-22.85,-19.91,-22.85,-21.23,ground,hallCeil,dark)
  if(extended)approachGlass(-27.61,-25,-20.79)
  else wall(-27.61,-20.79,-25.00,-20.79,ground,hallCeil,brick)
  wall(-28.44,-5.66,inner+.01,-5.66,ground,hallCeil,brick)
  wall(inner+.01,-5.66,inner+.01,-4.1,ground,hallCeil,dark)
  wall(face,-2.03,inner+.01,-2.03,ground,hallCeil,brick)
  const borders=[-19.91,centres[0]-1.34,centres[0]+1.34,centres[1]-1.34,centres[1]+1.34,-2.03]
  for(let k=1;k<borders.length;k++){
    const l=borders[k-1],r=borders[k],leaf=k%2===0
    const d=leaf?(k===2?0:1):undefined
    const p=d===undefined?face:kalaLocal(kalaADoors[d].point)[0]
    if(leaf){wall(p,l,p,r,ground+2.61,hallCeil,metal)
      for(const v of [l+.026,r-.026])box(p,ground-.017,v,.086,2.63,.099,dark)
    }else{
      wall(p,l,p,r,ground-.065,ground+.26,dark)
      glass.quad([p,ground+.26,l],[p,ground+.26,r],[p,ground+2.59,r],[p,ground+2.59,l],0x83a4a9)
      wall(p,l,p,r,ground+2.59,hallCeil,brick)
      for(let v=l+.08;v<r;v+=1.17){box(p,ground,v,.086,2.65,.067,metal)
        wall(p-.009,v,p-.009,Math.min(v+1.16,r),ground+1.12,ground+1.17,metal)}
    }
  }
  if(extended){
    for(const [a,b] of [[-19.44,-14.36],[-13.10,-8.02]]){
      const z=(a+b)/2
      box(-21.09,hallCeil,z,.19,3.27,b-a,0x303c40)
      for(let i=0;i<4;i++){
        const d=a+(i+.5)*(b-a)/4
        box(-20.98,hallCeil+.09,d,.068,2.91,(b-a)/4-.064,0x547078)
        box(-20.935,hallCeil+.72,d,.021,.104,1.07,0xadbbb9)
        box(-20.93,hallCeil+2.27,d,.026,.067,1.07,0x88979a)
      }
      box(-20.92,hallCeil+1.57,z,.055,.073,b-a,metal)
      glass.quad([-20.93,hallCeil,a],[-20.93,hallCeil,b],[-20.93,10.43,b],[-20.93,10.43,a],0x668d93)
    }
    for(const u of [-27.91,-21.95])box(u,hallCeil-.21,-12.55,.29,.21,14.61,0xe7ded1)
    for(const u of [-27.61,-22.10])box(u,hallCeil-.216,-12.54,.043,.039,14.56,0xffefd4)
    for(const v of [-19.81,-5.56])box(-24.935,hallCeil-.32,v,6.99,.32,.18,0xdfd7ca)
  }
  for(let v=-18.92;v<-6;v+=1.82){
    reserve(-27.75,-22.14,v,v+1.78,hallCeil-.067,extended?0xaba8a1:0x606565)
    if(extended&&quality==='high')for(let j=0;j<31;j++)
      reserve(-27.75,-22.14,v+j*.057,v+j*.057+.008,hallCeil-.069,0x686661)
    for(const u of [-27.30,-22.75])
      box(u,hallCeil-.085,v+.9,.054,.027,1.76,0xa5a6a1)
    for(const [u,d] of [[-26.31,v+.48],[-23.56,v+1.28]]){
      for(let f=0;f<8;f++){
        const t=f*Math.PI/4,n=t+Math.PI/4,r=.11
        quad([u+r*Math.cos(t),hallCeil-.16,d+r*Math.sin(t)],
          [u+r*Math.cos(n),hallCeil-.16,d+r*Math.sin(n)],
          [u+r*Math.cos(n),hallCeil-.062,d+r*Math.sin(n)],
          [u+r*Math.cos(t),hallCeil-.062,d+r*Math.sin(t)],metal)
      }
      const disk=(i:number):Point=>[u+.098*Math.cos(i*Math.PI/4),hallCeil-.161,d+.098*Math.sin(i*Math.PI/4)]
      for(let f=0;f<8;f+=2)quad([u,hallCeil-.161,d],disk(f+2),disk(f+1),disk(f),light)
    }
  }
  for(const v of extended?readers:[-17.53,-9.0,-6.01]){
    if(extended){
      box(-26.7,ground,v,.245,.052,.23,dark)
      box(-26.7,ground+.051,v,.112,.944,.122,0xaab5b5)
      box(-26.7,ground+.906,v,.193,.326,.219,dark)
      for(const d of [-1,1]){
        box(-26.7,ground+.92,v+d*.11,.183,.287,.046,0x028dc9)
        box(-26.7,ground+1.029,v+d*.141,.121,.133,.029,0x172b33)
        box(-26.7,ground+.964,v+d*.14,.065,.028,.021,0xc0ebe4)
      }
      continue
    }
    box(-26.7,ground,v,.175,.91,.15,0x7b8480)
    box(-26.69,ground+.86,v,.245,.184,.222,0x155f91)
  }
  // North enclosure is tied to its own georeferenced stair pair. Its
  // approach is at the hall's north end, not at either A leaf or on level 1.
  const northLeft=north.upper-north.half-.045,northRight=north.lower+north.half+.055
  const northWest=north.west-1.39,northEast=-22.94
  reserve(northWest,northEast,northLeft,northRight,roof,0x424c50)
  wall(northWest,northLeft,northWest,northRight,ground,roof,brick)
  if(lift){
    wall(northEast,-22.52,northEast,northRight,ground,roof,ash)
    wall(northWest,northLeft,-25.29,northLeft,ground,roof,ash)
    wall(-25.29,northLeft,kalaNorthLift.door,northLeft,ground+2.52,top-.02,ash)
    wall(-25.12,-24.10,kalaNorthLift.door-.02,-24.10,top,top+2.45,ash)
    wall(-25.29,-24.16,kalaNorthLift.door-.02,-24.16,ground,ground+2.51,ash)
    wall(-25.29,-24.16,-25.29,northLeft,ground,ground+2.51,ash)
    reserve(-25.29,kalaNorthLift.door,-24.16,-20.81,hallCeil,0x51595c)
    for(const [a,b,l,r,y] of liftSlabs){
      floor(a,b,l,r,y+.002,y===ground?0x777c77:ash)
      box((a+b)/2,y-.10,(l+r)/2,b-a,.099,r-l,0x7f8885)
    }
  }else{
    wall(northEast,northLeft,northEast,northRight,ground,roof,ash)
    wall(northWest,northLeft,northEast,northLeft,ground,roof,ash)
  }
  if(extended){
    wall(northWest,northRight,-27.61,northRight,ground,roof,brick)
    wall(-27.61,northRight,-25.21,northRight,hallCeil,roof,brick)
  }else wall(northWest,northRight,-25.21,northRight,ground,roof,brick)
  wall(-25.21,northRight,northEast,northRight,ground+2.74,top-.016,brick)
  wall(-25.21,northRight,northMouth[0],northRight,top-.016,roof,ash)
  wall(northMouth[1],northRight,northEast,northRight,top-.016,roof,ash)
  const sill=-20.53
  wall(northMouth[0],northRight,northMouth[0],sill,top,top+2.61,dark)
  wall(northMouth[1],sill,northMouth[1],northRight,top,top+2.61,dark)
  reserve(northMouth[0],northMouth[1],northRight,sill,top+2.61,0x566469)
  // Retain the public aisle alongside the opening; its edge has a
  // deterministic guard except where it meets the actual stair mouth.
  for(const [a,b] of [[-30.56,northMouth[0]],[northMouth[1],-22.95]]){
    for(const y of [top+.48,top+1.0])box((a+b)/2,y,-20.81,b-a,.048,.064,metal)
    for(let u=a+.055;u<b;u+=.68)box(u,top,-20.81,.05,1.05,.064,metal)
  }
  floor(-25.20,-22.94,-21.94,-20.795,ground+.001,terrazzo)
  // The real north lift lobby is nearby, but the unmeasured cabin and
  // landings are not a hidden shortcut in this fixture.
  if(!lift)box(-23.50,top,-23.36,1.10,2.48,.94,0x596466)
  // South stair's validated enclosure; dimensions and deck overlap are
  // unchanged. Both banks use the same tread and landing construction.
  const edgeL=upperLane-half-.07,edgeR=lowerLane+half+.05
  const nearW=west-1.56,nearE=-22.37
  reserve(nearW,nearE,edgeL,edgeR,roof,0x424c50)
  wall(nearW,edgeL,nearW,edgeR,ground,roof,brick)
  wall(nearW,edgeR,nearE,edgeR,ground,roof,ash)
  if(southLift){
    wall(nearE,kalaSouthLift.v-kalaSouthLift.side-.025,nearE,edgeL,ground,roof,ash)
    for(const [a,b,l,r,y] of southLiftSlabs){
      // The ground floor is already part of the continuous A street hall.
      if(y===ground)continue
      floor(a,b,l,r,y+.002,ash)
      box((a+b)/2,y-.095,(l+r)/2,b-a,.09,r-l,0x7f8885)
    }
    const southWest=-24.982,southEast=-23.89
    wall(southWest,-2.023,southWest,-3.92,top,top+2.53,ash)
    wall(southEast,-3.56,southEast,edgeL,top,top+2.53,ash)
    reserve(southWest,-21.76,-3.62,-2.023,top+2.68,0x566469)
    reserve(southWest,southEast,-5.62,-3.62,top+2.68,0x566469)
  }else wall(nearE,edgeR,nearE,edgeL,ground,roof,ash)
  wall(nearW,edgeL,-25.34,edgeL,ground,top-.015,brick)
  wall(-25.34,edgeL,nearE,edgeL,ground+2.72,top-.015,brick)
  wall(nearW,edgeL,inner-.19,edgeL,top-.015,roof,extended?brick:ash)
  wall(nearE,edgeL,-22.42,edgeL,top-.015,roof,ash)
  // Stop all rail supports before the real deck's walkway.
  reserve(inner-.19,-22.42,edgeL,-6.64,top+2.63,0x566469)
  wall(inner-.19,edgeL,inner-.19,-6.64,top,top+2.63,dark)
  wall(-22.42,edgeL,-22.42,-6.64,top,top+2.63,dark)
  if(extended){
    for(const [a,b,z,h] of [[nearW,inner-.21,edgeL,-1],[northWest,northMouth[0],northRight,1]]){
      for(const y of [top+.02,top+2.85,roof-.09])box((a+b)/2,y,z+h*.073,b-a,.079,.114,metal)
      const u=(a+b)/2
      box(u,top+.51,z+h*.09,2.26,1.91,.132,dark)
      box(u,top+.56,z+h*.16,2.16,1.81,.031,0xe3e6e3)
      for(let j=0;j<6;j++){
        const x=u-.88+j*.35
        box(x,top+1.87,z+h*.186,.305,.14,.017,j%2?0x217396:0x155c7e)
        for(let k=0;k<12;k++)box(x,top+.69+k*.096,z+h*.186,.26+(k*j%4)*.009,.024,.017,0x586165)
      }
      box(u,top+2.45,z+h*.154,2.3,.049,.119,light)
    }
  }
  for(const b of banks)for(let i=0;i<4;i++){
    const {west,inner,half,lower,upper}=b
    const v=i%2?upper:lower,begin=i%2?west:inner,end=i%2?inner:west
    const steps=15
    for(let k=0;k<steps;k++){
      const a=begin+(end-begin)*k/steps,edge=begin+(end-begin)*(k+1)/steps
      const y=stepY(i,(a+edge)/2,b),last=k?stepY(i,a-(end-begin)/(2*steps),b):riser(i)
      floor(Math.min(a,edge),Math.max(a,edge),v-half,v+half,y,0xa7aa9d)
      wall(a,v-half,a,v+half,last,y,0x757975)
      if(!extended)reserve(Math.min(a,edge),Math.max(a,edge),v-half+.025,v+half-.025,y+.002,0xdadbd0)
      const nose=begin<end?Math.min(a+.023,edge):Math.max(a-.023,edge)
      solid.quad([a,y+.006,v-half+.035],[nose,y+.006,v-half+.035],
        [nose,y+.006,v+half-.035],[a,y+.006,v+half-.035],k===0||k===steps-1?0xefe2ad:0x51534d)
    }
    wall(end,v-half,end,v+half,stepY(i,end-(end-begin)/(2*steps),b),riser(i+1),0x757975)
    const ys=stepY(i,west,b),ye=stepY(i,inner,b)
    quad([west,ys-.234,v-half],[inner,ye-.234,v-half],[inner,ye-.234,v+half],[west,ys-.234,v+half],0xacafa7)
    for(const side of [-1,1]){
      const d=v+side*half
      const strip=(y:number,h:number,t:number)=>{
        quad([west,ys+y,d],[inner,ye+y,d],[inner,ye+y+h,d],[west,ys+y+h,d],t)
        quad([west,ys+y+h,d],[inner,ye+y+h,d],[inner,ye+y+h,d-side*.046],[west,ys+y+h,d-side*.046],0xb8c0bd)
      }
      strip(-.234,.306,0x707777)
      strip(.954,.052,dark)
      if(extended){
        strip(.597,.036,metal)
        const z=d-side*.105
        quad([west,ys+.901,z],[inner,ye+.901,z],[inner,ye+.95,z],[west,ys+.95,z],metal)
        quad([west,ys+.95,z],[inner,ye+.95,z],[inner,ye+.95,z+side*.047],[west,ys+.95,z+side*.047],0xd2d4d0)
        for(const x of [west,(west+inner)/2,inner])box(x,stepY(i,x,b)+.896,d-side*.055,.045,.04,.113,metal)
        if((i%2===1)===(side<0))
          glass.quad([west,ys+.08,d],[inner,ye+.08,d],[inner,ye+.937,d],[west,ys+.937,d],0x749296)
      }
      for(let u=west+.18;u<inner-.09;u+=.81)box(u,stepY(i,u,b),d,.044,.98,.054,metal)
      for(const u of [west,inner])box(u,stepY(i,u,b),d,.057,.96,.064,metal)
    }
    const outer=i%2?v-half:v+half
    for(const u of [west+.53,inner-.73]){
      const y=stepY(i,u,b)+1.85,d=outer+(i%2?.052:-.052)
      box(u,y,outer,.68,.126,.112,dark)
      box(u,y+.023,d,.61,.077,.036,light)
    }
    if(i%2===0){
      const y=riser(i+1),u=b===south?nearW:northWest,m=(lower+upper)/2
      box(u+.08,y+.92,m,.092,.057,lower-upper+half*2-.21,metal)
      if(extended){
        const w=lower-upper-half*2+.21
        box(west,y+.902,m,.051,.048,w,metal)
        for(const z of [upper-half+.105,lower+half-.105]){
          box((u+west)/2,y+.902,z,west-u-.08,.048,.047,metal)
          box(u+.066,y+.86,z,.13,.063,.048,metal)
        }
        for(const offset of [.08,.14,.2])box(west-offset,y+.006,m,.03,.004,lower-upper+half*2-.36,0xe2d6af)
        if(!i)box(inner,y+rise+.902,m,.051,.048,w,metal)
      }
      for(const d of [lower,upper]){
        box(u+.079,y+.91,d,.151,.064,.06,metal)
        box(u+.06,y+1.94,d,.125,.31,.61,dark)
        box(u+.12,y+1.977,d,.031,.24,.55,light)
      }
      for(const d of [lower+half,upper-half]){
        box((u+west)/2,y+.92,d,west-u,.057,.068,metal)
        box((u+west)/2,y+.89,d,.055,.07,.155,metal)
      }
    }
  }
  if(extended){
    const way=concourseSigns(solid,'Kalasatama','Fiskehamnen')
    const panel=(u:number,v:number,x:number,z:number,y:number,w:number,h:number,plate:Parameters<typeof way.face>[5])=>
      way.face([u,v],[x,z],y,w,h,plate)
    const track=(east:boolean)=>east?'1    Itään · Österut':'2    Keskusta · Centrum'
    const termini=(east:boolean)=>east?'Vuosaari / Mellunmäki':'Tapiola / Kivenlahti'
    for(const [z,s] of [[-18.79,-1],[-6.85,1]]){
      const x=-25.19
      box(x,6.12,z,3.54,.48,.166,dark)
      for(const d of [-1.25,1.25])box(x+d,6.6,z,.05,.53,.05,metal)
      sign([x+1.73*s,6.157,z-s*.09],[x-1.73*s,6.157,z-s*.09],
        track(s>0),termini(s>0),.406,true)
      panel(x,z+s*.09,0,-s,6.157,3.46,.406,['A','Hermannin rantatie','Hermanstads strandväg',s>0?'→':'←'])
      for(const a of [-27.41,-23.41])box(a,ground+.006,z,3.97,.008,.087,0xe6e1d3)
    }
    for(const [a,b] of [[-19.85,-19.45],[-14.35,-13.11],[-8,-5.7]]){
      const z=(a+b)/2
      wall(-23.415,a,-23.415,b,ground,7.16,brick)
      box(-23.435,ground,z,.074,.228,b-a,metal)
      for(const d of [a,b])box(-23.45,ground,d,.071,3.417,.058,metal)
      if(b-a<1)continue
      box(-23.478,ground+.91,z,.084,1.34,b-a-.22,dark)
      box(-23.527,ground+.94,z,.024,1.28,b-a-.28,0xdedbc5)
      panel(-23.55,z,1,0,ground+1.89,b-a-.34,.224,'name')
      for(let j=0;j<8;j++)box(-23.543,ground+1.09+j*.081,z,.01,.028,b-a-.47,j%2?0x48798d:0x80584a)
    }
    for(const [a,b,z,d] of [[nearW,inner-.21,edgeL,-1],[northWest,northMouth[0],northRight,1]])
      panel((a+b)/2,z+d*.19,0,-d,top+2.07,2.058,.253,'platform')
    for(const [xFace,z,d] of [[-24.82,-21.53,1],[-24.97,-2.87,-1]]){
      box(xFace,6.24,z,.075,.298,1.235,dark)
      sign([xFace+.041,6.256,z+.598],[xFace+.041,6.256,z-.598],
        track(d<0),termini(d<0),.261)
      for(const v of [z-.49,z+.49])box(xFace,6.53,v,.027,.66,.032,metal)
      const zFace=z+d*.91
      box(-24.73,6.13,zFace,.77,.25,.079,dark)
      panel(-24.73,zFace+d*.046,0,-d,6.148,.724,.201,'lift')
      for(const u of [-25.01,-24.45])box(u,6.38,zFace,.019,.81,.021,metal)
    }
    const posterX=-27.55,posterZ=-20.32
    box(posterX,ground+.77,posterZ,.074,1.42,.72,dark)
    box(posterX,ground+.798,posterZ,.087,1.363,.663,0xf5dfaa)
    box(posterX+.048,ground+1.995,posterZ,.016,.083,.46,0xfffcf4)
    for(let j=0;j<7;j++){
      const f=.28-.03*j
      box(posterX+.052,ground+1.12+.09*j,posterZ,.021,.073,.51-f,j%2?0xa35e2e:0xd08b4d)
    }
    const machines=[-14.56,-13.51]
    const rear=-28.44
    for(const v of machines){
      box(rear+.36,ground,v,.71,.12,.87,dark)
      box(rear+.364,ground+.12,v,.68,1.84,.93,0xaab3b4)
      box(rear+.42,ground+1.96,v,.6,.11,.93,metal)
      box(rear+.71,ground+.18,v,.044,1.71,.85,0x26373e)
      box(rear+.739,ground+1.03,v+.068,.031,.51,.547,0x178dc0)
      for(const d of [-.09,.09])box(rear+.756,ground+1.13+d*.4,v+.069,.013,.055,.403,0xd7e9ef)
      box(rear+.761,ground+.66,v,.084,.144,.57,0x111f22)
      box(rear+.804,ground+.652,v,.078,.025,.59,0x91a0a4)
      box(rear+.755,ground+1.2,v-.294,.066,.136,.105,0xe1b342)
      for(let j=0;j<4;j++)box(rear+.766,ground+.9+j*.069,v-.30,.05,.049,.048,0x77c5b3)
      panel(rear+.742,v,-1,0,ground+1.65,.814,.142,'tickets')
    }
    box(rear+.28,ground+2.17,-14.05,.51,.382,2.01,dark)
    panel(rear+.544,-14.05,-1,0,ground+2.192,1.96,.331,'tickets')
    for(const v of [-10.94,-8.51]){
      box(rear+.062,ground+.58,v,.123,1.73,2.12,dark)
      box(rear+.124,ground+.62,v,.033,1.65,2.02,0xf2f1e8)
      panel(rear+.147,v,-1,0,ground+2.01,1.96,.208,'platform')
      for(let j=0;j<5;j++){
        const d=v+.778-.388*j
        box(rear+.159,ground+1.73,d,.013,.157,.334,0x137ba1)
        for(let k=0;k<11;k++)box(rear+.158,ground+.724+k*.087,d,.013,.025,.329-(j*11+k*5)%8*.011,k%3?0x83969f:dark)
      }
      box(rear+.18,ground+2.35,v,.126,.041,1.99,0xffecc8)
    }
    for(const z of [-19.42,-15.71,-12.59,-9.61,-6.02]){
      box(rear+.046,ground,z,.086,3.38,.093,metal)
      box(rear+.11,6.68,z,.162,.09,.121,dark)
    }
    box(rear+.08,ground,-10.65,.14,.196,9.96,metal)
    for(const [a,b] of [[-15.73,-5.71],[-19.8,-19.02]])box(rear+.13,6.67,(a+b)/2,.087,.048,b-a,0xfff1de)
    for(const t of kalaADoors){
      const [u,y,v]=kalaLocal(t.point)
      for(const d of [-1,1]){
        const x=u-.15,z=v+d*1.218
        box(x,y,z,.135,2.61,.156,0x8e989c)
        box(x-.094,y+.78,z,.062,.64,.04,0xcac9be)
        box(x-.09,y+.09,z,.13,.14,.118,metal)
        box(u-.46,y+2.49,v+d*.645,.11,.049,1.17,light)
        box(u-.516,y+.049,v+d*.57,1.13,.011,1.091,0x464342)
      }
      for(const x of [u-1.11,u-.014,u+.103])box(x,y+.059,v,.042,.008,2.28,metal)
      for(const d of [-1,1]){
        const z=v+d*1.099
        box(u-.185,y+.059,z,.064,2.403,.062,dark)
        box(u-.224,y+.87,z,.065,.491,.039,0xcac9be)
        box(u-.205,y+.066,z,.047,.18,.074,metal)
      }
      box(u-.081,y+2.66,v,.17,.62,2.68,dark)
      panel(u-.17,v,1,0,y+2.721,2.55,.423,['A','Hermannin rantatie','Hermanstads strandväg','↑'])
      panel(u+.01,v,-1,0,y+2.721,2.55,.423,{letter:'A',fascia:true})
      box(u+.26,y+3.26,v,.98,.131,3.08,metal)
      box(u+.69,y+3.24,v,.089,.056,3,light)
      for(const side of [-1,1]){
        const vEdge=v+side*1.18
        box(u+.084,y+.022,vEdge,.081,2.44,.084,metal)
        box(u+.084,y+.94,vEdge,.105,.084,.144,0xbeb9b0)
        box(u+.08,y+1.52,vEdge,.062,.062,.142,0xc7351c)
      }
      box(u+.03,y+2.476,v,.29,.121,2.57,0x8b908d)
    }
    const head=[[...southMouth,-6.64,1],[...northMouth,-20.53,-1]]
    for(const [a,b,z,s] of head){
      const x=(a+b)/2
      box(x,top+2.35,z,b-a,.46,.21,dark)
      box(x,top+2.33,z,.91*(b-a),.032,.22,light)
      panel(x,z-s*.114,0,s,top+2.392,b-a-.093,.376,['A B','Hermannin rantatie','Hermanstads strandväg','↓'])
      for(const j of [a,b]){
        box(j,top,z,.118,2.367,.16,metal)
        box(j,top+.87,z-s*.11,.068,.47,.045,0xd3d1c9)
        box(j,top,z,.132,.224,.165,dark)
      }
      box(x,top+.014,z+s*.312,b-a-.173,.013,.71,0x444444)
      for(const i of [-1,1])box(x+i*(b-a)*.36,top+2.81,z,.055,1.19,.063,dark)
    }
    const plates=new Group()
    plates.position.set(...kalaWorld([0,0,0]))
    plates.rotation.y=-theta
    g.add(plates)
    frees.push(way.finish(plates))
  }
  function sign(a:Point,b:Point,title:string,note:string,height=.40,withLift=false){
    if(typeof document==='undefined')return
    const c=document.createElement('canvas');c.width=768;c.height=101
    const p=c.getContext('2d')!;p.fillStyle='#d82d1b';p.fillRect(0,0,768,63);p.fillStyle='#f7f5e9';p.fillRect(0,63,768,38)
    const x=withLift?212:22
    p.font='650 42px Manrope,Arial';p.fillStyle='white';p.fillText(title,x,46,746-x)
    p.font='bold 24px sans-serif';p.fillStyle='#1e4351';p.fillText(note,x,90,746-x)
    if(withLift){
      signSymbol(p,'↑',0,0,95,101)
      signSymbol(p,'lift',96,0,95,101)
    }
    const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace
    const q=new Batch(kalaWorld,t);q.quad(a,b,[b[0],b[1]+height,b[2]],[a[0],a[1]+height,a[2]],0xffffff)
    const off=q.finish(g);frees.push(()=>{off();t.dispose()})
  }
  if(!extended)for(const i of [0,1] as const){
    const v=centres[i],u=kalaLocal(kalaADoors[i].point)[0]
    sign([u+.033,6.43,v-1.27],[u+.033,6.43,v+1.27],'M Kalasatama · Fiskehamnen','A  Hermannin rantatie')
    sign([u-.03,6.52,v+1.04],[u-.03,6.52,v-1.04],'Ulos · Utgång','A  Hermannin rantatie',.29)
  }
  if(!extended)sign([inner+.16,6.56,-2.06],[inner+.16,6.56,-3.95],'Itään · Österut','Vuosaari / Mellunmäki',.35)
  // The old route is closed, but the actual stair continues sideways over
  // this landing. Give the visitor a legible wall sign, not a ghost doorway.
  sign([-22.389,middle+1.32,-4.26],[-22.389,middle+1.32,-5.38],'Ei kulkua','Ingen passage',.26)
  if(!extended)sign([-23.65,15.62,-6.57],[-24.9,15.62,-6.57],'Ulos · Utgång','A  Hermannin rantatie',.32)
  if(!extended)sign([-27.53,6.47,-19.87],[-23.18,6.47,-19.87],'Länteen · Västerut','Keskusta / Tapiola',.31)
  if(!extended)sign([-25.20,15.45,-20.55],[-23.42,15.45,-20.55],'Ulos · Utgång','A  Hermannin rantatie',.32)
  sign([-22.967,middle+1.2,-21.38],[-22.967,middle+1.2,-22.86],'Ei kulkua','Ingen passage',.25)
  const disposes=[...complete(finishSurfaces(g,tile,masonry,tex,brickTex)),solid.finish(g),glass.finish(g)]
  const pane=g.children.at(-1) as Mesh<never,MeshBasicMaterial>;pane.material.transparent=true;pane.material.opacity=.29;pane.material.depthWrite=false
  for(const car of lifts)g.add(car.group)

  function atWall(u:number,v:number){
    if(between(v,-6.85,-5.36)&&between(u,-25.5,-22.2))
      return !between(u,southMouth[0]+.22,southMouth[1]-.22)
    if(between(v,-20.94,-20.33)&&between(u,-30.68,-22.82))
      return !between(u,northMouth[0]+.22,northMouth[1]-.22)
    return false
  }
  function supports(u:number,v:number,y:number,margin=0){
    if(redi&&Math.abs(y-ground)<.16){
      if(between(u,face-.49,face+.27)&&!centres.some(z=>Math.abs(v-z)<.953))return
      if(readers.some(z=>Math.hypot(u+26.7,v-z)<.31))return
      if(u< -27.54&&between(v,-15.17,-12.91))return
      if(between(u,-23.67,-21.45)&&(between(v,-14.38,-13.08)||between(v,-8.04,-5.67)))return
    }
    if(redi&&Math.abs(y-top)<.18&&atWall(u,v))return
    if(redi&&(u>18||u< -28.15)){
      const h=redi.floor([u,y,v])
      if(h!==undefined&&Math.abs(h-y)<.18)return h
      if(u>18)return
    }
    const values:number[]=[]
    if(lifts.length){
      const from=kalaWorld([u,y,v])
      for(const car of lifts){
        const movable=car.contact.floor(from,from[0],from[2])
        if(car.occupies(from))return movable
        if(movable!==undefined)values.push(movable)
      }
      for(const span of fixedLiftSlabs)
        if(atSlab(u,v,span,margin)&&Math.abs(y-span[4])<.18)values.push(span[4])
    }
    const groundY=ramp(u,v)
    if(groundY!==undefined)values.push(groundY)
    if(atSlab(u,v,concourse,margin)&&notBelowUpperStair(u,v)&&groundY===undefined)values.push(ground)
    for(const span of [...land.slice(1),...northSlabs]){
      if(span===northHall&&v< -20.77&&u< -25.16+margin)continue
      if(span===northDock&&(v> -20.80&&!between(u,northMouth[0]+margin,northMouth[1]-margin)||
        v< -22.89&&u> -24.09-margin))continue
      if(atSlab(u,v,span,margin))values.push(span[4])
    }
    for(const b of banks)for(let i=0;i<4;i++)
      if(between(u,b.west-.014,b.inner+.014)&&Math.abs(v-(i%2?b.upper:b.lower))<=b.half-margin)values.push(stepY(i,u,b))
    if(between(u,-25.46,-22.23)&&between(v,-8.52,-6.24))values.push(top)
    if(between(u,northMouth[0]+margin,northMouth[1]-margin)&&between(v,-21.68,-20.01))values.push(top)
    // Past the portal wall the exact deck owns footing; overlap the older
    // journey before the contact-radius margin would block a sideways exit.
    if(between(u,-25.46,-22.23)&&between(v,-20.45,-19.91))values.push(top)
    return values.reduce<number|undefined>((a,k)=>Math.abs(y-k)>.18||a!==undefined&&Math.abs(k-y)>=Math.abs(a-y)?a:k,undefined)
  }
  const contact:StationContact={
    floor(p,x,z){const [u,y,v]=kalaLocal([x,p[1],z]);return supports(u,v,y,.116)},
    obstructed(a,b){
      if(redi?.blocked(kalaLocal(a),kalaLocal(b))||lifts.some(car=>car.contact.obstructed(a,b)))return true
      const [u,y,v]=kalaLocal(a),[s,,d]=kalaLocal(b)
      // Guard the route by the same 3-D bearing surfaces that drew the treads;
      // no passage at the level-one gallery, or beside the street jambs.
      const next=supports(s,d,y,.116)
      if(next===undefined)return true
      if(y<ground+.22&&Math.max(u,s)>face-.08){
        const uGate=(u+s)*.5,dGate=(v+d)*.5
        if(Math.abs(uGate-face)<.18&&!centres.some(k=>Math.abs(dGate-k)<1.12))return true
      }
      return false
    },
    ...(lifts.length?{
      carry:(at:Point)=>redi?.carrying(kalaLocal(at)),
      advanceSupport(at:Point,dt:number){
        let carried=redi?.advance(kalaLocal(at),dt)
        for(const car of lifts){
          const y=car.contact.advanceSupport?.(at,dt)
          carried??=y
        }
        return carried
      },
      interaction(at:Point,apply?:boolean){
        for(const car of lifts){
          const result=car.contact.interaction?.(at,apply)
          if(result)return result
        }
        return redi?.interaction(kalaLocal(at),apply)
      },
      ownsFloor(at:Point){
        if(lifts.some(car=>car.contact.ownsFloor?.(at)))return true
        const [u,y,v]=kalaLocal(at)
        if(redi&&u>18)return supports(u,v,y)!==undefined
        return !!southLift&&Math.abs(y-top)<.04&&[southLanding,southLeg].some(s=>atSlab(u,v,s,.116))
      },
      canSave(at:Point){return (redi?.canSave(kalaLocal(at))??true)&&lifts.every(car=>car.contact.canSave?.(at)??true)},
    }:{}),
  }
  const streetStart=(i:0|1)=>{const [u,y,v]=kalaLocal(kalaADoors[i].point);return kalaWorld([u+1.93,y,v])}
  // Along and across the station, in metres.
  const pose={x:1742,y:0,z:-1942,tx:C,tz:S}
  const groundCuts:Cut[]=([
    [-30.94,-21.46,-19.94,-2.02],[-30.56,-22.84,-23.89,-19.88],
    ...(lift?[[-25.30,-22.71,-24.23,-22.48]]:[]),
    ...(redi?[[-34.86,-31.54,-24,-18.95],[-34.86,-28.42,-18.96,-15.75],[20,64,-11.3,-5.96],
      [23,64,-28.2,-2.27],[63.99,93,-21.5,-16.5],[107,136,39,52]]:[]),
  ] as [number,number,number,number][]).map(([a,b,c,d])=>({p:pose,s:[a,b],r:[c,d]}))
  if(redi)groundCuts.push({p:pose,s:[30.29,61],r:[3.99,10.01],above:7.94})
  const terrainCut=(x?:number,z?:number,size=0)=>plainCuts(groundCuts,x,z,size)
  const common={station:station.id,surfaceKey:'13-0',label:'A',group:g,residency:redi?.interior.residency,contact,pavementApron:.75,terrainCut,groundCuts,
    departureScreens:redi?[
      {at:kalaWorld([38.15,15.25,-23.11]),bearing:theta+Math.PI/2,width:.94,roof:17.29},
      {at:kalaWorld([38.15,15.25,-4.77]),bearing:theta+Math.PI/2,width:.93,roof:17.29,amber:true},
    ] as const:undefined,
    roomName:redi?'Hermannin rantatie · REDI':'Hermannin rantatie street hall',
    contains(p:Point){const [u,y,v]=kalaLocal(p);return lifts.some(car=>car.contains(p))||supports(u,v,y)!==undefined},
    streetSight(p:Point){return p[1]<4.35},
    parts:redi?['kalasatama-street','kalasatama-lifts','redi-hall'] as const:['kalasatama-street','kalasatama-lifts'] as const,
    aboveGround:true,platformDeckAt:redi?(p:Point)=>{
      const [u,y,v]=kalaLocal(p)
      if(Math.abs(y-top)<.04&&Math.abs(u-35)<1.08){
        if(between(v,-7.09,-5.47))return 0
        if(between(v,-22.55,-20.93))return 1
      }
      return kalaPhysicalDeck(p)
    }:kalaPhysicalDeck,
    blocksNativePlatformAt(p:Point){
      const [u,y,v]=kalaLocal(p)
      if(lifts.some(car=>car.occupies(p))&&supports(u,v,y,.116)===undefined)return true
      if(redi&&Math.abs(y-top)<.18&&atWall(u,v))return true
      return Math.abs(y-top)<.15&&between(u,-30.68,-22.82)&&between(v,-22.66,-20.78)&&
        supports(u,v,y,.116)===undefined
    },
    update(clock=0){redi?.update(clock);for(const car of lifts)car.update()},dispose(){redi?.dispose();for(const car of lifts)car.dispose();for(const f of [...frees,...disposes])f();tex?.dispose();brickTex?.dispose();g.removeFromParent();g.clear()},
  }
  const doors=([0,1] as const).map(i=>({...common,entrance:i===0?kalaNorthA:kalaSouthA,threshold:kalaADoors[i],
    streetStart:streetStart(i),streetName:'Hermannin rantatie · '+(i===0?'north':'south')} satisfies StreetPortal))
  const extra=redi?kalaExtensions.map(d=>{
    const {point:[x,y,z],outward:o}=d.threshold
    const start:Point=[x+1.93*Math.sin(o),y,z-1.93*Math.cos(o)]
    return {...common,...d,streetStart:start} satisfies StreetPortal
  }):[]
  return {doors,lift,southLift,extra}
}
