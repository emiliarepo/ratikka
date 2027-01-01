import {Box3,InstancedMesh,Mesh,SkinnedMesh,Vector3,type BufferGeometry,type Camera,type Material,type Matrix4,type Object3D,type Plane} from 'three'
import {isPacked,lend} from './cold.js'

/** A tile of the city with the height of its roofs, one number for every 4 × 4 m. */
export interface Roofs {tile:{x:number;z:number};house?:{userData:{skyline?:Float32Array}}|null}

/** Nearer than this everything is drawn. */
const NEAR=60
/** Houses farther than this do not hide anything, and a view from this high above the ground looks over them. */
const REACH=1200,HIGH=14
/** A thing is looked at again after so many milliseconds, or once the eye has moved this far or this share of the way to it. Houses
 * that hide it then hide it still: that is about the angle between two samples. */
const AGE=400,MOVED=3,SHARE=.03
/** The last answer stands for this many times as long when many wait for a look. */
const LATE=2
/** Looks in one picture. */
const LOOKS=24
/** From a vehicle in the street nobody sees what lies this many metres below it, not even through a stairwell. */
const DEEP=3
/** A sample for every 1.7 degrees of a thing, and not more than this many. */
const STEP=.03,MOST=60
/** The small and blurred picture of a mirror needs one for every 7 degrees. */
const COARSE=.12

/** From this far on a shape of so many triangles is left out when fewer than this share of them could each fill a pixel, and all of
 * them together no more than so many pixels. */
const FAR=150,MANY=1000,FILLED=.035,PIXELS=260
/** As many pixels in the small picture that a window mirrors. */
const MIRRORED=20

/** Square metres of all sides of a shape: what of them faces the horizon, and what faces up or down. */
export interface Faces {side:number;flat:number;triangles:number}
interface Known {box?:Box3|null;faces?:Faces|null;scale:number;open?:boolean;at:number;x:number;z:number;far:number;hidden:boolean;deep?:boolean;stamp:number;answer:boolean}

/** Its shader puts it somewhere else than its box. */
const shifts=(m:Material)=>!!(m as {positionNode?:unknown}).positionNode||!!(m as {vertexNode?:unknown}).vertexNode
const anyShifts=(material:Material|Material[])=>Array.isArray(material)?material.some(shifts):shifts(material)

/** What glows shows from afar however small it is. */
export const glows=(m:Material)=>{
  const {emissive}=m as {emissive?:{getHex():number}}
  return !emissive||emissive.getHex()!==0
}
const count=({index,attributes:{position}}:BufferGeometry)=>(index??position).count/3

/** Whether a shape could fill so few pixels that it is thinner than one of them nearly everywhere. All its sides count as if none hid
 * another. `rise` is how far it reaches above or below the eye, and `scale` the pixels of a metre seen from a metre away. */
export const tooFine=({side,flat,triangles}:Faces,far:number,rise:number,scale:number,most=PIXELS)=>
  far>=FAR&&(side+flat*Math.min(1,rise/far))*(scale/far)**2<Math.min(most,triangles*FILLED)

/** So many triangles say enough about a larger shape. */
const SAMPLE=8000

/** Measures a shape without waking its packed numbers. */
export function facesOf({index,attributes:{position}}:BufferGeometry,{elements:e}:Matrix4,first=0,last=Infinity,sample=SAMPLE):Faces{
  const held='data' in position?position.data:position,stride='data' in position?position.data.stride:position.itemSize,start='data' in position?position.offset:0
  // Both lists may be lent in the same memory.
  const order=index&&lend(()=>index.array.slice(first,last))(),p=lend(()=>held.array)(),n=order?.length??Math.min(last,position.count)-first
  const unit=position.normalized?1/(2**(8*p.BYTES_PER_ELEMENT-(p instanceof Uint8Array||p instanceof Uint16Array?0:1))-1):1
  // An odd step takes both halves of the quads that most shapes are made of.
  const step=Math.floor(n/3/sample/2)*2+1
  let side=0,flat=0
  for(let i=0;i+2<n;i+=3*step){
    const a=(order?order[i]:first+i)*stride+start,b=(order?order[i+1]:first+i+1)*stride+start,c=(order?order[i+2]:first+i+2)*stride+start
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const bx=e[0]*x+e[4]*y+e[8]*z,by=e[1]*x+e[5]*y+e[9]*z,bz=e[2]*x+e[6]*y+e[10]*z
    const cx=e[0]*u+e[4]*v+e[8]*w,cy=e[1]*u+e[5]*v+e[9]*w,cz=e[2]*u+e[6]*v+e[10]*w
    side+=Math.hypot(by*cz-bz*cy,bx*cy-by*cx)
    flat+=Math.abs(bz*cx-bx*cz)
  }
  const area=unit*unit/2*step
  return {side:side*area,flat:flat*area,triangles:n/3}
}

/** Finds what stands wholly behind the houses, and what is too fine to be seen from so far. A phone must not draw it: the graphics
 * driver stores every triangle in the view, seen or not, and keeps room for the busiest picture. In doubt a thing is in view. */
export function createBehind(tiles:ReadonlyMap<string,Roofs>,ground:(x:number,z:number)=>number,roots:readonly (Object3D|undefined)[],now=()=>performance.now(),height=()=>1000,far?:(key:string)=>ArrayLike<number>|undefined){
  const known=new WeakMap<Object3D,Known>(),within=new WeakMap<Object3D,boolean>(),eye=new Vector3(),allowed=new Set<Object3D|undefined>(roots)
  let looks=0,measures=0,scale=0,open=true,riding=false,above=0,stamp=0,view:Camera|undefined,glass:Plane|undefined,reach=Infinity
  const part=new Box3()
  // A look goes along one tile for many steps.
  let atI=NaN,atK=NaN,heights:ArrayLike<number>|undefined
  function roof(x:number,z:number){
    const i=Math.floor(x/192),k=Math.floor(z/192)
    if(i!==atI||k!==atK){
      const key=i+'_'+k,row=tiles.get(key)
      atI=i;atK=k
      heights=row?row.tile.x===i*192&&row.tile.z===k*192?row.house?.userData.skyline:undefined:far?.(key)
    }
    return heights?.[Math.floor((z-k*192)/4)*48+Math.floor((x-i*192)/4)]??-Infinity
  }
  /** Whether at least nine metres of houses stand between the eye and the box in the direction of this point. Its own roofs do not
   * count. What lies `under` the street has the ground over it as well. */
  function blocked({min,max}:Box3,x:number,y:number,z:number,under:boolean){
    const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,far=Math.hypot(dx,dz)
    const enter=(from:number,by:number,low:number,high:number)=>from<low?(low-from)/by:from>high?(high-from)/by:0
    const end=Math.min(far*Math.max(enter(eye.x,dx,min.x,max.x),enter(eye.z,dz,min.z,max.z))-3,REACH)
    let through=0
    for(let d=3;d<(under?Math.min(far,REACH):end);d+=3){
      const t=d/far,u=eye.x+dx*t,w=eye.z+dz*t,v=eye.y+dy*t
      // Behind a mirror there is nothing. The look begins at the glass.
      if(glass&&glass.normal.x*u+glass.normal.y*v+glass.normal.z*w+glass.constant<0)continue
      if(d<end&&roof(u,w)>v||under&&ground(u,w)>v){if(++through===3)return true}
      else through=0
    }
    return false
  }
  /** Whether the ground above it covers all of it. */
  function buried({min,max}:Box3,by=1){
    for(let i=0;i<=4;i++)for(let k=0;k<=4;k++)if(!(ground(min.x+(max.x-min.x)*i/4,min.z+(max.z-min.z)*k/4)>max.y+by))return false
    return true
  }
  /** Look along the upper edge of its box. Nothing of it rises above that line from where the eye is. */
  function concealed(whole:Box3){
    // What lies beyond the reach of a mirror needs no look.
    const box=glass?part.copy(whole):whole,{min,max}=box
    if(glass){
      min.x=Math.max(min.x,eye.x-reach);max.x=Math.min(max.x,eye.x+reach)
      min.z=Math.max(min.z,eye.z-reach);max.z=Math.min(max.z,eye.z+reach)
      if(min.x>max.x||min.z>max.z)return true
    }
    const nx=Math.max(min.x-eye.x,eye.x-max.x,0),nz=Math.max(min.z-eye.z,eye.z-max.z,0),near=Math.hypot(nx,nz)
    if(near<NEAR)return false
    const wide=max.x-min.x,deep=max.z-min.z,gap=near*(glass?COARSE:STEP)
    const across=Math.max(1,Math.ceil(wide/gap)),along=Math.max(1,Math.ceil(deep/gap))
    if(across+along>MOST)return false
    const under=buried(box)
    for(let i=0;i<=across;i++)for(const z of [min.z,max.z])if(!blocked(box,min.x+wide*i/across,max.y,z,under))return false
    for(let i=1;i<along;i++)for(const x of [min.x,max.x])if(!blocked(box,x,max.y,min.z+deep*i/along,under))return false
    return true
  }
  function belongs(o:Object3D){
    let answer=within.get(o)
    if(answer===undefined){
      let up:Object3D|null=o
      while(up&&!allowed.has(up))up=up.parent
      within.set(o,answer=!!up)
    }
    return answer
  }
  /** The box of a shape in the city. One whose numbers were packed before anybody measured it stays in view. */
  function boxOf(o:Mesh){
    const {geometry,matrixWorld}=o
    if(o instanceof InstancedMesh){
      if(!o.boundingBox)o.computeBoundingBox()
      return new Box3().copy(o.boundingBox!).applyMatrix4(matrixWorld)
    }
    const {position}=geometry.attributes,held='data' in position?position.data:position
    if(!geometry.boundingBox){
      if(isPacked(held))return
      geometry.computeBoundingBox()
    }
    const box=new Box3().copy(geometry.boundingBox!).applyMatrix4(matrixWorld)
    return [...box.min,...box.max].every(Number.isFinite)?box:undefined
  }
  // Copies may move, unless their maker says that they are `still`.
  const fixed=(o:Object3D):o is Mesh=>o instanceof Mesh&&!(o instanceof InstancedMesh&&!o.userData.still)&&!(o instanceof SkinnedMesh)&&o.frustumCulled&&belongs(o)&&!anyShifts(o.material)
  function look(o:Mesh){
    let it=known.get(o)
    if(!it)known.set(o,it={scale:0,at:-Infinity,x:Infinity,z:Infinity,far:0,hidden:false,stamp:-1,answer:false})
    return it
  }
  /** Whether this lies deep below the street that a vehicle rides on. */
  function under(o:Mesh){
    const it=look(o)
    if(it.box===undefined)it.box=boxOf(o)??null
    // Ground that is not there yet may come.
    return !!it.box&&(it.deep||=buried(it.box,DEEP))
  }
  function fine(o:Mesh,it:Known){
    const {geometry,material}=o,{box,far}=it
    if(!box||far<FAR||it.faces===null)return false
    if(!it.faces){
      if(o instanceof InstancedMesh||count(geometry)<MANY||[material].flat().some(glows)){it.faces=null;return false}
      if(measures--<=0){it.at=-Infinity;return false}
      it.faces=facesOf(geometry,o.matrixWorld)
    }
    return tooFine(it.faces,far,Math.max(Math.abs(eye.y-box.min.y),Math.abs(eye.y-box.max.y)),scale,glass?MIRRORED:PIXELS)
  }
  function hides(o:Object3D){
    let it=known.get(o)
    if(it?.stamp===stamp)return it.answer
    if(!fixed(o))return false
    if(!it)known.set(o,it={scale:0,at:-Infinity,x:Infinity,z:Infinity,far:0,hidden:false,stamp:-1,answer:false})
    if(riding&&it.deep){it.stamp=stamp;return it.answer=true}
    const moved=Math.hypot(eye.x-it.x,eye.z-it.z)/Math.max(MOVED,it.far*SHARE)
    // What the houses hid says nothing from a roof.
    if(it.open!==open)it.hidden=false
    else if(moved<1&&Math.abs(it.scale-scale)<scale*.05&&now()-it.at<AGE*Math.max(1,it.far/NEAR)){it.stamp=stamp;return it.answer=it.hidden}
    // Without time for another look it is soon in view.
    if(looks<=0){it.stamp=stamp;return it.answer=moved<LATE&&it.hidden}
    looks--
    if(it.box===undefined)it.box=boxOf(o)??null
    if(riding&&under(o)){it.stamp=stamp;return it.answer=true}
    it.at=now();it.x=eye.x;it.z=eye.z;it.scale=scale;it.open=open
    it.far=it.box?Math.hypot(Math.max(it.box.min.x-eye.x,eye.x-it.box.max.x,0),Math.max(it.box.min.z-eye.z,eye.z-it.box.max.z,0)):0
    it.stamp=stamp
    return it.answer=it.hidden=!!it.box&&(fine(o,it)||open&&concealed(it.box))
  }
  return {
    /** Counts what stands below this, which came later, as part of the city. */
    admit(root:Object3D){allowed.add(root)},
    /** Before each picture of the city. `all` takes the time to look at everything, behind a loading cover. `aboard`
     * when the eye is in a vehicle and not on foot. `mirror` is the glass that this eye looks out of, with the street before it. */
    begin(camera:Camera&{far?:number},all=false,aboard=false,mirror?:Plane){
      glass=mirror
      reach=camera.far??Infinity
      stamp++
      view=camera
      atI=NaN
      eye.setFromMatrixPosition(camera.matrixWorld)
      looks=all?Infinity:LOOKS
      measures=all?Infinity:1
      // Pixels for a metre seen from a metre away.
      scale=camera.projectionMatrix.elements[5]*height()/2
      // From a roof, from under one and from below the ground this says nothing.
      const street=ground(eye.x,eye.z)
      open=eye.y-street<HIGH&&eye.y>street&&(!!mirror||roof(eye.x,eye.z)<eye.y)
      riding=aboard&&eye.y-street<HIGH&&eye.y>street
      above=riding?eye.y-street:0
    },
    /** Whether the eye rides in the street. */
    get riding(){return riding},
    /** Metres of its eye over the street. Zero anywhere else. */
    get above(){return above},
    /** Whether this lies too deep to be seen from the vehicle in the street. */
    under:(o:Object3D)=>riding&&fixed(o)&&under(o),
    hides,
    /** What is left of a list to draw. The recordings must not wait for a shape that nobody sees. */
    clear<I extends {object:Object3D}>(list:readonly I[],camera:Camera){
      if(camera!==view)return list
      let out:I[]|undefined
      for(let i=0;i<list.length;i++){
        const item=list[i]
        if(hides(item.object)){
          if(!out)out=list.slice(0,i)
        }else if(out)out.push(item)
      }
      return out??list
    },
  }
}
export type Behind=ReturnType<typeof createBehind>
