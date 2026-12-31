import {DataTexture,LinearFilter,LinearMipmapLinearFilter,MeshBasicMaterial,MeshLambertMaterial,RepeatWrapping,SRGBColorSpace,DoubleSide,Vector4,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {attribute,cameraPosition,diffuseColor,float,mix,output,normalWorldGeometry,faceDirection,positionWorld,reflect,select,smoothstep,texture,vec2,vec3,vec4,normalize} from 'three/tsl'
import {dress,ink,painted} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {PLAIN,tracedRooms,withRoom} from '../../render/optics/rooms.js'
import type {SkyUniforms} from '../../render/weather.js'
import type {Work} from './ground-cuts.js'
import {tracesRooms} from './hall-rooms.js'

type Tone=readonly [number,number,number]
const hash=(x:number,y:number,seed:number)=>{
  let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(seed,974634777)
  n=Math.imul(n^n>>>13,1274126177)
  return ((n^n>>>16)>>>0)/4294967296
}
/** Smooth noise from 0 to 1 that repeats after `wx` and `wy` cells. */
function cloud(x:number,y:number,wx:number,wy:number,seed:number){
  const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g)
  const at=(p:number,q:number)=>hash((p%wx+wx)%wx,(q%wy+wy)%wy,seed)
  return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
}
/** Paint a repeating picture, `wide` by `high` metres, from its lower left corner up. */
function* picture(w:number,h:number,wide:number,high:number,paint:(x:number,y:number,out:[number,number,number])=>void,clear?:(x:number,y:number)=>number):Work<DataTexture>{
  const small=initialLevel.compact?2:1
  w/=small;h/=small
  const pixels=new Uint8Array(w*h*4),out:[number,number,number]=[0,0,0]
  for(let j=0;j<h;j++){
    yield
    for(let i=0;i<w;i++){
      paint((i+.5)/w*wide,(j+.5)/h*high,out)
      const at=4*(j*w+i)
      for(let k=0;k<3;k++)pixels[at+k]=Math.max(0,Math.min(255,out[k]))
      pixels[at+3]=clear?255*clear((i+.5)/w*wide,(j+.5)/h*high):255
    }
  }
  const map=new DataTexture(pixels,w,h)
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}
const set=(out:[number,number,number],[r,g,b]:Tone,by=1)=>{out[0]=r*by;out[1]=g*by;out[2]=b*by}
const step=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}

/** Where wet shoes tread on `wide` by `high` metres of floor, from 0 to 1: patches, the prints of soles, and grit. */
const treads=(wide:number,high:number)=>(x:number,y:number)=>{
  let print=0
  for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
    const i=Math.floor(x/.4)+di,j=Math.floor(y/.4)+dj,n=Math.round(wide/.4),m=Math.round(high/.4),a=(i%n+n)%n,b=(j%m+m)%m
    if(hash(a,b,81)<.35)continue
    const du=x-(i+.2+.6*hash(a,b,82))*.4,dv=y-(j+.2+.6*hash(a,b,83))*.4,turn=(hash(a,b,84)-.5)*1.1+(hash(a,b,85)>.5?Math.PI:0)
    const s=du*Math.cos(turn)+dv*Math.sin(turn),t=dv*Math.cos(turn)-du*Math.sin(turn),wide2=s>-.02?.046:.034
    if(Math.abs(s)<.14&&Math.abs(t)<wide2&&!(s>-.055&&s<-.02)&&(s*62%1+1)%1>.3)print=Math.max(print,.55+.45*hash(a,b,86))
  }
  const patch=cloud(x*1.5,y*1.5,wide*1.5,high*1.5,87),fine=cloud(x*10,y*10,wide*10,high*10,88),grit=hash(Math.floor(x*200),Math.floor(y*200),89)>.985?.3:0
  return Math.min(1,.1+.5*patch+.2*fine+.28*print+grit)
}
/** Metres for one repeat of each picture. */
export const SIZES={tiles:[4,2.6],pavers:[4,4],slats:[4,4],stone:[9,3],lane:[8,12]} as const
/** The glazed tiles of the year 2000: twenty centimetres, worn joints, and a few of a later, whiter batch. */
function tiles(){
  const T=.2
  return picture(1024,672,...SIZES.tiles,(x,y,out)=>{
    const i=Math.floor(x/T),j=Math.floor(y/T),f=x-i*T,g=y-j*T,edge=Math.min(f,T-f,g,T-g)
    const own=hash(i,j,3),patch=cloud(i/5,j/4,4,4,9)
    // Whoever repaired the wall took what the shop had.
    const later=own>.985||patch>.86&&own>.45,dark=y<.4
    const joint=.0026+.0011*cloud(x*9,y*9,36,24,5)
    if(edge<joint){
      const gone=cloud(x*3,y*3,12,8,12)>.78?.6:1
      set(out,dark?[58,53,48]:[150,140,123],gone*(.84+.24*cloud(x*24,y*24,96,63,8))*(.78+.22*step(.35,1.1,y)))
    }else{
      const base:Tone=dark?[80,71,64]:later?[232,231,223]:[217,209,190]
      const cast=hash(i,j,21)-.5
      let light=1+(own-.5)*.065+(later?0:(patch-.5)*.05)
      // Light catches the soft upper edge of the glaze.
      light+=.07*step(.007,.003,T-g)-.09*step(.008,.003,g)-.03*step(.01,.003,Math.min(f,T-f))
      light*=1+.018*(cloud(x*40,y*40,160,104,31)-.5)
      set(out,base,light)
      out[0]+=cast*5;out[2]-=cast*8
      // A hair crack across one tile in ninety.
      if(hash(i,j,77)>.989){
        const line=Math.abs(f-.03-g*(.4+own)-.012*Math.sin(g*70))
        if(line<.0016)set(out,[118,108,95])
      }
    }
    // The dark line that shoes and trolleys leave, and dust near the floor.
    const row=Math.floor(y*125),streak=(x*.75+hash(row,1,41))%3,scuff=y>.41&&y<.62&&hash(row,2,43)>.62&&streak<.2+.5*hash(row,3,44)?step(.2,.55,cloud(x*30,y*20,120,52,45)):0
    const dirt=1-.24*scuff-.1*step(.5,0,y)
    // Drips under the ceiling where water once came through.
    const drop=Math.floor(x/.25),run=Math.abs(x-(drop+.5+.3*Math.sin(y*3+drop))*.25),drip=hash(drop,4,51)>.8?step(.012,.003,run)*step(1.1+hash(drop,5,52),2.6,y)*.26:0
    const all=dirt*(1-drip)*(1-.1*step(2.42,2.6,y))
    out[0]*=all;out[1]*=all*(1-drip*.1);out[2]*=all*(1-drip*.35)
  })
}
/** Small beige pavers with sand, gum and the wear of a quarter of a century. */
function pavers(){
  return picture(1024,1024,...SIZES.pavers,(x,y,out)=>{
    const j=Math.floor(y/.1),shift=j%2?.1:0,u=(x+shift)%4,i=Math.floor(u/.2),f=u-i*.2,g=y-j*.1,edge=Math.min(f,.2-f,g,.1-g)
    const own=hash(i,j,4),grain=hash(Math.floor(x*256),Math.floor(y*256),6)
    if(edge<.0034)set(out,[96,86,74],.75+.35*grain)
    else{
      const base:Tone=own>.93?[143,130,114]:own<.08?[172,160,143]:[159,147,130]
      set(out,base,.9+.13*hash(i,j,14)+.11*(grain-.5)-.12*step(.01,.0034,edge)+.1*(cloud(x*2,y*2,8,8,17)-.5))
    }
    const stain=step(.66,.86,cloud(x*1.5,y*1.5,6,6,23))*.05
    for(let k=0;k<3;k++)out[k]*=1-stain
    // Chewing gum, pressed flat.
    const a=Math.floor(x/.5),b=Math.floor(y/.5)
    if(hash(a,b,61)>.45){
      const d=Math.hypot(x-(a+.1+.8*hash(a,b,62))*.5,y-(b+.1+.8*hash(a,b,63))*.5)
      if(d<.011+.008*hash(a,b,64)){const pale=hash(a,b,65)>.4;set(out,pale?[150,139,127]:[58,48,43])}
    }
  },treads(...SIZES.pavers))
}
/** A white ceiling of narrow metal slats with dark gaps. They run along x. */
function slats(){
  return picture(512,1024,...SIZES.slats,(x,y,out)=>{
    const j=Math.floor(y/.0625),g=y-j*.0625,joint=(x+(j%4))%4
    if(g<.009)set(out,[42,42,41])
    else set(out,[226,226,219],.95+.05*hash(j,Math.floor((x+(j%4))/4),7)-.1*step(.018,.009,g)-.05*step(.055,.0625,g)+.018*(cloud(x*2,y*3,8,12,4)-.5))
    if(g>=.009&&joint<.004)set(out,[120,119,114])
  })
}
/** Large panels of pale stone with fine joints, two years old. */
function stone(){
  return picture(1536,512,...SIZES.stone,(x,y,out)=>{
    const j=y<.12?-1:Math.floor((y-.12)/.96),half=j%2?.75:0,u=(x+half)%9,i=Math.floor(u/1.5),f=u-i*1.5,g=j<0?.5:(y-.12)-j*.96
    if(j<0){set(out,[74,72,69],.95+.1*hash(Math.floor(x*170),Math.floor(y*170),3));return}
    if(Math.min(f,1.5-f,g,.96-g)<.0032){set(out,[142,136,124]);return}
    const own=hash(i,j,5),vein=cloud(x*1.3+own*4,y*4+own*9,12,99,8),fine=cloud(x*22,y*30,198,90,12)
    const shell=step(.87,.95,cloud(x*30,y*46,270,138,31))*.06
    set(out,[216,208,192],.965+.05*own+.05*(vein-.5)+.035*(fine-.5)-shell-.04*step(.5,.12,y))
  })
}
/** The floor of the bicycle tunnel, seen across from the kerb at 6 m: asphalt with a broken line, a drain, granite and paving. */
export const KERB_AT=6
/** Where a place lies on that picture. The setts by the walls go on for as long as the floor does. */
export const laneAt=(u:number,v:number,kerb:number)=>[u/SIZES.lane[0],Math.max(.3,Math.min(SIZES.lane[1]-.3,v-kerb+KERB_AT))/SIZES.lane[1]] as const
function lane(){
  return picture(1024,1024,...SIZES.lane,(x,y,out)=>{
    // Metres from the kerb. People on foot have the positive side.
    const o=y-KERB_AT,grain=hash(Math.floor(x*160),Math.floor(y*160),2),speck=hash(Math.floor(x*90),Math.floor(y*90),5)
    if(o<-3.8||o>3.42){
      // Setts beside the walls.
      const j=Math.floor(y/.1),u=(x+(j%2)*.05)%8,i=Math.floor(u/.1),f=u-i*.1,g=y-j*.1
      const edge=Math.min(f,.1-f,g,.1-g)
      set(out,edge<.007?[70,67,62]:[116,113,108],.8+.35*hash(i,j,8)+.12*(grain-.5)-.16*step(.02,.007,edge))
    }else if(o<-.32){
      const dash=Math.abs(o+2.05)<.05&&x%4<1
      const worn=cloud(x*4,y*12,32,144,9)
      if(dash&&worn<.86)set(out,[214,211,203],.93+.1*grain)
      else set(out,speck>.95?[160,128,112]:[134,86,73],.86+.2*grain+.1*(cloud(x*.75,y*2,6,24,3)-.5))
      const tyre=Math.exp(-(((o+1.1)/.35)**2))+Math.exp(-(((o+3)/.35)**2))
      for(let k=0;k<3;k++)out[k]*=1-.09*tyre
    }else if(o<-.16){
      const slot=Math.abs(o+.24)<.008
      set(out,slot?[18,18,18]:[104,103,99],x%1<.006?.5:.95+.08*grain)
    }else if(o<0)set(out,x%1<.006?[96,93,88]:[188,182,171],.9+.17*speck-.12*step(-.02,0,o))
    else{
      const cobbles=o>1.72&&o<2.12,w=cobbles?.1:.6,h=cobbles?.1:.3,j=Math.floor((cobbles?o-1.72:o)/h),u=(x+(j%2)*w/2)%8
      const i=Math.floor(u/w),f=u-i*w,g=(cobbles?o-1.72:o)-j*h,edge=Math.min(f,w-f,g,h-g),own=hash(i%80,j,cobbles?71:72)
      if(cobbles)set(out,edge<.006?[52,50,47]:[79,77,74],.82+.32*own+.14*(grain-.5)-.12*step(.018,.006,edge))
      else set(out,edge<.0035?[92,87,80]:[153,146,135],edge<.0035?.9:.93+.11*own+.09*(speck-.5)+.05*(cloud(x*1.5,y*1.5,12,18,6)-.5))
    }
  },treads(...SIZES.lane))
}
export type Surface=keyof typeof SIZES
export const paintings:Readonly<Record<Surface,()=>Work<DataTexture>>>={tiles,pavers,slats,stone,lane}

/** Where the lamps hang, for their image in glazed and wet surfaces. */
export interface Glints {map:Texture,area:Vector4,height:number,axis:readonly [number,number]}
const day=vec3(.8,.92,1.08),dark=vec3(.045,.055,.085)
/** What the lamps and the sky give each corner, and how wet people make the floor there. A phone has both in the colour of the corners. */
const given=attribute<'vec3'>('given','vec3')
/** Light under the ground comes from the plan of the lamps and not from the sun above. `gloss` is how clearly the lamps show in it. */
export function tunnelPaint(map:Texture|null,night:SkyUniforms['night']|undefined,glints?:Glints,gloss=0,flat=0,floor=false){
  // The lamps themselves shine. Everything else takes the light of the tunnel, and on Ultra that is traced.
  const traced=tracesRooms&&!!night,material=new (traced?MeshLambertMaterial:MeshBasicMaterial)({vertexColors:true,side:DoubleSide,map})
  if(initialLevel.compact)return material
  const sky=night?mix(day,dark,smoothstep(.02,.58,night)):day
  const light=vec3(.985,1,.985).mul(given.x).add(sky.mul(given.y))
  let shine:Node<'vec3'>=vec3(0),body:Node<'vec3'>=map?painted:ink
  // Shoes and wheels carry rain and slush in from the mouths and the stairs.
  // The fourth channel of the picture says where they tread, and drops fall first.
  const tread=floor&&map?texture(map).a:float(0),far=float(1).sub(given.z)
  const damp=floor?smoothstep(far.sub(.16),far.add(.2),tread).mul(smoothstep(0,.12,given.z)).mul(surfaceWater.add(lying).clamp(0,1)).toVar():float(0)
  if(floor){
    const slush=smoothstep(far.add(.24),far.add(.42),tread).mul(lying.clamp(0,1)).toVar()
    body=mix(body.mul(damp.mul(-.45).add(1)),vec3(.36,.335,.3),slush.mul(.72))
  }
  if(glints&&gloss){
    const way=normalize(positionWorld.sub(cameraPosition)).toVar(),n=normalWorldGeometry.mul(faceDirection)
    const back=reflect(way,n).toVar(),rise=float(glints.height).sub(positionWorld.y).max(0).div(back.y.max(.03))
    const p=positionWorld.xz.add(back.xz.mul(rise)).sub(vec2(yardAt[0],yardAt[1]))
    const [c,s]=glints.axis,{x,y,z,w}=glints.area
    const at=vec2(p.x.mul(c).sub(p.y.mul(s)).sub(x).mul(z),p.x.mul(s).add(p.y.mul(c)).sub(y).mul(w))
    const facing=float(1).sub(way.dot(n).abs().clamp(0,1)),fresnel=facing.pow(4).mul(.75).add(.05)
    const seen=select(back.y.greaterThan(.03),texture(glints.map,at,float(flat).add(rise.mul(.16)).min(4)).r,float(0))
    // Dull joints keep the image broken.
    const polish=map?smoothstep(.12,.5,(texture(map)).g):float(1)
    shine=vec3(1,.94,.84).mul(seen).mul(fresnel).mul(polish).mul(damp.mul(6).add(gloss)).mul(rise.mul(-.09).exp())
  }
  if(traced)return dress(material,{colorNode:vec4(body,1),outputNode:withRoom(output)},({directDiffuse,indirectDiffuse,directSpecular,indirectSpecular})=>{
    // No sun of the street above, and no guess where rays know better.
    for(const part of [directDiffuse,directSpecular,indirectSpecular])part.assign(vec3(0))
    indirectDiffuse.assign(mix(diffuseColor.rgb.mul(light),diffuseColor.rgb.mul(PLAIN),tracedRooms).add(shine))
  })
  return dress(material,{colorNode:vec4(body.mul(light).add(shine),1)})
}
const yardAt=[-200,-100] as const
