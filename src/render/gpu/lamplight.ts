import {DataTexture,FloatType,NearestFilter,RGBAFormat,type Light as Lamp3,type PerspectiveCamera} from 'three'
import {IrradianceNode,Lighting,LightsNode,StorageBufferAttribute,type LightingModel,type LightingNode,type Node,type NodeBuilder,type TextureNode,type VarNode} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,atan,bool,cameraPosition,cameraViewMatrix,clamp,cos,diffuseColor,distance,dot,exp,float,floor,fract,int,inverseSqrt,ivec2,fwidth,length,max,min,mix,mod,
  metalness,normalView,normalWorld,normalWorldGeometry,positionWorld,pow,roughness,select,sin,smoothstep,storage,texture,uint,vec2,vec3,vec4} from 'three/tsl'
import {BEAM,BESIDE,FILMED,GLINT,HELD,LAST,LOOSE,beamOf,beamSide,lumps,ofCar,packed,scattered,taken} from './beam.js'
import {FarLamps,GONE} from './far-lamps.js'
import {grain} from './grain.js'
import {initialLevel} from '../levels.js'
import {flag,four,number,pair,triple,unevenness} from './nodes.js'
import {lampSum} from './lamp-sum.js'
import {lightOf} from './lit.js'
import {BLOCKS,LONG,NEAR_SHOP,SHADES,away as gapTo,behind,fades,frontOf,gleam,nearby,past,facesWindow,lampWay,left as spared,seen,thrown,turned,type Pane} from './panes.js'
import {FACE,SURE,framed,shaded,type ShopAir,type ShopList} from './shop-air.js'
import {EVEN,HEAD,POWER,glossOf,lanternLight,over,road,softPool,streetPool} from './street-pool.js'
import type {Surroundings} from './surroundings.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Squares of the ground, in metres, and how many there are along a side around the eye. */
const SIDE=8,ACROSS=48
/** Most lamps in one square, and in reach of the eye altogether. The light of shops crosses the street, so more of them meet in a square of Ultra. */
export const MOST=initialLevel.passes===3?24:16
const ALL=1000
/** Four lamps to a point of the picture, as each number holds two of them. */
export const PACK=8
const WIDE=256,CELLS=ACROSS*ACROSS*(MOST/PACK)/WIDE,NONE=1023
/** Most lamps that wet ground shows in one direction. A crossing has fifteen behind each other. With room for eight the shine of the ninth ended in a straight
 * line down the road, and each car that drove past took the place of another lamp for a moment. */
const LINED=initialLevel.passes===3?16:8,FIRST=CELLS+LINED/PACK
/** Share of the way to the first lamp without a place, from which the others fade. */
const LEAVES=.75
/** Row where the sizes of the windows start, after two numbers for each lamp. */
const SIZES=FIRST+Math.ceil(ALL*2/WIDE),UPRIGHT=SIZES+Math.ceil(ALL/WIDE)
/** Rows of what stands before the windows. */
const STANDING=2
/** Row of the trams and cars that stand before the lamps, two numbers for each, and how many there may be. */
const SOLID=UPRIGHT+STANDING
export const BODIES=24
/** Where the list of the shops starts, behind those, with four to a point of the picture. */
const SHOPS=SOLID*WIDE+2*BODIES+2
/** From how much water on the ground to how much the film has its own mirror, and dry stone no longer shows the fronts. */
const FILM=[.3,.6] as const
/** Lamps that mirror in wet ground lie along the line of sight, however far off. They
 * are sorted by their direction from the eye, 8 to each of 256, nearest first. */
/** How strongly the materials take the light, and the wet ground its mirror. */
const STREAK=.36,OPEN=.5
const LINES=.5
/** How much of a beam a wet road sends on, beside a lamp that shines all around. In photographs headlights draw the brightest lines of all. */
const DIPPED=.036
/** The brightest that a streak gets where the ground also mirrors the lamp itself. */
const CALM=1.2
/** Light that comes back brighter than this keeps its shape on the film: twice as much of it is then only a little brighter. */
const BRIGHT=.3,PAPER=1.2
/** Keep the old response through middle grey. Above it, roll off the
 * reflected lamp light as a whole, keeping its hue and the sky light.
 * The grid already softens the sum of overlapping lamps on dark surfaces. */
export function lampPool(more:V3,grid:boolean){
  const peak=max(more.r,max(more.g,more.b)).toVar()
  // The film of Ultra has room for what is bright, but not for snow beside a lit tram or a pale kerb in a beam.
  if(grid&&initialLevel.passes===3)return more.div(max(peak.sub(BRIGHT),0).mul(PAPER).add(peak.mul(OPEN).add(1)))
  const shoulder=max(peak.sub(.18),0).mul(1.7)
  return more.div(shoulder.add(grid?peak.mul(.9).add(1):1))
}
/** What a surface gives back of the light of one lamp. A sodium lamp sends out hardly more than one yellow, and a red or a green thing can only give back
 * more or less of that. Channel by channel, brown grass took the red out of it and glowed scarlet. The less blue a lamp has, the fewer colours it shows.
 * The light as a whole stays what it was. */
const FEW=[.45,.18] as const
export const underLamp=(more:V3,light:V3)=>initialLevel.compact?more:
  mix(more,light.mul(more.r.add(more.g).add(more.b)).div(max(light.r.add(light.g).add(light.b),.00001)),smoothstep(FEW[0],FEW[1],light.b.div(max(light.r,.00001))))
/** The light of a lamp below which nobody sees it. White paper under it stays darker than the darkest step that a screen shows by night. */
const FAINT=.0008
/** Metres, squared, within which the light of a window on the ground hardly fades. */
const NEARBY=8
/** A window that does not tell its size. */
const PLAIN:Pane=[1,1,1.5,1]
/** The ground takes only a part of all gloss, as if stones were duller than they are. This gives that back to a window, which is wide enough to show in them. */
const GLEAM=2
/** Added to the direction of a lamp that is a window. */
export const WINDOW=8
/** Add this too for the window of a vehicle: two whole turns. */
export const MOVING=4*Math.PI
const TURN=Math.PI*2,SPREAD=.16,SHINE=130

/** How strongly wet and snowy ground answer to these lamps. Zero without them. */
export const underLamps={wet:number(),snow:number()}
/** Makes the plain colour of a street lamp a little warmer. Chosen by eye: the lamps should still look nearly white. */
export const WARM=[1,.87,.68] as const
/** On Ultra streets far away give this share of the light that they have near the eye, or the city would glow from above. */
const FAR_ROADS=.33
/** How much brighter than white the head of a street lamp is, so that the bloom draws it as a star. Only High has the range for it. */
export const headGlare=number(1)

// The roof excludes the street light grid from the interior. Keep the direction and power of nearby overhead lamps for the
// cab panes. The nearest lamp counts most, so that its light sweeps over the desk. Tail lights ahead are red and low.
export const cabGlow=four(),cabRed=number()
function darkCab(){
  cabGlow.value.set(0,0,0,0)
  cabRed.value=0
}
/** The square of the metres from which a street lamp still shines into a car. A pool on the road ends sooner than that. */
const FAR=900
export function overhead(eye:PerspectiveCamera['position'],x:number,y:number,z:number,reach:number,power:number,red=false){
  const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,d=dx*dx+dy*dy+dz*dz
  const far=dy<1?reach*reach:FAR
  if(d>=far||power<=0)return
  const w=power*(1-d/far)**2/(d+30)
  if(dy<1){
    if(red)cabRed.value+=w
    return
  }
  const v=cabGlow.value
  v.x+=dx*w*w
  v.y+=dy*w*w
  v.z+=dz*w*w
  v.w+=w
}
/** The lamp that shines into a saloon. XYZ is the way there from the eye, and W is how much more it gives than the next
 * one, so that its light has faded wherever another takes over. */
export const passing=four()
let second=0
export function passBy(eye:PerspectiveCamera['position'],x:number,y:number,z:number,power:number){
  const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,d=dx*dx+dy*dy+dz*dz
  if(dy<1||d>=FAR||power<=0)return
  const w=power*(1-d/FAR)**2/(d+30),v=passing.value,best=v.w+second
  if(w>best){
    second=best
    v.set(dx,dy,dz,w-best)
  }else if(w>second){
    second=w
    v.w=best-w
  }
}
/** Before the lamps around the eye are counted. Those of a tunnel are counted elsewhere. */
export function darkCar(below=0){
  if(below<=.99)darkCab()
  passing.value.set(0,0,0,0)
  second=0
}

const passed={x:0,z:0,s:0}
/** In a tunnel the lamps hang on the walls every 18 m, on the left and on the right by turns. `hall` is the light of a platform. */
export function tunnelLamps(eye:{x:number;z:number},{x:tx,z:tz}:{x:number;z:number},hall:number){
  const run=Math.hypot(eye.x-passed.x,eye.z-passed.z)
  passed.x=eye.x
  passed.z=eye.z
  if(run<9)passed.s=(passed.s+run)%36
  let x=0,y=0,z=0,sum=0
  for(let n=Math.round(passed.s/18)-1,last=n+2;n<=last;n++){
    const ahead=n*18-passed.s,side=n%2?-2.6:2.6,w=30/(ahead*ahead+15)
    x+=(tx*ahead-tz*side)*w*w
    y+=1.4*w*w
    z+=(tz*ahead+tx*side)*w*w
    sum+=w
  }
  cabRed.value=0
  cabGlow.value.set(x+tx*hall,y+hall,z+tz*hall,sum*(1-hall)+hall*1.6)
}

/** Whether wet ground can show a lamp this far from the eye. One that shines away from it cannot. */
export function mirrors(dx:number,dz:number,ahead?:number){
  const gap=Math.hypot(dx,dz)
  if(ahead!==undefined&&ahead>4)ahead-=WINDOW
  return gap<=SHINE&&(ahead===undefined||dx*Math.sin(ahead)+dz*Math.cos(ahead)<=-.3*gap)
}

/** Every lamp around the eye, sorted into squares of the ground. A shader looks up its
 * square and lights itself with the few lamps in it. That holds for any view of the
 * street, also a mirror, and costs no draw. One picture holds it all: the squares
 * first, then each lamp's place and reach, and its colour. */
export class Lamplight implements ShopList {
  /** The light of shops some way off. */
  air?:ShopAir
  readonly lit=flag()
  readonly wet=number()
  /** The same, but 0 under snow. */
  readonly film=number()
  /** The car around the eye: its middle, and its direction and half length. Its roof keeps the lamps out. */
  readonly car=four()
  readonly way=four()
  /** The street lamps beyond those. */
  readonly far=initialLevel.passes===3?new FarLamps(road,4,reach=>softPool(reach*streetPool.reach,1)[0],FAR_ROADS,lines=>mix(.45,.8,lines),[-.5,-6.5]):new FarLamps(over(POWER,HEAD,EVEN))
  private readonly corner=pair()
  private readonly data=new Float32Array(WIDE*(initialLevel.passes===3?SOLID+1:SIZES)*4)
  readonly picture=new DataTexture(this.data,WIDE,this.data.length/WIDE/4,RGBAFormat,FloatType)
  /** The same numbers as a plain list for the shaders of Ultra. Each point of a wet street by night reads some sixty of them, and from a picture of such
   * exact numbers that took a graphics chip several times as long. */
  private readonly row=initialLevel.passes===3?new StorageBufferAttribute(this.data,4):undefined
  private readonly rows=this.row&&storage(this.row,'vec4').toReadOnly()
  /** The list for who reads it without a shader of Three: the corner of the squares, and where the lamps and the sizes of the windows start. */
  get list(){
    this.widen()
    return {data:this.data,corner:this.corner.value,lamps:FIRST*WIDE,panes:SIZES*WIDE,lit:this.lit.value}
  }
  private readonly cells=new Uint16Array(ACROSS*ACROSS*MOST)
  /** How bright each of them is at most in its square. */
  private readonly worth=new Float32Array(ACROSS*ACROSS*MOST)
  private readonly filled=new Uint8Array(ACROSS*ACROSS)
  private readonly minVal=new Float32Array(ACROSS*ACROSS)
  private readonly minSlot=new Uint8Array(ACROSS*ACROSS)
  private readonly used=new Uint16Array(ACROSS*ACROSS)
  private usedCount=0
  private readonly ways=new Uint16Array(WIDE*LINED)
  private readonly gaps=new Float32Array(WIDE*LINED)
  /** Metres to the nearest lamp in each direction that found no place. */
  private readonly lost=new Float32Array(WIDE)
  private readonly eye=triple()
  private readonly node=texture(this.picture) as TextureNode
  private count=0
  private standing=0
  private shops=0
  private lowest=0
  /** Do the shops leave out the squares whose ground takes their light from `air`? In dry weather the stones there still show their windows. */
  private short=false

  constructor(){
    this.picture.minFilter=this.picture.magFilter=NearestFilter
    this.node.mergeable=false
  }
  /** Begin the list for an eye at this place. */
  begin({x,y,z}:Pick<PerspectiveCamera['position'],'x'|'y'|'z'>){
    this.eye.value.set(x,y,z)
    this.corner.value.set(Math.floor(x/SIDE)-ACROSS/2,Math.floor(z/SIDE)-ACROSS/2)
    this.filled.fill(0)
    this.usedCount=0
    this.gaps.fill(Infinity)
    this.lost.fill(Infinity)
    this.ways.fill(NONE)
    this.count=this.standing=this.shops=0
    this.lowest=Infinity
    this.short=!!this.air&&this.film.value>=FILM[1]
  }
  /** `mirrored` is the share that wet ground may show, and `ahead` is the direction of a beam, as an angle around the vertical, plus `WINDOW` for
   * a window. A lamp without one shines down. `tip` is how far the vehicle of a beam tips up. `street` is below zero for the lantern of a street, and says which way that runs, see `wayOf`. */
  add(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number,mirrored:number,ahead?:number,pane?:Pane,street=0,tip=0){
    if(this.count===ALL)return
    const {data}=this,id=this.count++,o=(FIRST*WIDE+id*2)*4
    data[o]=x;data[o+1]=y;data[o+2]=z;data[o+3]=Math.round(reach*16)+mirrored*.9
    // Street lamps burn warm, against the blue of the sky.
    const green=ahead===undefined?WARM[1]:1,blue=ahead===undefined?WARM[2]:1
    data[o+4]=r*watt;data[o+5]=g*watt*green;data[o+6]=b*watt*blue;data[o+7]=ahead===undefined?street:ahead>4?ahead+4:packed(ahead,tip)
    const power=watt*Math.max(r,g,b)
    if(initialLevel.passes===3&&ahead!==undefined&&ahead>4){
      const p=pane??PLAIN,wide=p[0],tall=p[1],face=p[2],parts=p[3],shades=p[4],from=this.standing,room=STANDING*WIDE
      let blocks=0
      if(shades&&shades.length){
        const cap=Math.min(room,from+SHADES)
        for(let i=0;i<shades.length&&this.standing<cap;i++){
          const sh=shades[i],so=(UPRIGHT*WIDE+this.standing++)*4
          data[so]=sh[0];data[so+1]=sh[1];data[so+2]=sh[2];data[so+3]=Math.round(sh[3]*16)+sh[4]
        }
      }
      const thin=this.standing-from
      for(const block of p[5]??[])if(blocks<BLOCKS&&this.standing+2<=room){
        data.set(block,(UPRIGHT*WIDE+this.standing)*4)
        this.standing+=2
        blocks++
      }
      const so=(SIZES*WIDE+id)*4
      data[so]=wide;data[so+1]=tall;data[so+2]=face;data[so+3]=parts+16*(thin+8*(blocks+4*from))
      // A shop far away is a stronger lamp than the window of a tram, but the tram lights the ground beside it far more.
      data[o+3]=Math.round((reach+wide)*16)+mirrored*.9
      // The mirrored picture shows windows by itself. Here a lit tram or shop took all eight places of a direction, and the headlights and street
      // lamps behind it lost their lines.
      if(this.air&&reach>LONG&&SHOPS+this.shops/4<(SOLID+1)*WIDE){
        data[SHOPS*4+this.shops++]=id
        this.lowest=Math.min(this.lowest,y)
        if(this.short)return this.spread(id,x,z,reach+wide,power*face*NEARBY,Math.sin(ahead-WINDOW),Math.cos(ahead-WINDOW),NEARBY,NEAR_SHOP+wide)
      }
      return this.enter(id,x,z,reach+wide,power*face*NEARBY,ahead,0,NEARBY)
    }
    this.enter(id,x,z,reach,street?power*2:power,ahead,mirrored)
  }
  private enter(id:number,x:number,z:number,reach:number,power:number,ahead:number|undefined,mirrored:number,head=HEAD){
    if(ahead===undefined)this.spread(id,x,z,reach,power)
    else if(ahead>4)this.spread(id,x,z,reach,power,Math.sin(ahead-WINDOW),Math.cos(ahead-WINDOW),head)
    else this.cast(id,x,z,reach,power,Math.sin(ahead),Math.cos(ahead))
    if(this.wet.value>0&&mirrored>0)this.mirror(id,x,z,ahead)
  }
  /** Enter a lamp in the squares that its light can reach. A window that faces `u`, `v` leaves out
   * the squares behind it. A full square keeps the lamps that are brightest there, or the light would end in a line on a wall. */
  private spread(id:number,x:number,z:number,reach:number,power:number,u=0,v=0,head=HEAD,/** Around the eye it then reaches only so far, or, below zero, only further. */near=0){
    const {x:west,y:north}=this.corner.value
    const x0=Math.max(0,Math.floor((x-reach)/SIDE)-west),x1=Math.min(ACROSS-1,Math.floor((x+reach)/SIDE)-west)
    const z0=Math.max(0,Math.floor((z-reach)/SIDE)-north),z1=Math.min(ACROSS-1,Math.floor((z+reach)/SIDE)-north)
    if(x0>x1||z0>z1)return
    const r2=reach*reach,hasDir=u!==0||v!==0,{x:ex,z:ez}=this.eye.value,sure=(a:number,b:number,e:number)=>a>=e-SURE&&b<=e+SURE
    for(let i=z0;i<=z1;i++){
      const za=(i+north)*SIDE,zb=za+SIDE
      const dz=z<za?z-za:z>zb?z-zb:0,dz2=dz*dz
      if(dz2>=r2)continue
      const row=i*ACROSS,around=near!==0&&sure(za,zb,ez),vzMax=hasDir?Math.max((za-z)*v,(zb-z)*v):0
      for(let j=x0;j<=x1;j++){
        // Leave out the corners that a round reach does not touch.
        const xa=(j+west)*SIDE,xb=xa+SIDE
        const dx=x<xa?x-xa:x>xb?x-xb:0
        const gap=dx*dx+dz2,left=1-gap/r2
        if(left<=0)continue
        if(around?sure(xa,xb,ex)?gap<near*near!==near>0:near<0:near<0)continue
        if(hasDir&&Math.max((xa-x)*u,(xb-x)*u)+vzMax<0)continue
        // The road takes the light of a far shop at a slant, and a street lamp there must keep its place.
        this.keep(row+j,id,power*left*left/(gap+head)/(hasDir&&reach>LONG?1+gap/100:1))
      }
    }
  }
  /** Enter a beam in the squares before it, as far to the sides as it is wide. */
  private cast(id:number,x:number,z:number,reach:number,power:number,u:number,v:number){
    const {x:west,y:north}=this.corner.value,half=SIDE*.71
    const x0=Math.max(0,Math.floor((x-reach)/SIDE)-west),x1=Math.min(ACROSS-1,Math.floor((x+reach)/SIDE)-west)
    const z0=Math.max(0,Math.floor((z-reach)/SIDE)-north),z1=Math.min(ACROSS-1,Math.floor((z+reach)/SIDE)-north)
    if(x0>x1||z0>z1)return
    const r2=reach*reach,maxDist2=(reach+half+1e-6)*(reach+half+1e-6),scale=power*BEAM*.15
    for(let i=z0;i<=z1;i++){
      const dz=(i+north+.5)*SIDE-z,dz2=dz*dz
      if(dz2>=maxDist2)continue
      const row=i*ACROSS,dzu=dz*u,dzv=dz*v
      for(let j=x0;j<=x1;j++){
        const dx=(j+west+.5)*SIDE-x,before=dx*u+dzv+half
        if(before<=0)continue
        const aside=Math.max(0,Math.abs(dx*v-dzu)-half)
        if(aside>=before*BESIDE)continue
        if(dx*dx+dz2>=maxDist2)continue
        const g=Math.max(0,Math.hypot(dx,dz)-half),gap=g*g,left=1-gap/r2
        if(left>0)this.keep(row+j,id,scale*beamSide(before/Math.hypot(before,aside))*left*left/(gap+8))
      }
    }
  }
  private keep(cell:number,id:number,own:number){
    const {cells,filled,worth,minVal,minSlot}=this,from=cell*MOST
    const k=filled[cell]
    if(k<MOST){
      cells[from+k]=id
      worth[from+k]=own
      const w=worth[from+k]
      if(k===0){
        this.used[this.usedCount++]=cell
        minVal[cell]=w
        minSlot[cell]=0
      }else if(w<minVal[cell]){
        minVal[cell]=w
        minSlot[cell]=k
      }
      filled[cell]=k+1
      return
    }
    if(minVal[cell]>=own)return
    const slot=minSlot[cell]
    cells[from+slot]=id
    worth[from+slot]=own
    let m=0,mv=worth[from]
    for(let n=1;n<MOST;n++){
      const v=worth[from+n]
      if(v<mv){mv=v;m=n}
    }
    minVal[cell]=mv
    minSlot[cell]=m
  }
  private mirror(id:number,x:number,z:number,ahead?:number){
    const dx=x-this.eye.value.x,dz=z-this.eye.value.z
    if(dx*dx+dz*dz>(SHINE+1e-6)*(SHINE+1e-6))return
    const gap=Math.hypot(dx,dz)
    if(gap>SHINE)return
    if(ahead!==undefined){
      const dir=ahead>4?ahead-WINDOW:ahead
      if(!(dx*Math.sin(dir)+dz*Math.cos(dir)<=-.3*gap))return
    }
    const {ways,gaps,lost}=this,turn=Math.atan2(dx,dz),step=WIDE/TURN,k1=(turn+SPREAD)*step
    for(let k=Math.floor((turn-SPREAD)*step);k<=k1;k++){
      const way=(k+WIDE)%WIDE,from=way*LINED
      let i=LINED-1
      lost[way]=Math.min(lost[way],Math.max(gap,gaps[from+i]))
      if(gaps[from+i]<=gap)continue
      for(;i>0&&gaps[from+i-1]>gap;i--){gaps[from+i]=gaps[from+i-1];ways[from+i]=ways[from+i-1]}
      gaps[from+i]=gap
      ways[from+i]=id
    }
  }
  /** Tell where the `i`th body near the eye stands: its middle, the way it points, and half its length, width and height. A length of 0 ends the list. */
  body(i:number,x:number,y:number,z:number,long:number,u:number,v:number,wide:number,high:number){
    if(initialLevel.passes===3)this.data.set([x,y,z,long,u,v,wide,high],(SOLID*WIDE+i*2)*4)
  }
  end(){
    this.lit.value=this.count>0
    this.air?.place(this.eye.value,this.shops,this.lowest)
    if(!this.count)return false
    this.write()
    const {data,ways}=this
    if(initialLevel.passes===3)this.fade()
    const wBase=CELLS*WIDE*4
    for(let k=0;k<ways.length;k+=2)data[wBase+(k>>1)]=ways[k]+1024*ways[k+1]
    return true
  }
  /** Send the list to the card, once it is complete. */
  send(display:{initTexture(map:DataTexture):void;sendList(list:StorageBufferAttribute):void}){
    const {row,picture}=this
    ;(row??picture).needsUpdate=true
    if(row)display.sendList(row);else display.initTexture(picture)
  }
  /** Enter the shops in the squares that they have left out, for who does not know the points in the air. */
  private widen(){
    if(!this.short)return
    this.short=false
    const {data}=this
    for(let i=0;i<this.shops;i++){
      const id=data[SHOPS*4+i],o=(FIRST*WIDE+id*2)*4,[wide,,face]=data.subarray((SIZES*WIDE+id)*4),turn=data[o+7]-4-WINDOW
      this.spread(id,data[o],data[o+2],Math.floor(data[o+3])/16,Math.max(data[o+4],data[o+5],data[o+6])*face*NEARBY,Math.sin(turn),Math.cos(turn),NEARBY,-NEAR_SHOP-wide)
    }
    this.write()
  }
  private write(){
    const {cells,filled,data,used,usedCount}=this
    // Most squares hold no lamp.
    data.fill(NONE*1025,0,CELLS*WIDE*4)
    for(let u=0;u<usedCount;u++){
      const cell=used[u],n=filled[cell],base=cell*MOST,out=base>>1
      let k=0
      for(;k+1<n;k+=2)data[out+(k>>1)]=cells[base+k]+1024*cells[base+k+1]
      if(k<n)data[out+(k>>1)]=cells[base+k]+1024*NONE
    }
  }

  /** A lamp that is about to lose its place in some direction fades in all of them, so its line never ends at a cut. */
  private fade(){
    const {ways,gaps,lost,data}=this
    for(let way=0;way<WIDE;way++){
      const end=lost[way]
      if(end===Infinity)continue
      for(let k=way*LINED;k<(way+1)*LINED;k++){
        if(gaps[k]<=end*LEAVES)continue
        const o=(FIRST*WIDE+ways[k]*2)*4+3,reach=Math.floor(data[o])
        data[o]=reach+Math.min(data[o]-reach,.9*Math.max(0,(end-gaps[k])/(end*(1-LEAVES))))
      }
    }
  }

  private at(i:Node<'int'>){return (this.rows?this.rows.element(i):this.node.load(ivec2(i.mod(WIDE),i.div(WIDE)))) as unknown as V4}
  shop(i:Node<'int'>){
    const id=int((this.at(i.div(4).add(SHOPS)) as unknown as {element(i:Node<'int'>):F}).element(i.mod(4))).toVar(),o=id.mul(2).add(FIRST*WIDE).toVar()
    return {place:this.at(o).toVar(),light:()=>this.at(o.add(1)).toVar(),front:(light:V4)=>frontOf(light.w.sub(4+WINDOW)),size:()=>this.at(id.add(SIZES*WIDE)).toVar()}
  }
  blocks(size:F){
    const shades=floor(size.div(16)).toVar(),first=int(floor(shades.div(32))).add(UPRIGHT*WIDE).add(int(shades.mod(8))).toVar()
    return {count:int(floor(shades.div(8)).mod(4)),block:(i:Node<'int'>)=>{
      const row=first.add(i.mul(2)).toVar()
      return {box:this.at(row).toVar(),own:this.at(row.add(1)).toVar()}
    }}
  }
  /** Run through the lamps of a list, eight to a point of the picture, that starts at `from`. The place of a lamp also says how far it
   * reaches, so ask for its light only where that arrives. */
  private each(from:Node<'int'>,most:number,use:(place:V4,light:()=>V4,size:()=>V4)=>void){
    if(this.rows){
      // Each wait for the memory is longer than the whole sum for a lamp. So eight numbers come at once and move up one by one, and the light comes with the place.
      const eight=[uint(0).toVar(),uint(0).toVar(),uint(0).toVar(),uint(0).toVar()]
      Loop(most,({i}:{i:Node<'int'>})=>{
        If(i.bitAnd(PACK-1).equal(0),()=>{
          const next=this.at(from.add(i.shiftRight(3))).toVar()
          for(const [k,part] of [next.x,next.y,next.z,next.w].entries()){
            const both=uint(part).toVar()
            eight[k].assign(both.bitAnd(uint(1023)).bitOr(both.shiftRight(uint(10)).shiftLeft(uint(16))))
          }
        })
        const id=int(eight[0].bitAnd(uint(0xffff))).toVar()
        If(id.greaterThanEqual(NONE),()=>{Break()})
        const o=id.mul(2).add(FIRST*WIDE).toVar(),place=this.at(o).toVar(),light=this.at(o.add(1)).toVar()
        for(const [k,part] of eight.entries())part.assign(k<3?part.shiftRight(uint(16)).bitOr(eight[k+1].shiftLeft(uint(16))):part.shiftRight(uint(16)))
        use(place,()=>light,()=>this.at(id.add(SIZES*WIDE)).toVar())
      })
      return
    }
    const give=(id:Node<'int'>)=>{
      const o=id.mul(2).add(FIRST*WIDE).toVar()
      use(this.at(o).toVar(),()=>this.at(o.add(1)).toVar(),()=>this.at(id.add(SIZES*WIDE)).toVar())
    }
    const four=vec4(0).toVar()
    Loop(most,({i}:{i:Node<'int'>})=>{
      If(i.mod(PACK).equal(0),()=>{four.assign(this.at(from.add(i.div(PACK))))})
      const both=(four as unknown as {element(i:Node<'int'>):F}).element(i.div(2).mod(4)).toVar()
      const id=i.mod(2).equal(0).select(mod(both,1024),floor(both.div(1024))).toVar()
      If(id.greaterThanEqual(NONE),()=>{Break()})
      give(int(id))
    })
  }
  /** Find the square of a place in the world. Does nothing where there are no lamps. */
  private where(p:V3,run:(first:Node<'int'>)=>void,also?:Node<'bool'>){
    const square=floor(p.xz.div(SIDE)).sub(this.corner).toVar()
    const lit=this.lit.and(square.x.greaterThanEqual(0)).and(square.y.greaterThanEqual(0)).and(max(square.x,square.y).lessThan(ACROSS))
    If(also?lit.and(also):lit,()=>run(int(square.y.mul(ACROSS).add(square.x)).mul(MOST/PACK).toVar()))
  }
  /** Whether a place is under the roof of the car around the eye. */
  private inside(p:V3){
    const off=p.xz.sub(this.car.xz).toVar(),{way}=this
    return way.z.greaterThan(0).and(abs(off.x.mul(way.y).sub(off.y.mul(way.x))).lessThan(1.5)).and(abs(dot(off,way.xy)).lessThan(way.z))
      .and(p.y.greaterThan(this.car.y.add(.25))).and(p.y.lessThan(this.car.y.add(3.9)))
  }
  /** Look up the lamps that may reach a place in the world. */
  around(p:V3,use:(place:V4,light:V4,size:()=>V4)=>void){this.where(p,first=>this.each(first,MOST,(place,light,size)=>use(place,light(),size)))}
  /** The light of a window on a place `p` that faces `n`, before its colour, as `shine` works it out but without what stands in it. `share` says how far the points in
   * the air stand in for shops some way off. */
  static fromPane(place:V4,turn:F,size:V4,p:V3,n:V3,share?:F):F{
    const front=frontOf(turn).toVar(),delta=turned(place.xyz.sub(p),front).toVar(),facing=turned(n,front).toVar(),parts=size.w.mod(16),way=lampWay(delta,size.y,behind(parts)).toVar()
    const gap=gapTo(delta,size.x).toVar(),room=floor(place.w).div(16).sub(size.x).toVar(),left=fades(gap,room).toVar(),own=share?left.x.mul(select(room.greaterThan(LONG),mix(1,nearby(gap),share),1)):left.x
    return select(delta.z.greaterThan(.04),seen(delta,facing,size.x,size.y).mul(FACE).mul(own).add(thrown(delta,facing,way,size.x,size.y,parts).mul(left.y)).mul(size.z),0)
  }
  /** Add the light of all lamps in reach to what the material has so far. */
  shine(builder:NodeBuilder,lights:LampsNode){
    const {directDiffuse:sum,directSpecular:shine}=lightOf(builder)
    const p=positionWorld,up=normalize3(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
    const {lightingModel}=builder.context as {lightingModel?:LightingModel&{seesThrough?:boolean;lampEdge?:F}},seesThrough=!!lightingModel?.seesThrough
    const loose=!!(builder.material as {loose?:boolean}|null)?.loose,gleams=initialLevel.passes===3&&!!(builder.material as {gleams?:boolean}|null)?.gleams
    Fn(()=>{
      const inside=this.inside(p)
      this.where(p,first=>{
        const before=sum.toVar(),share=this.air?.share(p).toVar(),shows=gleams?share?smoothstep(...FILM,this.film).oneMinus().toVar():float(1):undefined
        // A lamp has a luminous face, not a single point. Widen its reflection
        // on polished metal without changing the sun or the reflected sky.
        const finish=builder.material&&'metalness' in builder.material?
          {metal:smoothstep(.15,.72,metalness).toVar(),rough:roughness.toVar(),shine:shine.toVar()}:null
        if(finish)roughness.assign(max(roughness,finish.metal.mul(.43)))
        // From here to the last lamp the two sums hold bare light, and the surface takes it all at once.
        const whole=initialLevel.compact?undefined:lampSum(lightingModel),second=whole?.own?vec3(0).toVar():undefined,gold=vec3(0).toVar()
        if(whole){
          sum.assign(vec3(0))
          if(finish)shine.assign(vec3(0))
        }
        const scatters=initialLevel.passes>1&&!seesThrough?(loose?float(LOOSE):scattered(diffuseColor.rgb)).toVar():float(0)
        const onSnow=(level:F)=>taken(max(level,0)).mul(max(level,0)).mul(scatters.mul(HELD-1).add(1))
        /** Add one lamp that lies the way `l` to the bare sums. `snow` is what snow makes of the light of a car, and `gloss` the share of a lamp that shines on dry stone. */
        const take=(light:V4,l:V3,met:F,strength:F,car:Node<'bool'>,snow?:()=>F,gloss?:F)=>{
          if(!whole)return
          const {body,own,gloss:gleam}=whole.take(l,met,()=>light.rgb.mul(strength)),given=body.mul(strength).toVar(),through=own?.mul(strength).toVar()
          if(snow)If(car,()=>{given.assign(mix(given,snow(),scatters))})
          // What `underLamp` does to the light of an old yellow lamp.
          const yellow=smoothstep(FEW[0],FEW[1],light.b.div(max(light.r,.00001))).toVar()
          If(yellow.greaterThan(0),()=>{
            const back=dot(whole.colour,light.rgb).mul(given)
            gold.addAssign(light.rgb.mul((whole.own&&through?back.add(dot(whole.own,light.rgb).mul(through)):back).div(light.r.add(light.g).add(light.b)).mul(yellow)))
          })
          const white=light.rgb.mul(yellow.oneMinus()).toVar()
          sum.addAssign(white.mul(given))
          if(second&&through)second.addAssign(white.mul(through))
          if(!gleam||!finish)return
          const glint=gleam.mul(light.rgb).mul(gloss?strength.mul(gloss):strength).toVar()
          If(light.w.greaterThan(0).and(light.w.lessThan(WINDOW)),()=>{
            glint.mulAssign(select(car,GLINT,1))
            glint.divAssign(max(glint.r,max(glint.g,glint.b)).mul(3).add(1))
          })
          shine.addAssign(glint)
        }
        /** A lamp of Ultra that is no window. Beams, lanterns and bulbs each have their own way to shine, and only that one is worked out. */
        const bright=(from:V3,d:F,reach:F,light:V4)=>{
          const l=from.mul(inverseSqrt(max(d,.00001))).toVar(),met=dot(normalWorld,l).toVar(),car=ofCar(reach).toVar()
          // A lamp behind a surface adds nothing to it, unless light passes through. The small slopes of snow that lean away from a car are lit by those beside them.
          If(bool(seesThrough).or(met.greaterThan(lightingModel?.lampEdge??0)).or(car),()=>{
            const left=float(1).sub(d.div(reach.mul(reach))).toVar(),strength=float(0).toVar(),beam=float(0).toVar(),gloss=float(1).toVar(),bulb=()=>smoothstep(-.2,.52,l.y).mul(.9).add(.1).mul(EVEN*POWER).mul(left).mul(left).div(d.add(HEAD))
            If(light.w.greaterThan(0),()=>{
              // What lies beside a beam gets none of it.
              const turn=light.w.sub(4),ahead=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).negate()
              If(ahead.mul(inverseSqrt(max(float(1).sub(l.y.mul(l.y)),.01))).greaterThan(LAST),()=>{
                beam.assign(beamOf(l,light.w,reach,from.y).mul(left).mul(left).mul(POWER).div(d.add(8)))
                // Much of the light that grazes a wet street stays on the water and runs on.
                const runs=pow(float(1).sub(l.y.clamp(0,1)),4).mul(select(car,FILMED[1],FILMED[0])).mul(smoothstep(.8,.95,normalWorld.y)).mul(smoothstep(0,.35,this.film))
                strength.assign(beam.mul(select(car,taken(max(met,0)),1)).mul(runs.oneMinus()))
              })
            }).ElseIf(light.w.lessThan(0),()=>{
              // Leaves pass on what reaches them from all sides, so a crown is lit above its lamp too.
              if(seesThrough)strength.assign(bulb().mul(CROWN))
              else{
                strength.assign(lanternLight(l,d,left,light.w))
                gloss.assign(glossOf(l.y,d,left,reach))
              }
            }).Else(()=>{strength.assign(bulb())})
            // To work out what a stone gives back costs far more than to see that hardly anything arrives: behind a car, above its beam, and at the rim of a lamp's reach.
            If(strength.mul(max(light.r,max(light.g,light.b))).greaterThan(FAINT),()=>take(light,l,met,strength,car,seesThrough?undefined:()=>{
              const level=dot(normalWorldGeometry,l)
              return beam.mul(onSnow((loose?lumps(level):level).toVar()))
            },gloss))
          })
        }
        const lamp=(place:V4,read:()=>V4)=>{
          const delta=place.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),left=float(1).sub(d.div(reach.mul(reach))).toVar()
          If(left.greaterThan(0),()=>{
            const l=delta.mul(inverseSqrt(max(d,.00001))).toVar(),lightDirection=cameraViewMatrix.mul(vec4(l,0)).xyz
            // A lamp behind a surface adds nothing to it, unless light passes through.
            const met=(whole?dot(normalWorld,l):dot(normalView,lightDirection)).toVar(),level=initialLevel.passes>1&&!seesThrough?(loose?lumps(dot(normalWorldGeometry,l)):dot(normalWorldGeometry,l)).toVar():null,car=ofCar(reach)
            // The small slopes of snow that lean away from a car are lit by those beside them.
            If(bool(seesThrough).or(met.greaterThan(lightingModel?.lampEdge??0)).or(level?level.greaterThan(0).and(car):bool(false)),()=>{
              const light=read(),shape=smoothstep(-.2,.52,l.y).mul(.9).add(.1).mul(EVEN).toVar(),near=float(HEAD).toVar(),beam=float(0).toVar()
              If(light.w.greaterThan(0),()=>{
                // Ultra works its windows out further down, and what lies beside a beam gets none of it.
                if(initialLevel.passes===3){
                  const turn=light.w.sub(4),ahead=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).negate()
                  If(ahead.mul(inverseSqrt(max(float(1).sub(l.y.mul(l.y)),.01))).greaterThan(LAST),()=>{
                    // Much of the light that grazes a wet street stays on the water and runs on.
                    const runs=pow(float(1).sub(l.y.clamp(0,1)),4).mul(select(car,FILMED[1],FILMED[0])).mul(smoothstep(.8,.95,dot(normalView,up))).mul(smoothstep(0,.35,this.film))
                    beam.assign(beamOf(l,light.w,reach,delta.y))
                    shape.assign(beam.mul(select(car,taken(max(met,0)),1)).mul(runs.oneMinus()))
                  }).Else(()=>{shape.assign(0)})
                  near.assign(8)
                  return
                }
                const pane=light.w.greaterThan(WINDOW),turn=light.w.sub(4+WINDOW),ahead=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).negate().toVar()
                // A window lights the pavement more than the wall above.
                const down=smoothstep(-.8,.1,l.y).mul(.9).add(.1)
                beam.assign(beamOf(l,light.w,reach,delta.y))
                shape.assign(select(pane,smoothstep(.02,.7,ahead).mul(down),beam.mul(select(car,taken(max(met,0)),1))))
                near.assign(select(pane,3.5,8))
              })
              const gloss=initialLevel.passes===3?float(1).toVar():null
              if(gloss)If(light.w.lessThan(0),()=>{
                // Leaves pass on what reaches them from all sides, so a crown is lit above its lamp too.
                if(seesThrough)shape.mulAssign(CROWN)
                else{
                  // Whatever the lines below multiply by for other lamps goes out here.
                  shape.assign(lanternLight(l,d,left,light.w).mul(d.add(near)).div(left.mul(left).mul(POWER).max(.0001)))
                  gloss.assign(glossOf(l.y,d,left,reach))
                }
              })
              const strength=left.mul(left).mul(shape).div(d.add(near)).mul(POWER).toVar(),add=()=>{
                if(whole)return take(light,l,met,strength,car,level?()=>left.mul(left).mul(beam).div(d.add(near)).mul(POWER).mul(onSnow(level)):undefined,gloss??undefined)
                const oldShine=shine.toVar(),oldSum=initialLevel.compact?null:sum.toVar()
                lights.setupDirectLight(builder,lights,{lightDirection,lightColor:light.rgb.mul(strength).toVar()})
                if(oldSum&&level)If(car,()=>{
                  const over=scatters
                  const snow=diffuseColor.rgb.mul(light.rgb).mul(left.mul(left).mul(beam).mul(taken(max(level,0))).mul(max(level,0)).div(d.add(near)).mul(over.mul(HELD-1).add(1)).mul(POWER/Math.PI))
                  sum.assign(oldSum.add(mix(sum.sub(oldSum),snow,over)))
                })
                if(oldSum)sum.assign(oldSum.add(underLamp(sum.sub(oldSum).toVar(),light.rgb)))
                if(gloss)shine.assign(mix(oldShine,shine,gloss))
                // Dipped beams meet wet stone at grazing incidence. A point
                // source would leave an unbounded white patch on polished slabs.
                If(light.w.greaterThan(0).and(light.w.lessThan(WINDOW)),()=>{
                  const glint=shine.sub(oldShine).mul(select(ofCar(reach),GLINT,1)).toVar()
                  shine.assign(oldShine.add(glint.div(max(glint.r,max(glint.g,glint.b)).mul(3).add(1))))
                })
              }
              // To work out what a stone gives back costs far more than to see that hardly anything arrives: behind a car, above its beam, and at the rim of a lamp's reach.
              if(initialLevel.compact)add();else If(strength.mul(max(light.r,max(light.g,light.b))).greaterThan(FAINT),add)
            })
          })
        }
        const body=()=>whole?vec3(Math.PI):finish?diffuseColor.rgb.mul(finish.metal.oneMinus()):diffuseColor.rgb
        this.each(first,MOST,(place,read,size)=>{
          if(initialLevel.passes<3)return lamp(place,read)
          const from=place.xyz.sub(p).toVar(),reach=floor(place.w).div(16).toVar(),d=dot(from,from).toVar()
          // Most walls and roofs of a square are out of reach, so ask that before anything else.
          If(d.lessThan(reach.mul(reach)),()=>{
            const light=read()
            If(light.w.greaterThan(WINDOW),()=>{
              const turn=light.w.sub(4+WINDOW),front=frontOf(turn).toVar(),delta=turned(from,front).toVar()
              // The wall around a window gets none of its light, nor does what lies behind it.
              If(delta.z.greaterThan(.04),()=>{
                const pane=size(),gap=gapTo(delta,pane.x).toVar(),shop=reach.sub(pane.x).greaterThan(LONG).toVar(),left=fades(gap,reach.sub(pane.x)).toVar()
                const own=share?select(shop,mix(1,nearby(gap),share),1).toVar():float(1),wanted=shows?own.greaterThan(0).or(shows.greaterThan(0)):own.greaterThan(0)
                const parts=pane.w.mod(16),way=lampWay(delta,pane.y,behind(parts)).toVar(),facing=turned(normalWorld,front).toVar()
                // Leaves glow on both sides.
                If(left.x.greaterThan(0).and(wanted).and(bool(seesThrough).or(facesWindow(delta,facing,way,pane.x))),()=>{
                  // The light of the glass as a whole, and that of the lamps behind it, which ends a few metres from a shop.
                  const face=(n:V3)=>seen(delta,n,pane.x,pane.y).mul(FACE).mul(left.x).mul(own),bulbs=(n:V3)=>thrown(delta,n,way,pane.x,pane.y,parts).mul(left.y)
                  const both=(of:(n:V3)=>F)=>seesThrough?max(of(facing),of(facing.negate())):of(facing),glass=both(face).toVar(),cast=float(0).toVar()
                  If(left.y.greaterThan(0),()=>{cast.assign(both(bulbs))})
                  const glossy=shows?pane.x.greaterThan(1).and(shows.greaterThan(0)).toVar():bool(false)
                  // What stands before the window takes longest, so first see whether enough of its light comes this far.
                  If(glossy.or(glass.add(cast).mul(pane.z).mul(max(light.r,max(light.g,light.b))).greaterThan(FAINT)),()=>{
                    const shades=floor(pane.w.div(16)).toVar(),first=int(floor(shades.div(32))).add(UPRIGHT*WIDE).toVar(),free=float(1).toVar()
                    Loop(int(shades.mod(8)),({i}:{i:Node<'int'>})=>{
                      const one=this.at(first.add(i)).toVar()
                      free.mulAssign(spared(way,turned(one.xyz.sub(p),front),floor(one.w).div(16),fract(one.w)))
                    })
                    const open=float(1).toVar(),{count,block}=this.blocks(pane.w)
                    Loop(count,({i}:{i:Node<'int'>})=>{
                      const {box,own}=block(i)
                      open.mulAssign(past(p.sub(box.xyz),from,vec3(front.y,0,front.x.negate()).mul(pane.x),pane.x,box.w,own))
                    })
                    // Somebody before a shop hides only a small part of the long glass.
                    const around=mix(1,free,select(shop,.35,.85)).toVar()
                    // An awning and the edge above the glass keep the light off the houses opposite.
                    // The frame around the glass shades what lies right beside it.
                    sum.addAssign(body().mul(light.rgb).mul(pane.z.mul(open).mul(glass.mul(around).add(cast.mul(free))).mul(shaded(delta,gap)).div(Math.PI)))
                    // A lit front is wide enough to show in dry setts and slabs, stone by stone. In rain the film has its own mirror.
                    if(shows)If(glossy,()=>{
                      const view=turned(normalize3(cameraPosition.sub(p)),front).toVar()
                      shine.addAssign(light.rgb.mul(pane.z.mul(open).mul(around).mul(left.x).mul(shows).mul(framed(delta,gap)).mul(gleam(delta,facing,view,pane.x,pane.y,roughness)).mul(FACE*GLEAM/Math.PI)))
                    })
                  })
                })
              })
            }).Else(()=>{if(whole)bright(from,d,reach,light);else lamp(place,()=>light)})
          })
        })
        const {air}=this
        if(air&&share)If(share.greaterThan(0),()=>{
          const far=air.at(p,normalWorld)
          sum.addAssign(body().mul(seesThrough?max(far,air.at(p,normalWorld.negate())):far).mul(share.div(Math.PI)))
        })
        if(whole){
          sum.assign(before.add(whole.colour.mul(sum)).add(gold))
          if(second&&whole.own)sum.addAssign(whole.own.mul(second))
        }
        if(finish){
          roughness.assign(finish.rough)
          // Limit the combined glint to a quarter of linear white, preserving its hue.
          const glint=(whole?shine:shine.sub(finish.shine)).toVar()
          if(whole)shine.addAssign(finish.shine)
          const peak=max(glint.r,max(glint.g,glint.b))
          shine.assign(mix(shine,finish.shine.add(glint.div(peak.mul(4).add(1))),finish.metal))
        }
        // Snow and white paint keep their shape right under a lamp.
        const more=sum.sub(before).toVar()
        sum.assign(before.add(lampPool(more,true)))
      },inside.not())
      const away=distance(p.xz,this.eye.xz).toVar()
      this.far.shine(p,normalWorld,away,smoothstep(...GONE,away),light=>{
        const more=underLamp(diffuseColor.rgb.mul(light).div(Math.PI).toVar(),light).toVar()
        sum.addAssign(lampPool(more,true))
      })
    },'void' as never)()
  }
  /** The lamps that lie `ahead` of the eye. */
  private readonly ahead=(ahead:Node<'vec2'>,use:(place:V4,light:V4)=>void)=>{
    const way=int(floor(atan(ahead.x,ahead.y).div(TURN).add(1).mul(WIDE))).mod(WIDE)
    this.each(way.mul(LINED/PACK).add(CELLS*WIDE).toVar(),LINED,(place,light)=>use(place,light()))
  }
  /** The lines of the lamps in wet ground by night, as a value that the light of the material asks for. Three leaves out of a shader what nobody has
   * read yet. As a sum on the side, read only later, this was an empty loop for a day, and no lamp drew a line. */
  lines(){
    return Fn(()=>{
      const sum=vec3(0).toVar(),up=normalize3(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
      const flat=smoothstep(.9,.985,dot(normalView,up)).mul(underLamps.wet).toVar(),metre=fwidth(positionWorld.xz).toVar()
      const face=normalWorld,slope=face.xz.div(max(face.y,.3)).toVar(),long=length(slope),lean=slope.mul(min(1,float(.3).div(max(long,.01)))).mul(.35).toVar()
      const turned=initialLevel.passes<3?float(0):unevenness(lean).toVar()
      If(flat.greaterThan(.01).and(this.lit).and(distance(this.eye,cameraPosition).lessThan(.01)).and(this.inside(positionWorld).not()),()=>{
        if(initialLevel.passes<3){sum.assign(streaksOn(positionWorld,flat,metre,this.ahead));return}
        sum.assign(streaksOn(positionWorld,flat,metre,this.ahead,{lean,turned,most:CALM,behind:this.passes()}))
      })
      return sum
    })()
  }
  /** What stands before the lamps that lie ahead, seen from the road here: how steep the way to a lamp must be to pass over it, and the metres to it.
   * The light of a lamp comes straight from it to the stone, so a car shades only the road close before it, however long its own mirror is. */
  private passes(){
    const p=positionWorld,flat=p.xz.sub(cameraPosition.xz).toVar(),view=flat.div(max(length(flat),.01)).toVar(),steep=float(0).toVar(),wall=float(1e4).toVar()
    Loop(BODIES,({i}:{i:Node<'int'>})=>{
      const at=this.at(i.mul(2).add(SOLID*WIDE)).toVar()
      If(at.w.lessThanEqual(0),()=>{Break()})
      const body=this.at(i.mul(2).add(SOLID*WIDE+1)).toVar(),off=p.xz.sub(at.xz).toVar()
      const own=(v:Node<'vec2'>)=>vec2(v.x.mul(body.y).sub(v.y.mul(body.x)),v.x.mul(body.x).add(v.y.mul(body.y))),half=vec2(body.z,at.w).toVar()
      const way=own(view).toVar(),across=vec2(way.y,way.x.negate()).toVar(),here=own(off).toVar(),reach=dot(abs(across),half).toVar(),aside=dot(here,across).toVar()
      If(dot(here,way).lessThan(dot(abs(way),half)),()=>{
        // Beside its outline a body shades a little too, as a slanting stone sees round the corner. So ask at the nearest place that lies before it.
        const past=abs(aside).sub(reach).toVar(),on=here.add(across.mul(aside.clamp(reach.mul(-.95),reach.mul(.95)).sub(aside))).toVar()
        const turn=vec2(1).div(way.add(.00001)).toVar(),middle=on.mul(turn).negate().toVar(),deep=half.mul(abs(turn)).toVar()
        const from=max(max(middle.x.sub(deep.x),middle.y.sub(deep.y)),.25).toVar(),soft=from.mul(.12).add(.35).toVar()
        const high=at.y.add(body.w).sub(p.y).mul(smoothstep(soft.negate(),soft.mul(1.5),past.negate())).div(from).toVar()
        If(high.greaterThan(steep),()=>{steep.assign(high);wall.assign(from)})
      })
    })
    // Where the water is smooth it shows the body itself, and fewer lamps on top.
    const down=cameraPosition.y.sub(p.y).div(max(length(flat),.01)).toVar(),shape=smoothstep(.75,1.25,down.div(steep.max(.001))).oneMinus().mul(exp(wall.mul(down).div(-BODY))).mul(.7)
    return vec3(steep,wall,shape.oneMinus()).toVar()
  }
}
/** From where to where the light of a lamp fades behind the roof of a car, as shares of the way over it. */
const SOFT=[.55,1.35] as const
/** How far from the line of a lamp nothing of it is left, as a power of e. */
const BESIDE_IT=13
/** How much less wet stone spreads a lamp to the sides than towards the eye. */
const NARROW=4
/** How many times as much light of a street lamp a crown gets as of any other. */
const CROWN=1.4
/** Metres up a car after which its own mirror takes a third as much of the lamps. */
const BODY=1.1
/** Lamps in wet ground. Water on rough stone tilts every which way, and at a low angle
 * a little tilt moves the mirrored lamp far along the view and hardly to the side. So
 * each lamp draws a long narrow streak towards the eye. `lamps` hands over those that lie `ahead`, as numbers of `Lamplight.picture`. `metre` is the size of a pixel on the ground. Where the
 * ripples of the ground are known, `lean` says which way they tilt it and `turned` how unevenly inside a pixel, `most` keeps the streaks so faint that the ripples show in them, and `behind`
 * tells how steep the way to a lamp must be to pass over the vehicles in between, how far off those are, and what their own mirror leaves of the light. */
export function streaksOn(p:V3,flat:F,metre:Node<'vec2'>,lamps:(ahead:Node<'vec2'>,use:(place:V4,light:V4)=>void)=>void,calm?:{lean:Node<'vec2'>;turned:F;most:number;behind:V3}):V3{
  const back=cameraPosition.sub(p).toVar(),view=back.div(length(back)).toVar(),flatWay=back.xz.negate().div(max(length(back.xz),.01)).toVar()
  // Puddles are smooth and draw the lamp small and bright. Bare stone spreads it.
  // Along the axes of the map they had straight edges, and a street that runs that way shone in blocks. So they lie aslant, and small ripples bend their rims.
  const fine=grain(p.xz.mul(vec2(3.1,2.7))).toVar()
  const pools=calm?vec2(p.x.mul(.45).add(p.z.mul(.31)),p.z.mul(.45).sub(p.x.mul(.31))).add(vec2(grain(p.zx.mul(1.3)),fine).sub(.5).mul(1.3)):p.xz.mul(.55)
  const patch=grain(pools).mul(.65).add(fine.mul(.35)).toVar()
  // Without true mirrors a line broke off at every smooth patch and left a dark hole there, so High has less of it.
  const rough=(calm?mix(.2,.085,smoothstep(.42,.66,patch)):mix(.2,.145,smoothstep(.34,.74,patch))).toVar(),square=(calm?rough.mul(rough).add(calm.turned.mul(2)):rough.mul(rough)).toVar()
  // The grain is as fine as gravel. Where a pixel holds several, each would take the light of one, and white specks would crawl over the street.
  const grit=mix(grain(p.xz.mul(38)),.5,smoothstep(.012,.045,max(metre.x,metre.y))).mul(.9).add(.45),sum=vec3(0).toVar()
  lamps(flatWay,(place,light)=>{
    const delta=place.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),l=delta.mul(inverseSqrt(d)).toVar(),half=normalize3(l.add(view)).toVar()
    const tilt=half.xz.div(max(half.y,.05)),slope=(calm?tilt.sub(calm.lean):tilt).toVar(),off=place.xz.sub(cameraPosition.xz).toVar(),aside=off.x.mul(flatWay.y).sub(off.y.mul(flatWay.x)).div(max(length(off),.01)).div(SPREAD).toVar()
    // In photographs each lamp stands alone in a wet road, with dark stone on both sides. Even all around, those of a crossing ran into one golden sheet.
    const across=slope.x.mul(flatWay.y).sub(slope.y.mul(flatWay.x)),spread=calm?dot(slope,slope).add(across.mul(across).mul(NARROW)):dot(slope,slope)
    const away=spread.div(square).toVar(),draw=()=>{
      const share=exp(away.negate()).div(square.mul(12.57)).mul(max(0,float(1).sub(aside.mul(aside))))
      const mirrored=pow(float(1).sub(clamp(dot(l,half),0,1)),5).mul(.98).add(.02)
      // The road lies below the edge of a dipped beam, so its light reaches the eye by way of the stone even where the lamp itself does not dazzle. Beside the beam it
      // fades to nothing, before the lamp leaves the list of this direction. The lamp map of phones knows no beam.
      const beam=light.w.greaterThan(0).and(light.w.lessThan(WINDOW)),way=initialLevel.passes<2?float(.07):beamOf(l,light.w,floor(place.w).div(16),delta.y,true).mul(DIPPED)
      sum.addAssign(light.rgb.mul(select(beam,way,1).mul(fract(place.w).div(.9)).mul(calm?mix(1,smoothstep(SOFT[0],SOFT[1],delta.y.div(length(delta.xz)).div(calm.behind.x.max(.001))).mul(calm.behind.z),smoothstep(1,2.5,d.sqrt().sub(calm.behind.y))):1)).mul(share.mul(mirrored).div(d.add(6)).div(max(view.y,.04))))
    }
    // A line is narrow, and most places lie beside all but one or two of them.
    if(initialLevel.compact)draw();else If(away.lessThan(BESIDE_IT).and(abs(aside).lessThan(1)),draw)
  })
  // Bright streaks keep their colour.
  const bright=sum.mul(flat).mul(grit).mul(calm?LINES:STREAK).toVar()
  return bright.div(max(bright.r,max(bright.g,bright.b)).mul(calm?1/calm.most:.7).add(1))
}
const normalize3=(v:Node<'vec3'>)=>v.mul(inverseSqrt(max(dot(v,v),.00001)))

/** Leaves, grass, walls and people hold no water that could show a line of light. The code for the lines is long, and a shader that only carries it is slower
 * by day too, so a material that says it is `dry` goes without. */
export interface Dry {dry?:boolean}
class LampsNode extends LightsNode {
  constructor(private readonly lamps:Lamplight,private readonly around:Surroundings){super()}
  override setupLights(builder:NodeBuilder,nodes:LightingNode[]){
    // Light painted into a map, as the handrails of a bridge throw it on the walkway, comes on top of the light from around.
    const painted=nodes.filter(node=>(node as object) instanceof IrradianceNode)
    super.setupLights(builder,nodes.filter(node=>!painted.includes(node)))
    const {directDiffuse,directSpecular}=lightOf(builder) as unknown as Record<string,{toStack():void}>
    directDiffuse.toStack()
    directSpecular.toStack()
    const {irradiance}=builder.context as unknown as {irradiance:VarNode<'vec3',V3>}
    irradiance.assign(this.around.light(positionWorld,normalWorld,irradiance))
    for(const node of painted)node.build(builder)
    this.lamps.shine(builder,this)
  }
  override setup(builder:NodeBuilder){
    const out=super.setup(builder) as Node<'vec3'>
    // Balanced does without.
    return initialLevel.passes>1&&!(builder.material as Dry|null)?.dry&&(builder.context as {lightingModel?:unknown}).lightingModel?out.add(this.lamps.lines()):out
  }
}
/** Three's lights and all the lamps. */
export class LampLighting extends Lighting {
  constructor(private readonly lamps:Lamplight,private readonly around:Surroundings){super()}
  override createNode(lights:Lamp3[]=[]){return new LampsNode(this.lamps,this.around).setLights(lights)}
}
