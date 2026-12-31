import {GRAIN,LEAF,toneOf,type Timber} from './timber.js'
import {skyOf} from './mass.js'

// The picture of a tree for far away, drawn from the same leaves and twigs, so without Three for the workers. It holds no colours but
// what the light needs to know, and `far.ts` lights it as the leaves nearby are lit.

/** Points of one picture, and from how many sides there is one. */
export const ACROSS=160,HIGH=256,SIDES=8
/** The picture shows a little more than the tree: shares of its width to each side of the trunk, and of its height. */
export const FRAME={side:.53,foot:-.02,top:1.01} as const
/** How much larger a leaf is in the pictures than its share of the crown asks for. The copies that lead to them grow as much. */
export const FAR_FULL=1.12

export interface Portrait {
  /** The light that gets to a point, as `shadeIn` has it, seen by the eye: to its right, up and towards it. On round wood it is the way that the
   * bark faces. Then how far the point stands out towards the eye. */
  light:Uint8Array<ArrayBuffer>
  /** The mean of that light; the tone of a leaf, the snow on needles or the radius of wood; 1 on leaves, needles and snow; and how much of the point is covered. */
  body:Uint8Array<ArrayBuffer>
}
/** How the year has dressed it: the share of its leaves at a height, how large they are, and whether there is snow. */
export interface Dress {full:(height:number)=>number;size:number;snow:boolean}
/** Radius in metres of wood that has its bark in full, for `body`. */
export const THICK=.16
/** The share of a level twig that is white: snow lies on its upper half, and wind has taken some of it. */
const SNOWED=.5
/** What the slope of its needles adds to the sky over a tuft, as a mean. */
export const SNOWY=.25
const TALL=15,FINER=2,W=ACROSS*FINER,H=HIGH*FINER

/** `width` is that of the tree for its height. */
export function portrait({position,normal,grain,shade,rings}:Timber,width:number,{full,size,snow}:Dress):Portrait{
  const {index,wood}=rings[1],near=rings[0],points=position.length/4,grow=FAR_FULL*size
  const light=new Uint8Array(ACROSS*HIGH*4*SIDES),body=new Uint8Array(ACROSS*HIGH*4*SIDES)
  const depth=new Float32Array(W*H),seen=new Int32Array(W*H),place=new Float32Array(points*3),code=(i:number)=>grain[i*4+3],around=(i:number)=>code(i)/32767*GRAIN[3]
  const wide=W/(2*FRAME.side*width),tall=H/(FRAME.top-FRAME.foot),thin=.55
  for(let i=0;i<points;i++){
    const leaf=code(i)>=LEAF.first,long=leaf?grain[i*4]/32767*GRAIN[0]*grow:Math.abs(around(i))<.95?grain[i*4]/32767*GRAIN[0]:0
    for(let k=0;k<3;k++)place[i*3+k]=position[i*4+k]/32767+normal[i*4+k]/127*long
  }
  for(let side=0;side<SIDES;side++){
    const angle=side/SIDES*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle),x=new Float32Array(points),y=new Float32Array(points),z=new Float32Array(points)
    depth.fill(-9);seen.fill(-1)
    for(let i=0;i<points;i++){
      const a=place[i*3],b=place[i*3+2]
      x[i]=W/2+(a*c-b*s)*wide;y[i]=(FRAME.top-place[i*3+1])*tall;z[i]=a*s+b*c
    }
    const fill=(tag:number,x0:number,y0:number,z0:number,x1:number,y1:number,z1:number,x2:number,y2:number,z2:number)=>{
      const area=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
      if(Math.abs(area)<1e-5)return
      const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5)),right=Math.min(W-1,Math.floor(Math.max(x0,x1,x2)-.5)),top=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),low=Math.min(H-1,Math.floor(Math.max(y0,y1,y2)-.5))
      for(let q=top;q<=low;q++)for(let p=left;p<=right;p++){
        const u=((x1-p-.5)*(y2-q-.5)-(x2-p-.5)*(y1-q-.5))/area,v=((x2-p-.5)*(y0-q-.5)-(x0-p-.5)*(y2-q-.5))/area
        if(u<0||v<0||u+v>1)continue
        const at=q*W+p,d=u*z0+v*z1+(1-u-v)*z2
        if(d>depth[at]){depth[at]=d;seen[at]=tag}
      }
    }
    const one=(tag:number,a:number,b:number,d:number)=>fill(tag,x[a],y[a],z[a],x[b],y[b],z[b],x[d],y[d],z[d])
    const line=(tag:number,a:number,b:number,half:number,point=false)=>{
      const dx=x[b]-x[a],dy=y[b]-y[a],l=Math.hypot(dx,dy)||1,u=-dy/l*half,v=dx/l*half
      fill(tag,x[a]-u,y[a]-v,z[a],x[a]+u,y[a]+v,z[a],x[b],y[b],z[b])
      if(!point)fill(tag,x[b]-u,y[b]-v,z[b],x[b]+u,y[b]+v,z[b],x[a]+u,y[a]+v,z[a])
      if(!point)fill(tag,x[a]-u,y[a]-v,z[a],x[b]-u,y[b]-v,z[b],x[b]+u,y[b]+v,z[b])
    }
    for(let i=0;i<wood;i+=3){
      const a=index[i],b=index[i+1],d=index[i+2]
      if(Math.abs(around(a))<.95)one(a,a,b,d)
      else if(i%6===0){
        // A twig is a line, and the thinner it is the fewer of them are there.
        const half=grain[a*4]/32767*GRAIN[0]*tall
        if(half>=thin*grain[a*4+1]/32767*.8)line(a,a,b,Math.max(thin,half))
      }
    }
    // Every leaf is a kite between the corners of its box.
    if(near.index.length>near.wood&&code(near.index[near.wood])>=LEAF.first)for(let i=near.wood;i<near.index.length;i+=6){
      const a=near.index[i]
      if(grain[a*4+1]/32767>full(position[a*4+1]/32767))continue
      const on=(list:Float32Array,b:number,d:number,t=.5)=>list[b]*(1-t)+list[d]*t
      for(const b of [a,a+1])fill(a,on(x,a,a+1),on(y,a,a+1),on(z,a,a+1),on(x,b,b+2,.45),on(y,b,b+2,.45),on(z,b,b+2,.45),on(x,a+2,a+3),on(y,a+2,a+3),on(z,a+2,a+3))
    }
    else for(let i=wood;i<index.length;i+=3){
      const a=index[i],rank=grain[a*4+1]/32767
      if(rank<=.74)line(a,a,index[i+2],Math.max(thin*1.2,grain[a*4]/32767*GRAIN[0]*tall*3),true)
    }
    // Four fine points make one. What is empty takes what is beside it, so that smaller copies stay as dark at their edge.
    const from=side*ACROSS*HIGH*4
    for(let q=0;q<HIGH;q++)for(let p=0;p<ACROSS;p++){
      const sums=[0,0,0,0,0,0,0]
      let n=0
      for(let k=0;k<FINER*FINER;k++){
        const at=(q*FINER+(k>>1))*W+p*FINER+(k&1),i=seen[at]
        if(i<0)continue
        n++
        const a=shade[i*4],b=shade[i*4+2],leaf=code(i)>=LEAF.first,needle=!leaf&&Math.abs(around(i))>1.5,own=[a,shade[i*4+1],b,shade[i*4+3]].map(v=>v/63.5)
        const radius=grain[i*4]/32767*GRAIN[0]*TALL,slope=normal[i*4+1]/127
        const lies=!snow||leaf||needle?0:Math.abs(around(i))>=.95?SNOWED*Math.min(1,1.6*(1-Math.abs(slope)/.9)):radius<.12?Math.min(1,Math.max(0,(slope-.36)/.2)):0
        const white=needle&&snow?Math.min(1,Math.max(0,(SNOWY+skyOf(own)-.74)/.26)):0
        // Round wood has the way it faces in place of the way its light comes from.
        const [e,f,g]=!leaf&&!needle&&Math.abs(around(i))<.95?[normal[i*4]/127,normal[i*4+1]/127,normal[i*4+2]/127]:own
        const all=[(e*c-g*s)/4+.5,f/4+.5,(e*s+g*c)/4+.5,depth[at]/width*.8+.5,own[3],leaf?toneOf(code(i)):needle?white:radius/THICK,leaf||needle?1:lies]
        for(let m=0;m<7;m++)sums[m]+=Math.max(0,Math.min(1,all[m]))
      }
      const to=from+((HIGH-1-q)*ACROSS+p)*4
      if(!n)continue
      for(let m=0;m<4;m++)light[to+m]=Math.round(sums[m]/n*255)
      for(let m=0;m<3;m++)body[to+m]=Math.round(sums[m+4]/n*255)
      body[to+3]=Math.round(n/(FINER*FINER)*255)
    }
    spread(light,body,from)
    soften(light,body,from)
  }
  return {light,body}
}

/** Points without a tree take the numbers of the nearest one, up to some points away. */
function spread(light:Uint8Array,body:Uint8Array,from:number){
  const known=new Uint8Array(ACROSS*HIGH)
  for(let i=0;i<known.length;i++)known[i]=body[from+i*4+3]?1:0
  for(let turn=1;turn<12;turn++)for(let q=0;q<HIGH;q++)for(let p=0;p<ACROSS;p++){
    const at=q*ACROSS+p
    if(known[at])continue
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
      const i=p+u,j=q+v,k=j*ACROSS+i
      if(i<0||j<0||i>=ACROSS||j>=HIGH||!known[k]||known[k]>turn)continue
      for(let m=0;m<4;m++)light[from+at*4+m]=light[from+k*4+m]
      for(let m=0;m<3;m++)body[from+at*4+m]=body[from+k*4+m]
      known[at]=turn+1
      break
    }
  }
}

/** The depths without the single leaves, going over to that of the trunk where there is no tree. With a step in them, a bit of
 * the crown would stand beside it a second time when the picture is seen from a little further round. */
function soften(light:Uint8Array,body:Uint8Array,from:number,reach=6){
  const points=ACROSS*HIGH,there=new Float32Array(points),out=new Float32Array(points),row=new Float32Array(HIGH)
  for(let i=0;i<points;i++){
    there[i]=body[from+i*4+3]/255
    out[i]=(light[from+i*4+3]/255-.5)*there[i]
  }
  const blur=(map:Float32Array,first:number,step:number,count:number)=>{
    let sum=0
    for(let i=0;i<count;i++)row[i]=map[first+i*step]
    for(let i=0;i<reach;i++)sum+=row[i]
    for(let i=0;i<count;i++){
      if(i+reach<count)sum+=row[i+reach]
      if(i>reach)sum-=row[i-reach-1]
      map[first+i*step]=sum/(2*reach+1)
    }
  }
  for(const map of [there,out])for(let pass=0;pass<2;pass++){
    for(let q=0;q<HIGH;q++)blur(map,q*ACROSS,1,ACROSS)
    for(let p=0;p<ACROSS;p++)blur(map,p,ACROSS,HIGH)
  }
  for(let i=0;i<points;i++)light[from+i*4+3]=Math.round((out[i]/(there[i]+.12)+.5)*255)
}
