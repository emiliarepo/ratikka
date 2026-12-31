import {DataTexture,DataUtils,HalfFloatType,LinearFilter,LinearMipmapLinearFilter,RGBAFormat} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,float,max,mix,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import type {Pane} from './panes.js'
import type {Shape} from './street-pool.js'
import {number,pair} from './nodes.js'
import {mainsAt} from '../mains.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Texels to a side of a map. */
const ACROSS=320
/** The single lamps are gone from here to there, and the maps take over. */
export const GONE=[120,180] as const
/** From here to there pools flow together into a line of light, and get this much stronger. A street is only a few
 * pixels wide by then, and most of it hides behind its houses. */
const LINES=[150,450] as const,STRONGER=2.6,FLOW=.55
/** From above every pool still stands apart at so many times that distance. Without this they run into a white fog beside the street. */
const APART=5
/** A street lamp hangs this share of its reach above the road. */
const HEIGHT=.525
/** A lamp is dark this far below itself. The lamps of a high bridge do not shine through its deck on the water. */
export const DEEP=[17,24] as const
/** How far a lamp shines in the coarse map, in texels. */
const SPREAD=2.6
/** Steps in which the light of a lamp is worked out from below it to where it ends. */
const STEPS=256

type Span=(reach:number)=>number
export type Street=readonly [x:number,y:number,z:number,reach:number,power:number,r:number,g:number,b:number,ahead?:number,pane?:Pane,tip?:number]

/** The light of many street lamps, added up on the ground. A texel holds red, green and blue, and red times the height
 * of the lamps, so that every step of the mipmap still knows how high its lamps hang. */
export class LampMap {
  /** The middle of the map in x and z. */
  readonly middle=pair()
  /** The middle of the map being added up, which may take several frames. */
  private x=0
  private z=0
  private readonly sum=new Float32Array(ACROSS*ACROSS*4)
  private readonly data:Uint16Array
  readonly picture:DataTexture
  private readonly node:TextureNode
  private readonly row:number
  /** The light of a lamp of each reach, from below it outwards. */
  private readonly falls=new Map<number,Float32Array>()
  readonly half:number
  /** `span` is how far the light of a lamp goes, for its reach. */
  constructor(private readonly texel:number,private readonly shape:Shape,private readonly span:Span=reach=>reach,upper?:LampMap){
    // Stack the two scales in one texture. Both fade to zero before
    // the seam, even at mip level two (four texels per sample).
    const size=ACROSS*ACROSS*4,start=upper?size:0
    this.picture=upper?.picture??new DataTexture(new Uint16Array(2*size),ACROSS,2*ACROSS,RGBAFormat,HalfFloatType)
    this.data=this.picture.image.data!.subarray(start,start+size) as Uint16Array
    this.node=upper?.node??texture(this.picture) as TextureNode
    this.row=upper ? .75 : .25
    this.half=texel*ACROSS/2
    this.picture.magFilter=LinearFilter
    this.picture.minFilter=LinearMipmapLinearFilter
    this.picture.generateMipmaps=true
    this.node.mergeable=false
  }
  /** How far a place is from the middle of the map. */
  off(x:number,z:number){return Math.max(Math.abs(x-this.middle.value.x),Math.abs(z-this.middle.value.y))}
  begin(x:number,z:number){
    // Whole texels, so that no pool changes when the map moves.
    this.x=Math.round(x/this.texel)*this.texel
    this.z=Math.round(z/this.texel)*this.texel
    this.sum.fill(0)
  }
  private fall(reach:number){
    let fall=this.falls.get(reach)
    if(!fall){
      const step=this.span(reach)/STEPS
      this.falls.set(reach,fall=Float32Array.from({length:STEPS+2},(_,n)=>n<STEPS?Math.max(0,this.shape(reach*HEIGHT,n*step,reach)):0))
    }
    return fall
  }
  /** `tint` is what the single lamps of this device multiply their colour by. */
  add([x,y,z,reach,watt,red,green,blue]:Street,tint:readonly [r:number,g:number,b:number]=[1,1,1]){
    const {sum,texel,half}=this,u=(x-this.x+half)/texel-.5,v=(z-this.z+half)/texel-.5,wide=this.span(reach)/texel
    const j0=Math.max(0,Math.ceil(v-wide)),j1=Math.min(ACROSS-1,Math.floor(v+wide))
    const i0=Math.max(0,Math.ceil(u-wide)),i1=Math.min(ACROSS-1,Math.floor(u+wide))
    if(j0>j1||i0>i1)return
    const r=red*tint[0],g=green*tint[1],b=blue*tint[2],fall=this.fall(reach),pace=STEPS/wide,wide2=(wide+1e-6)*(wide+1e-6)
    for(let j=j0;j<=j1;j++){
      const dj=j-v,dj2=dj*dj
      if(dj2>wide2)continue
      const row=j*ACROSS
      for(let i=i0;i<=i1;i++){
        const di=i-u
        if(di*di+dj2>wide2)continue
        const at=Math.min(STEPS,Math.sqrt(di*di+dj2)*pace),n=Math.floor(at),light=watt*(fall[n]+(fall[n+1]-fall[n])*(at-n))
        if(light<=0)continue
        const o=(row+i)*4,rl=r*light
        sum[o]+=rl;sum[o+1]+=g*light;sum[o+2]+=b*light;sum[o+3]+=rl*y
      }
    }
  }
  end(){
    const {sum,data}=this
    data.fill(0)
    for(let o=0;o<sum.length;o+=4){
      const s0=sum[o],s1=sum[o+1],s2=sum[o+2],s3=sum[o+3]
      if(s0===0&&s1===0&&s2===0&&s3===0)continue
      if(s0)data[o]=DataUtils.toHalfFloat(s0)
      if(s1)data[o+1]=DataUtils.toHalfFloat(s1)
      if(s2)data[o+2]=DataUtils.toHalfFloat(s2)
      if(s3)data[o+3]=DataUtils.toHalfFloat(s3)
    }
    this.middle.value.set(this.x,this.z)
    this.picture.needsUpdate=true
  }
  /** From -1 to 1 across the map. */
  place(at:V2){return at.sub(this.middle).div(this.half)}
  read(place:V2,level:number|F){
    return (this.node.sample(place.mul(vec2(.5,.25)).add(vec2(.5,this.row))) as unknown as {level(i:number|F):V4}).level(level)
  }
}

/** The light of street lamps too far away to be looked up one by one, seen from bridges and from above. */
export class FarLamps {
  /** How far lamps are on. Zero by day and under ground. */
  readonly level=number()
  /** How far the eye has left the street, from 0 to 1. */
  readonly above=number()
  /** The streets around the eye, `texel` metres to a texel, and those out to the horizon, 16 m to a texel. */
  readonly near:LampMap
  readonly wide:LampMap
  /** `wall` is how much of the light on the road beside it a wall gets, for how far pools have flowed together. */
  constructor(shape:Shape,texel=4,span:Span=reach=>reach,private readonly stronger=STRONGER,private readonly wall:(lines:F)=>F|number=()=>.8,
              /** From where to where the light on a wall fades upwards, in metres above the lamp. */private readonly rise:readonly [top:number,full:number]=[4.5,-2.5]){
    this.near=new LampMap(texel,shape,span)
    this.wide=new LampMap(16,broad(shape,span),reach=>Math.max(span(reach),16*SPREAD),this.near)
  }
  /** Light that reaches `p` on a surface that faces `n`, `away` metres from the eye. `share` is how far the single lamps have faded there. */
  shine(p:V3,n:V3,away:F,share:F,use:(light:V3)=>void){
    If(this.level.greaterThan(.004),()=>{
      If(share.greaterThan(0),()=>{
        const lines=smoothstep(...LINES,away.div(this.above.mul(APART-1).add(1))).toVar(),flat=smoothstep(.3,.7,n.y).toVar()
        // A wall is lit by the street in front of it.
        const at=p.xz.add(n.xz.mul(4)).toVar(),q=this.near.place(at).toVar(),pool=vec4(0).toVar(),inner=smoothstep(.98,.84,max(abs(q.x),abs(q.y))).toVar()
        If(inner.greaterThan(0),()=>{
          pool.assign(mix(this.near.read(q,0),this.near.read(q,2),max(lines.mul(FLOW),flat.oneMinus().mul(.6))).mul(inner))
        })
        If(inner.lessThan(1),()=>{
          const w=this.wide.place(at).toVar()
          pool.addAssign(this.wide.read(w,0).mul(inner.oneMinus()).mul(smoothstep(.98,.8,max(abs(w.x),abs(w.y)))))
        })
        // Roofs stay dark above the lamps, and walls a little higher.
        const over=p.y.sub(pool.a.div(max(pool.r,.0001))),below=mix(smoothstep(...this.rise,over),smoothstep(.5,-1.5,over),flat).mul(smoothstep(-DEEP[1],-DEEP[0],over))
        use(pool.rgb.mul(share.mul(below).mul(this.level).mul(mix(1,this.stronger,lines))).mul(mix(this.wall(lines),1,flat)).mul(mainsAt(at)))
      })
    })
  }
}
/** As much light in all, but spread over a few texels of the coarse map. */
function broad(shape:Shape,span:Span):Shape {
  const wide=16*SPREAD,soft=(d:number)=>Math.max(0,1-d*d/(wide*wide))**2
  const all=(light:(d:number)=>number,reach:number)=>{let n=0;for(let d=.5;d<reach;d++)n+=light(d)*d;return n}
  const spread=all(soft,wide),known=new Map<number,number>()
  return (high,far)=>{
    const reach=high/HEIGHT
    let share=known.get(reach)
    if(share===undefined)known.set(reach,share=all(d=>shape(high,d,reach),span(reach))/spread)
    return share*soft(far)
  }
}
