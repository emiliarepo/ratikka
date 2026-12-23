import {DataTexture,DataUtils,HalfFloatType,LinearFilter,RGBAFormat} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,distance,max,mix,smoothstep,texture,vec2} from 'three/tsl'
import {number,pair} from './nodes.js'

type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Metres to a texel, and texels to a side. */
const TEXEL=4,ACROSS=320,HALF=TEXEL*ACROSS/2
/** The single lamps are gone from here to there, and the map takes over. */
export const GONE=[120,180] as const
/** A street lamp hangs this share of its reach above the road. */
const HEIGHT=.525
const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

export type Street=readonly [x:number,y:number,z:number,reach:number,power:number,r:number,g:number,b:number,ahead?:number]

/** The light of street lamps too far away to be looked up one by one, seen from bridges and from above. Each pool
 * is added up in one map of the ground, 4 m to a texel, only when the eye or the loaded city has moved on. */
export class FarLamps {
  /** How far lamps are on. Zero by day and under ground. */
  readonly level=number()
  private readonly middle=pair()
  /** The middle of the map being added up, which may take several frames. */
  private x=0
  private z=0
  private readonly sum=new Float32Array(ACROSS*ACROSS*4)
  private readonly data=new Uint16Array(ACROSS*ACROSS*4)
  readonly picture=new DataTexture(this.data,ACROSS,ACROSS,RGBAFormat,HalfFloatType)
  private readonly node=texture(this.picture) as TextureNode

  /** `shape` is the light of one lamp at a height and a distance along the ground, as the materials have it. */
  constructor(private readonly shape:(high:number,far:number,reach:number)=>number){
    this.picture.minFilter=this.picture.magFilter=LinearFilter
    this.node.mergeable=false
  }
  /** How far a place is from the middle of the map. */
  off(x:number,z:number){return Math.max(Math.abs(x-this.middle.value.x),Math.abs(z-this.middle.value.y))}
  begin(x:number,z:number){
    // Whole texels, so that no pool changes when the map moves.
    this.x=Math.round(x/TEXEL)*TEXEL
    this.z=Math.round(z/TEXEL)*TEXEL
    this.sum.fill(0)
  }
  add([x,y,z,reach,watt,r,g,b]:Street,[,green,blue]:readonly [number,number,number]){
    const {sum}=this,u=(x-this.x+HALF)/TEXEL-.5,v=(z-this.z+HALF)/TEXEL-.5,wide=reach/TEXEL
    for(let j=Math.max(0,Math.ceil(v-wide));j<=Math.min(ACROSS-1,v+wide);j++)for(let i=Math.max(0,Math.ceil(u-wide));i<=Math.min(ACROSS-1,u+wide);i++){
      const light=watt*this.shape(reach*HEIGHT,Math.hypot(i-u,j-v)*TEXEL,reach)
      if(light<=0)continue
      const o=(j*ACROSS+i)*4
      sum[o]+=r*light;sum[o+1]+=g*green*light;sum[o+2]+=b*blue*light
      // Where pools overlap the highest lamp counts. Zero is no lamp.
      sum[o+3]=sum[o+3]?Math.max(sum[o+3],y):y||.01
    }
  }
  end(){
    const {sum,data}=this
    data.fill(0)
    for(let o=0;o<sum.length;o+=4)if(sum[o+3])for(let k=0;k<4;k++)data[o+k]=DataUtils.toHalfFloat(sum[o+k])
    this.middle.value.set(this.x,this.z)
    this.picture.needsUpdate=true
  }
  /** Light that reaches `p` on a surface that faces `n`, where the lamps around `eye` have faded. */
  shine(p:V3,n:V3,eye:V3,use:(light:V3)=>void){
    If(this.level.greaterThan(.004),()=>{
      const share=smoothstep(...GONE,distance(p.xz,eye.xz)).toVar()
      If(share.greaterThan(0),()=>{
        // A wall is lit by the pool in front of it.
        const at=p.xz.add(n.xz.mul(3)).sub(this.middle).div(HALF*2).toVar() as unknown as V2
        const pool=(this.node.sample(at.add(vec2(.5))) as unknown as {level(i:number):V4}).level(0).toVar()
        const edge=smoothstep(.49,.42,max(abs(at.x),abs(at.y)))
        // Roofs stay dark above the lamps.
        const below=smoothstep(-.5,1.5,pool.a.sub(p.y))
        use(pool.rgb.mul(share.mul(edge).mul(below).mul(this.level)).mul(mix(.55,1,smoothstep(.3,.9,n.y))))
      })
    })
  }
}
/** The light of a lamp over level ground, for `FarLamps`. The numbers are those of `Lamplight`. */
export const over=(power:number,head:number,even:number)=>(high:number,far:number,reach:number)=>{
  const d=high*high+far*far,left=1-d/(reach*reach)
  if(left<=0)return 0
  const up=high/Math.sqrt(d)
  return left*left*(smooth(-.2,.52,up)*.9+.1)*even/(d+head)*power*up
}
