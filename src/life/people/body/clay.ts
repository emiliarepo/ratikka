/** Plain arrays for one person. Nothing here knows about a renderer. */

/** The bones that carry the body. Joints have a bone of their own at half the bend,
 * so that knees, elbows and hips keep their thickness. */
export const bones={pelvis:0,torso:1,head:2,waist:3,neck:4} as const
const perSide=14
export const limb=(side:number,k:'thigh'|'shin'|'foot'|'hip'|'knee'|'upper'|'fore'|'hand'|'shoulder'|'elbow'|'fingers'|'toe'|'tips'|'thumb')=>
  5+(side>0?perSide:0)+['thigh','shin','foot','hip','knee','upper','fore','hand','shoulder','elbow','fingers','toe','tips','thumb'].indexOf(k)
/** What hangs over both legs follows the leg that is furthest forward in front, and the one furthest back behind. */
export const drape={front:5+2*perSide,back:6+2*perSide,frontLow:7+2*perSide,backLow:8+2*perSide} as const
/** The irises, which look around, and the upper lids, which close over them. */
export const gazing={eyes:9+2*perSide,lids:10+2*perSide} as const
export const streetBones=11+2*perSide
/** The close mesh alone can lift the corners of the mouth. */
export const smile=streetBones,boneCount=streetBones+1

/** Two bones and how much of the second. */
export type Skin=readonly [a:number,b:number,blend:number]
export type XYZ=readonly [x:number,y:number,z:number]
/** From the ankle to the ball of the foot. */
export const BALL=.12
/** What lies ahead of the ball bends with the toes. */
export const inShoe=(side:number,z:number):Skin=>[limb(side,'foot'),limb(side,'toe'),Math.min(1,Math.max(0,(-z-BALL)/.05+.5))]
/** What a point is made of. The shader gives each its own surface. Between `fur` and the short hair of `pelt` a coat gets shorter. */
export const stuffs={skin:0,cloth:1,shell:2,hair:3,hard:4,wet:5,curls:6,denim:7,knit:8,wool:9,fur:10,pelt:11} as const
export type Stuff=keyof typeof stuffs
/** Linear red, green and blue. */
export type Ink=readonly [r:number,g:number,b:number]

const inks=new Map<number,Ink>()
export function ink(hex:number):Ink{
  let c=inks.get(hex)
  if(!c){
    const at=(shift:number)=>{const v=(hex>>shift&255)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}
    inks.set(hex,c=[at(16),at(8),at(0)])
  }
  return c
}
export const shade=([r,g,b]:Ink,k:number):Ink=>[r*k,g*k,b*k]
export const blend=(a:Ink,b:Ink,t:number):Ink=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]

export const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
export const ease=(t:number)=>{const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u)}
export const bump=(x:number,at:number,width:number)=>Math.exp(-(((x-at)/width)**2))

/** Start the close face, hands and exposed limbs with the same pigment.
 * Take some red out of the lit skin while keeping its luminance. */
export function complexion(hex:number):Ink{
  const c=ink(hex),grey=.213*c[0]+.715*c[1]+.072*c[2]
  return blend(c,[grey*1.04,grey,grey*.88],.03+.13*ease((c[0]-.058)/.16)-.05*ease((c[0]-.3)/.38))
}

/** From one bone to the next through the joint between them. `t` counts from the joint. */
export function joint(t:number,reach:number,from:number,half:number,to:number):Skin{
  if(t<=-reach)return [from,half,0]
  if(t<0)return [from,half,1+t/reach]
  return [half,to,Math.min(1,t/reach)]
}

/** A smooth curve through rows that start with their position, in falling order. */
export function curve(rows:readonly (readonly number[])[]){
  const last=rows.length-1
  const out:number[]=[]
  let kept=NaN
  // A whole ring asks for the same height. Read the answer before asking again.
  return (y:number):readonly number[]=>{
    if(y===kept)return out
    kept=y
    let i=0
    while(i<last-1&&y<rows[i+1][0])i++
    const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(last,i+2)]
    const span=b[0]-c[0],t=Math.min(1,Math.max(0,(b[0]-y)/span)),u=t*t,v=u*t
    for(let k=1;k<b.length;k++){
      // Slopes per unit of height, so that uneven rows do not overshoot.
      const m=a===b?(c[k]-b[k])/span:(c[k]-a[k])/(a[0]-c[0]),n=d===c?(c[k]-b[k])/span:(d[k]-b[k])/(b[0]-d[0])
      out[k-1]=(2*v-3*u+1)*b[k]+(v-2*u+t)*span*m+(3*u-2*v)*c[k]+(v-u)*span*n
    }
    return out
  }
}

/** Steps in a metre. */
export const UNIT=8192

/** Features of a close mesh that affect the pose, in metres. */
export interface Fit {
  /** Height of the front of the thigh above its bone when seated. */
  lap:number
  /** Centre of the backpack strap on the chest, relative to the hips. */
  strap?:XYZ
  /** Pivot for the arc that the two irises follow, behind the chin. */
  eyePivot:number
  /** Travel down and out over the cornea at a full blink. */
  blink:number
  blinkOut:number
}

export interface Form {
  fit?:Fit
  /** Shares of `UNIT` metres. On close skin the last component holds the base red and skin transmission, negated under facial hair. */
  position:Int16Array
  normal:Int8Array
  /** Roots of linear red, green and blue in eight bits, and the number of the stuff. */
  color:Uint8Array
  /** First bone, second bone, blend in sixteen bits, and room for the row of the person. */
  skin:Uint16Array
  /** `across` and `thin` of `Clay.vertex`. */
  grain:Float32Array
  index:Uint16Array
  vertices:number
}

// Room to work in. One body is made at a time, and `form` copies it out.
export const portraitRoom={vertices:9350,faces:13800} as const
const MOST=portraitRoom.vertices
const at=new Float32Array(MOST*3),paint=new Float32Array(MOST*3),hold=new Float32Array(MOST*3),sum=new Float32Array(MOST*3)
const grain=new Float32Array(MOST*2)
const kinds=new Uint8Array(MOST),faces=new Uint16Array(MOST*6)

export class Clay {
  private kind:number=stuffs.cloth
  private points=0
  private corners=0
  get freeVertices(){return portraitRoom.vertices-this.points}
  get freeFaces(){return portraitRoom.faces-this.corners/3}
  /** Points that share their place and their shading with an earlier one. */
  private readonly twins:[number,number][]=[]
  /** Points with a direction of their own for the light. */
  private readonly combed:[number,XYZ,number][]=[]

  /** `across` counts metres over the strands of hair, up to .3, and is a tenth of how much cloth is crumpled here.
   * `thin` is the share of hair that is missing, how much light skin lets through, how freely cloth hangs,
   * or metres along the coat of an animal, the way it lies. */
  vertex([x,y,z]:XYZ,[r,g,b]:Ink,[a,c,w]:Skin,across=0,thin=0){
    const o=this.points*3
    at[o]=x;at[o+1]=y;at[o+2]=z
    paint[o]=r;paint[o+1]=g;paint[o+2]=b
    hold[o]=a;hold[o+1]=c;hold[o+2]=w
    grain[this.points*2]=across;grain[this.points*2+1]=thin
    kinds[this.points]=this.kind
    return this.points++
  }
  /** Light a point as if the surface faced this way. */
  comb(i:number,way:XYZ,share=1){
    this.combed.push([i,way,share])
    return i
  }
  /** Make something of a stuff. */
  of<T>(stuff:Stuff,make:()=>T):T{
    const before=this.kind
    this.kind=stuffs[stuff]
    const made=make()
    this.kind=before
    return made
  }
  /** A lock of fur that lies on a surface and is lit like it. `free` ones stand out and show both sides. */
  lock(root:XYZ,normal:XYZ,way:XYZ,long:number,wide:number,lift:number,colour:Ink,tip:Ink,skin:Skin,free=false){
    const [nx,ny,nz]=normal,sx=way[1]*nz-way[2]*ny,sy=way[2]*nx-way[0]*nz,sz=way[0]*ny-way[1]*nx
    const put=(t:number,s:number,up:number,c:Ink,on:Skin)=>{
      const i=this.vertex([root[0]+way[0]*long*t+sx*s*wide+nx*up,root[1]+way[1]*long*t+sy*s*wide+ny*up,root[2]+way[2]*long*t+sz*s*wide+nz*up],c,on)
      this.comb(i,[nx+sx*s*.25,ny+sy*s*.25,nz+sz*s*.25])
      return i
    }
    const a=put(0,-.7,-.003,colour,skin),b=put(0,.7,-.003,colour,skin),c=put(.5,-1,lift*.8,colour,skin),d=put(.5,1,lift*.8,colour,skin),e=put(1,0,lift,tip,skin)
    for(const [i,j,k] of [[a,b,d],[a,d,c],[c,d,e]]){this.face(i,j,k);if(free)this.face(i,k,j)}
  }
  place(i:number):XYZ{return [at[i*3],at[i*3+1],at[i*3+2]]}
  /** The same place again with another colour, for a sharp edge. */
  copy(i:number,colour:Ink){
    const twin=this.vertex(this.place(i),colour,[hold[i*3],hold[i*3+1],hold[i*3+2]],grain[i*2],grain[i*2+1])
    kinds[twin]=kinds[i]
    return twin
  }
  /** The same place with another colour and the same smooth shading. */
  dye(i:number,colour:Ink){
    const twin=this.copy(i,colour)
    this.twins.push([i,twin])
    return twin
  }
  face(a:number,b:number,c:number){
    faces[this.corners]=a;faces[this.corners+1]=b;faces[this.corners+2]=c
    this.corners+=3
  }
  /** Rows run down and columns run from the front towards +x, seen from outside.
   * `hole` names the squares to leave open. */
  sheet(rows:readonly (readonly number[])[],closed:boolean,hole?:(row:number,column:number)=>boolean){
    for(let r=0;r<rows.length-1;r++){
      const a=rows[r],b=rows[r+1],n=a.length
      for(let c=0;c<(closed?n:n-1);c++){
        if(hole?.(r,c))continue
        const d=(c+1)%n
        if(a[c]!==a[d])this.face(a[c],a[d],b[d])
        if(b[c]!==b[d])this.face(a[c],b[d],b[c])
      }
    }
  }
  /** Close a ring with a middle point. `up` for a ring at the top of a tube. */
  lid(ring:readonly number[],middle:XYZ,colour:Ink,skin:Skin,up=false){
    // The coat of an animal goes on over the end.
    const m=this.vertex(middle,colour,skin,0,this.kind<stuffs.fur?0:grain[ring[0]*2+1])
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      if(up)this.face(m,b,a)
      else this.face(m,a,b)
    }
  }
  form(complexion=0,transmission=0):Form{
    // Nine bits of linear pigment and four bits for the amount of
    // warm light returned by thin skin. Leave the sign for facial hair.
    const pigment=Math.round(complexion*512)*16+Math.round(transmission*15)
    const {points:n,corners}=this
    sum.fill(0,0,n*3)
    for(let i=0;i<corners;i+=3){
      const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3
      const ux=at[b]-at[a],uy=at[b+1]-at[a+1],uz=at[b+2]-at[a+2]
      const vx=at[c]-at[a],vy=at[c+1]-at[a+1],vz=at[c+2]-at[a+2]
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
      sum[a]+=x;sum[a+1]+=y;sum[a+2]+=z
      sum[b]+=x;sum[b+1]+=y;sum[b+2]+=z
      sum[c]+=x;sum[c+1]+=y;sum[c+2]+=z
    }
    for(const [a,b] of this.twins)for(let k=0;k<3;k++)sum[b*3+k]=sum[a*3+k]+=sum[b*3+k]
    for(const [i,way,share] of this.combed){
      const o=i*3
      const scale=share===1?0:(1-share)*Math.hypot(...way)/(Math.hypot(sum[o],sum[o+1],sum[o+2])||1)
      for(let k=0;k<3;k++)sum[o+k]=way[k]*share+sum[o+k]*scale
    }
    // A stripe follows the finished curve of the sculpted sleeve too.
    if(complexion)for(const [a,b] of this.twins)for(let k=0;k<3;k++)sum[b*3+k]=sum[a*3+k]
    const position=new Int16Array(n*4),normal=new Int8Array(n*4),color=new Uint8Array(n*4),skin=new Uint16Array(n*4)
    for(let i=0;i<n;i++){
      const x=sum[i*3],y=sum[i*3+1],z=sum[i*3+2],k=127/(Math.hypot(x,y,z)||1)
      normal[i*4]=x*k;normal[i*4+1]=y*k;normal[i*4+2]=z*k
      for(let j=0;j<3;j++){
        position[i*4+j]=Math.round(at[i*3+j]*UNIT)
        color[i*4+j]=Math.round(Math.sqrt(Math.min(1,Math.max(0,paint[i*3+j])))*255)
      }
      if(complexion&&kinds[i]===stuffs.skin)position[i*4+3]=pigment
      color[i*4+3]=kinds[i]
      skin[i*4]=hold[i*3];skin[i*4+1]=hold[i*3+1];skin[i*4+2]=hold[i*3+2]*65535
    }
    return {position,normal,color,skin,grain:grain.slice(0,n*2),index:faces.slice(0,corners),vertices:n}
  }
}
