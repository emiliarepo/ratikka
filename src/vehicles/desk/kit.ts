import * as T from 'three'
import {complete,type Work} from '../../core/works.js'
import {initialLevel} from '../../render/levels.js'
import type {Pane} from './film.js'
import type {Loose,Slack} from './loose.js'
import type {DeskAction} from './parts.js'

export type Point=readonly [x:number,y:number,z:number]
/** A point of a sheet, how bright its colour is there, and how far hands have polished it. */
type Sample=readonly [x:number,y:number,z:number,shade?:number,polish?:number]
/** Where a print lies in the drawing of `legends`, as left, bottom, right and top. */
export type Region=readonly [number,number,number,number]
/** What a part of a cab is made of. The shader of `trim` reads the number. */
export const GRAINED=0,SMOOTH=1,RUBBER=2,ENAMEL=3,STEEL=4,LAMP=5,CLOTH=6,SKIN=7,GLASS=8
/** Vertices from one number up to another that move and light up together. */
export interface Control {action:DeskAction;from:number;to:number;pivot?:Point;axis?:Point;swing?:number;travel?:Point;/** Where a hand holds it, and half how thick it is there. A handle without that is not closed around but lies under the palm. */grip?:Point;girth?:number
  /** From its place to the one that it has in a picture taller than wide. */
  tall?:T.Matrix4
  /** How many of its first points stay where they are when it moves. */
  fixed:number}
/** Where the hand lies that does not hold the lever: flat on the desk, around a rail, or around the rim of a wheel, with which it moves. */
export interface Rest {at:Point;turn:readonly [number,number,number,number];on:'desk'|'rail'|'wheel'}
/** Points that stand somewhere else in a picture taller than wide, and the way there. */
export interface Shift {from:number;to:number;way:T.Matrix4}
export type CabKit=ReturnType<typeof cabKit>

/** Collects the parts of a cab in one mesh. Neighbouring faces share their points, so every edge is a little round. */
export function cabKit(){
  const p:number[]=[],c:number[]=[],uv:number[]=[],trim:number[]=[],index:number[]=[],shells:(readonly [from:number,to:number])[]=[],controls:Control[]=[],loosened:Loose[]=[],shifted:Shift[]=[],fitted:Record<string,number>={},panes:Pane[]=[]
  let resting:Rest|undefined
  const ink=new T.Color(),v=new T.Vector3(),frames:T.Matrix4[]=[new T.Matrix4()]
  let mirrored=false
  const sides=initialLevel.compact?14:28
  let kind=GRAINED,polish=0
  const count=()=>p.length/3
  /** Counts what a desk is fitted with, so that a test can tell when something goes missing. */
  const fit=(name:string)=>{fitted[name]=(fitted[name]??0)+1}
  /** The glass of a screen or of a `round` dial lies here, wide along x and high along y. */
  const glazed=(w:number,h:number,round=false)=>{panes.push({w,h,frame:frames[frames.length-1].clone(),round})}
  function use(colour:number,finish=kind,worn=0){
    ink.set(colour)
    kind=finish
    polish=worn
  }
  function vertex([x,y,z,shade=1,worn=polish]:Sample,u=0,w=0){
    v.set(x,y,z).applyMatrix4(frames[frames.length-1])
    p.push(v.x,v.y,v.z)
    c.push(ink.r*shade,ink.g*shade,ink.b*shade)
    uv.push(u,w)
    trim.push(kind,worn)
    return count()-1
  }
  const frame=(at:Point,tilt:number,turn=0)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,turn,0,'YXZ')).setPosition(...at)
  /** Draw in a frame of its own, moved to `at` and tilted around the axis across the car. */
  function on(at:Point,tilt:number,draw:()=>void,turn=0){
    frames.push(frame(at,tilt,turn).premultiply(frames[frames.length-1]))
    draw()
    frames.pop()
  }
  /** Draw the left as the right. Print would read backwards. */
  function mirror(draw:()=>void){
    frames.push(new T.Matrix4().makeScale(-1,1,1).premultiply(frames[frames.length-1]))
    mirrored=!mirrored
    draw()
    mirrored=!mirrored
    frames.pop()
  }
  /** Draw on the right as given, and as in a mirror on the left. */
  function both(draw:()=>void){
    draw()
    mirror(draw)
  }
  function face(a:number,b:number,c:number){
    if(mirrored)index.push(a,c,b)
    else index.push(a,b,c)
  }
  /** A net of points. Its face shows where rows go up and columns go right. */
  function sheet(columns:number,rows:number,at:(i:number,j:number)=>Sample,loop=false,drawing?:(i:number,j:number)=>readonly [number,number]){
    const first=count()
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const n=vertex(at(i,j),...drawing?.(i,j)??[])
      if(!j||!i&&!loop)continue
      const m=i?n-1:n+columns-1
      face(m-columns,n-columns,m)
      face(m,n-columns,n)
    }
    return first
  }
  /** Turned parts: pairs of a radius and a height along z, from the foot to the top. */
  function turned(profile:readonly (readonly [radius:number,height:number,shade?:number])[],n=profile[0][0]<.015?sides*.5:sides){
    sheet(n,profile.length,(i,j)=>{
      const [r,h,shade]=profile[j],a=i*2*Math.PI/n
      return [r*Math.cos(a),r*Math.sin(a),h,shade]
    },true)
  }
  /** A block with rounded corners: pairs of an inset and a height along z. The last one is closed. */
  function slab(w:number,h:number,radius:number,steps:readonly (readonly [inset:number,height:number,shade?:number])[],open=false){
    const arc=initialLevel.compact?3:5,n=arc*4
    const first=sheet(n,steps.length,(i,j)=>{
      const [inset,z,shade]=steps[j],q=Math.floor(i/arc),a=(q+(i%arc)/(arc-1))*Math.PI/2,r=Math.max(.0004,radius-inset)
      const x=(q===0||q===3?1:-1)*(w/2-inset-r)+r*Math.cos(a),y=(q<2?1:-1)*(h/2-inset-r)+r*Math.sin(a)
      return [x,y,z,shade]
    },true)
    if(open)return
    const rim=first+n*(steps.length-1)
    for(let i=1;i<n-1;i++)face(rim,rim+i,rim+i+1)
  }
  /** A flat block with a soft edge of `bevel`. */
  const block=(w:number,h:number,depth:number,bevel=.002,radius=bevel*1.5)=>
    slab(w,h,radius,[[0,0,.55],[0,depth-bevel],[bevel*.3,depth-bevel*.3],[bevel,depth]])
  /** A cable, pipe or stem through the given places. */
  function tube(path:readonly Point[],radius:number|((t:number)=>number),n=Math.round(sides*.4),fine=4){
    const curve=new T.CatmullRomCurve3(path.map(at=>new T.Vector3(...at))),steps=path.length<3?1:path.length*fine
    const {tangents,normals,binormals}=curve.computeFrenetFrames(steps)
    if(!tangents.length)return
    const at=new T.Vector3()
    sheet(n,steps+1,(i,j)=>{
      const a=i*2*Math.PI/n,r=typeof radius==='number'?radius:radius(j/steps)
      curve.getPointAt(j/steps,at)
      at.addScaledVector(normals[j],r*Math.cos(a)).addScaledVector(binormals[j],r*Math.sin(a))
      return [at.x,at.y,at.z]
    },true)
  }
  /** A piece of the shared drawing, laid flat at a height along z. Its ground has the colour in use. */
  function print(x:number,y:number,w:number,h:number,z:number,[left,bottom,right,top]:Region){
    const a=vertex([x-w/2,y-h/2,z],left,bottom)
    vertex([x+w/2,y-h/2,z],right,bottom)
    vertex([x+w/2,y+h/2,z],right,top)
    vertex([x-w/2,y+h/2,z],left,top)
    face(a,a+1,a+2)
    face(a,a+2,a+3)
  }
  /** Everything drawn here moves as one: along `travel` like a key, or around `pivot` like a lever, by `swing` radians for the whole way.
   * What `base` draws stays still. In a picture taller than wide the frame of both is `tall`. */
  function control(action:DeskAction,motion:{pivot:Point;axis?:Point;swing:number;grip?:Point;girth?:number;tall?:T.Matrix4}|{travel:Point},draw:()=>void,base?:()=>void){
    const from=count()
    base?.()
    const fixed=count()-from
    draw()
    const own=frames[frames.length-1],moved=(at:Point):Point=>v.fromArray(at).applyMatrix4(own).toArray()
    const turned=(way:Point):Point=>v.fromArray(way).transformDirection(own).multiplyScalar(Math.hypot(...way)).toArray()
    controls.push({action,from,to:count(),fixed,...'pivot' in motion?{...motion.tall&&{tall:motion.tall.clone().multiply(own.clone().invert())},pivot:moved(motion.pivot),axis:turned(motion.axis??[1,0,0]),swing:motion.swing,...motion.grip&&{grip:moved(motion.grip)},...motion.girth&&{girth:motion.girth}}:{travel:turned(motion.travel)}})
  }
  /** Everything drawn here is loose, and hangs from the middle of the frame or stands there. On a phone only the coffee moves. */
  function loose(slack:Exclude<Slack,'stain'>,draw:()=>void){
    const from=count(),frame=frames[frames.length-1].clone()
    draw()
    if(!initialLevel.compact||slack==='coffee')loosened.push({slack,from,to:count(),frame})
  }
  /** Coffee that lies on the ground of the frame once more than `after` of a cup went over to one `side` of it. Until then its points are all in one place, where nobody sees them. */
  function stain(draw:()=>void,side:number|undefined,after:number){
    const from=count(),frame=frames[frames.length-1].clone(),{elements}=frame
    draw()
    const shape=Float32Array.from(p.slice(from*3))
    for(let i=from*3;i<p.length;i++)p[i]=elements[12+i%3]
    loosened.push({slack:'stain',from,to:count(),frame,drop:{side,after,shape}})
  }
  /** Everything drawn here stands in the frame `tall` instead in a picture taller than wide. */
  function shift(tall:T.Matrix4|undefined,draw:()=>void){
    const from=count()
    draw()
    if(tall)shifted.push({from,to:count(),way:tall.clone().multiply(frames[frames.length-1].clone().invert())})
  }
  /** Rest the free hand here, with its palm down on the ground of the frame and its fingers along y, or by `aside` radians to the left of that. */
  function rest(on:Rest['on'],aside=0){
    const at=new T.Matrix4().makeRotationZ(aside).premultiply(frames[frames.length-1]),turn=new T.Quaternion().setFromRotationMatrix(at)
    resting={at:v.setFromMatrixPosition(at).toArray(),turn:turn.toArray() as [number,number,number,number],on}
  }
  /** What a model may replace: the faces drawn here have nothing that moves. */
  function shell(draw:()=>void){
    const from=index.length
    draw()
    shells.push([from,index.length])
  }
  /** A finished shape in two, without its shell and the shell alone. Both have the points of the whole. */
  function split(whole:T.BufferGeometry){
    const rest:number[]=[],shell:number[]=[]
    for(let i=0,k=0;i<index.length;i++){
      while(k<shells.length&&i>=shells[k][1])k++
      ;(k<shells.length&&i>=shells[k][0]?shell:rest).push(index[i])
    }
    return [rest,shell].map(index=>{
      const part=new T.BufferGeometry().setIndex(index)
      for(const [name,attribute] of Object.entries(whole.attributes))part.setAttribute(name,attribute)
      return part
    })
  }
  function* building():Work<T.BufferGeometry>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('trim',new T.Float32BufferAttribute(trim,2))
    g.setIndex(index)
    yield
    g.computeVertexNormals()
    // Coffee that nobody has spilt has no faces yet, and looks up from the desk all the same.
    for(const {slack,from,to,frame} of loosened)if(slack==='stain'){
      v.setFromMatrixColumn(frame,2)
      for(let i=from;i<to;i++)g.attributes.normal.setXYZ(i,v.x,v.y,v.z)
    }
    return g
  }
  const build=()=>complete(building())
  return {use,frame,on,mirror,both,vertex,face,sheet,turned,slab,block,tube,print,control,controls,loose,stain,loosened,shift,shifted,rest,get resting(){return resting},fit,fitted,glazed,panes,shell,split,build,building}
}
