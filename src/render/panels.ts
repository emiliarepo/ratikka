import * as T from 'three'
import {complete,type Work} from '../core/works.js'
import {slimmed} from './slim.js'
import {addNormals,unitNormals} from './measures.js'

interface Channels {
  p:number[]
  c:number[]
  i:number[]
  surface?:number[]
  /** Eight numbers for each corner that say what is thin, from `Slim`. */
  thin?:Int16Array
  project?:(p:[number,number,number])=>[number,number,number]
}
interface StationChannels {
  p:Float64Array
  c:Float64Array
  i:Uint16Array|Uint32Array
  project:NonNullable<Channels['project']>
  surface?:never
  thin?:never
}
// Panels between two pauses.
const STEP=3000
interface Rect { l:number; r:number; b:number; t:number }
interface Face extends Rect {
  offset:number
  axis:number
  reverse:boolean
  cap?:boolean
  slope?:{low:number; high:number}
}

// Only the static tram paint shader has a known extra channel. City batches
// with custom shaders may attach UVs or other attributes after mesh creation.
function panelMaterial(m:T.Material,tram=false){
  // A shared shader reads the colours itself and says so.
  return m.userData.panels===true || (m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial || m instanceof T.MeshBasicMaterial)
    && m.vertexColors && m.side===T.DoubleSide && m.opacity===1 && !m.transparent
    && m.depthWrite && m.depthTest && m.depthFunc===T.LessEqualDepth
    && !m.polygonOffset && !m.alphaTest && !m.alphaHash && !m.wireframe
    && !m.map && !m.alphaMap && (m instanceof T.MeshBasicMaterial || (!m.emissiveMap && !m.normalMap && !m.bumpMap && !m.displacementMap))
    && !m.aoMap && !m.lightMap && !m.specularMap
    && (tram || m.onBeforeCompile===T.Material.prototype.onBeforeCompile && m.customProgramCacheKey===T.Material.prototype.customProgramCacheKey)
}

function subtract(a:Rect,cut:Rect,out:Rect[]){
  const l=Math.max(a.l,cut.l),r=Math.min(a.r,cut.r),b=Math.max(a.b,cut.b),t=Math.min(a.t,cut.t)
  if(l>=r||b>=t){out.push(a);return}
  if(a.l<l)out.push({...a,r:l})
  if(r<a.r)out.push({...a,l:r})
  if(a.b<b)out.push({l,r,b:a.b,t:b})
  if(t<a.t)out.push({l,r,b:t,t:a.t})
}

/** Empty the lists that a shape was made from. What moves or disposes of the shape later can keep its builder alive, and
 * a landmark has millions of numbers there. Use it where several functions share one list. A list with one
 * owner is better replaced by a new one.
 * Once Safari has compiled a plain `length=0`, it keeps the room of the longest list for good. `Reflect.set` does not, but
 * that is a detail of the engine, so tests/spend.test.mts watches it. */
export function spend(...lists:unknown[][]){for(const list of lists)Reflect.set(list,'length',0)}

export function paintedGeometry(source:Channels,offsets:number[],material:T.Material|T.Material[]){
  return complete(paintedSteps(source,offsets,material))
}

export function* paintedSteps(source:Channels,offsets:number[],material:T.Material|T.Material[]):Work<T.BufferGeometry>{
  let geometry=Array.isArray(material)?undefined:yield* panelSteps(source,offsets,material)
  yield
  if(!geometry){
    geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(source.p,3))
    if(source.c.length)geometry.setAttribute('color',new T.Float32BufferAttribute(source.c,3))
    geometry.setIndex(source.i)
  }
  yield
  yield* normalSteps(geometry)
  return geometry
}

/** Fresh painted geometry has tightly packed XYZ positions. Match Three's face
 * order and Float32 rounding, with pauses while building a large landmark. */
export function* normalSteps(geometry:T.BufferGeometry):Work{
  const position=geometry.attributes.position
  if(position.count<STEP*3||!(position instanceof T.BufferAttribute)||position.itemSize!==3||
     !(position.array instanceof Float32Array)||position.normalized||geometry.attributes.normal){
    geometry.computeVertexNormals()
    return
  }
  const p=position.array,index=geometry.index?.array,n=new Float32Array(p.length)
  const count=index?.length??position.count
  for(let i=0;i<count;i+=STEP*3){
    if(i)yield
    addNormals(p,n,index,i,Math.min(count,i+STEP*3))
  }
  for(let i=0;i<n.length;i+=STEP*9){
    yield
    unitNormals(n,i,Math.min(n.length,i+STEP*9))
  }
  const normal=new T.BufferAttribute(n,3)
  normal.needsUpdate=true
  geometry.setAttribute('normal',normal)
}

// Offsets point only to six-index faces emitted by Batch.quad or BoxGeometry.
// Both own their four vertices. Never infer quads from adjacent mesh triangles.
// Works through a few thousand panels at a time.
export function* panelSteps(source:Channels|StationChannels,offsets:number[]|number,material:T.Material):Work<T.BufferGeometry|undefined>{
  const panelCount=typeof offsets==='number'?offsets:offsets.length
  if(!panelCount||!panelMaterial(material,!!source.surface))return
  const {p,c,i,surface,thin,project}=source
  // Planes of the three axes, then slopes, then rotated caps.
  const seen=Array.from({length:9},()=>new Map<number,number>())
  const across=surface?4:2,lastCorner=surface?2:5
  function sameVertex(a:number,b:number){
    const u=i[a]*3,v=i[b]*3
    return Math.fround(p[u])===Math.fround(p[v]) && Math.fround(p[u+1])===Math.fround(p[v+1])
      && Math.fround(p[u+2])===Math.fround(p[v+2])
  }
  function samePair(a:number,b:number,u:number,v:number){
    return sameVertex(a+u,b+u)&&sameVertex(a+v,b+v) || sameVertex(a+u,b+v)&&sameVertex(a+v,b+u)
  }
  // Most panels share their plane with no other. Learn that first, and
  // describe only the panels that can overlap.
  const kinds=new Uint8Array(panelCount),keys=new Float64Array(panelCount)
  let kind=0,key=0
  function classify(offset:number,describe:boolean):Face|undefined{
    kind=0
    // A, B, C, D in perimeter order. BoxGeometry uses the B-D diagonal.
    const a=3*i[offset],b=3*i[offset+1],opposite=3*i[offset+across],d=3*i[offset+lastCorner]
    for(let axis=0;axis<3;axis++){
      const av=Math.fround(p[a+axis]),cv=Math.fround(p[opposite+axis])
      const bv=Math.fround(p[b+axis]),dv=Math.fround(p[d+axis])
      const flat=av===cv
      if(flat){
        if(bv!==av||dv!==av)continue
      }else if(project||!(av===bv&&cv===dv || av===dv&&cv===bv))continue
      const x=(axis+1)%3,y=(axis+2)%3
      const ax=Math.fround(p[a+x]),ay=Math.fround(p[a+y]),cx=Math.fround(p[opposite+x]),cy=Math.fround(p[opposite+y])
      if(!flat&&(ax===cx||ay===cy))continue
      const bx=Math.fround(p[b+x]),by=Math.fround(p[b+y]),dx=Math.fround(p[d+x]),dy=Math.fround(p[d+y])
      const cap=!(bx===cx&&by===ay&&dx===ax&&dy===cy || bx===ax&&by===cy&&dx===cx&&dy===ay)
      if(cap){
        if(!flat||project)continue
        // Rotated caps have no aligned edges. Only remove matching triangles.
        const l=Math.min(ax,bx,cx,dx),bMin=Math.min(ay,by,cy,dy),sum=av+l+bMin
        kind=7+axis;key=sum
        return describe?{offset,axis,cap:true,reverse:false,l,r:Math.max(ax,bx,cx,dx),b:bMin,t:Math.max(ay,by,cy,dy)}:undefined
      }
      if(ax===cx||ay===cy)continue
      // An oblique wall has a cardinal X edge. Its depth varies only with Y.
      // Choose this cyclic projection once, independent of winding.
      if(!flat && (by===ay ? bv!==av : bv!==cv))continue
      kind=(flat?1:4)+axis
      key=flat?av:(av*cy-cv*ay)/(cy-ay)
      if(!describe)return
      const face:Face={offset,axis,l:Math.min(ax,cx),r:Math.max(ax,cx),b:Math.min(ay,cy),t:Math.max(ay,cy),
        reverse:(bx-ax)*(dy-ay)<(by-ay)*(dx-ax)}
      if(!flat)face.slope=ay<cy?{low:av,high:cv}:{low:cv,high:av}
      return face
    }
  }
  const offsetOf=(j:number)=>typeof offsets==='number'?j*6:offsets[j]
  let shared=false
  for(let j=0;j<panelCount;j++){
    if(j%STEP===STEP-1)yield
    classify(offsetOf(j),false)
    if(!kind)continue
    kinds[j]=kind;keys[j]=key
    const map=seen[kind-1],n=map.get(key)??0
    map.set(key,n+1)
    shared||=n>0
  }
  if(!shared)return
  const groups=Array.from({length:9},()=>new Map<number,Face[]>())
  yield
  for(let j=0;j<panelCount;j++){
    if(j%STEP===STEP-1)yield
    const k=kinds[j]-1
    if(k<0||seen[k].get(keys[j])===1)continue
    const face=classify(offsetOf(j),true)
    if(!face)continue
    let list=groups[k].get(keys[j])
    if(!list)groups[k].set(keys[j],list=[])
    list.push(face)
  }

  // Sweep each plane. A later opaque layer always owns the intersection,
  // even when a third layer in turn covers some of that later layer.
  const cuts=new Map<Face,Face[]>()
  yield
  let swept=0
  for(const map of groups)for(const list of map.values()){
    swept+=list.length
    if(swept>STEP/2){swept=0;yield}
    // Long walls can share a horizontal interval across thousands of separate panels.
    let width=0,height=0,left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(const f of list){
      width+=f.r-f.l;height+=f.t-f.b
      left=Math.min(left,f.l);right=Math.max(right,f.r)
      bottom=Math.min(bottom,f.b);top=Math.max(top,f.t)
    }
    const vertical=height*(right-left)<width*(top-bottom)
    list.sort(vertical?(a,b)=>a.b-b.b:(a,b)=>a.l-b.l)
    for(let j=0;j<list.length;j++){
      const a=list[j]
      for(let k=j+1;k<list.length&&(vertical?list[k].b<a.t:list[k].l<a.r);k++){
        const b=list[k]
        if(vertical?a.r<=b.l||b.r<=a.l:a.t<=b.b||b.t<=a.b)continue
        if(a.cap&&(!samePair(a.offset,b.offset,0,across)||!samePair(a.offset,b.offset,1,lastCorner)))continue
        // The intercept bucket is only a broad phase. Both endpoints must lie
        // on the same line in packed coordinates, with no distance tolerance.
        if(a.slope&&b.slope){
          const rise=a.slope.high-a.slope.low,run=a.t-a.b
          if((b.slope.low-a.slope.low)*run!==(b.b-a.b)*rise ||
             (b.slope.high-a.slope.high)*run!==(b.t-a.t)*rise)continue
        }
        const first=a.offset<b.offset?a:b,last=first===a?b:a
        let later=cuts.get(first)
        if(!later)cuts.set(first,later=[])
        later.push(last)
      }
    }
  }
  if(!cuts.size)return
  yield
  let extra=0,delta=0
  const changes=[...cuts].sort(([a],[b])=>a.offset-b.offset).map(([face,later])=>{
    let parts:Rect[]=[face]
    // Preserve the original left-to-right subtraction order on either sweep.
    if(later.length>1)later.sort((a,b)=>a.l-b.l||a.offset-b.offset)
    for(const cut of later){
      const next:Rect[]=[]
      for(const part of parts)subtract(part,cut,next)
      parts=next
      if(!parts.length)break
    }
    // Coalesce spans split by successive cuts before allocating new vertices.
    for(let i=0;i<parts.length;i++){
      let a=parts[i]
      for(let j=i+1;j<parts.length;j++){
        const b=parts[j]
        if(a.l===b.l&&a.r===b.r&&(a.t===b.b||b.t===a.b)){
          a={l:a.l,r:a.r,b:Math.min(a.b,b.b),t:Math.max(a.t,b.t)}
        }else if(a.b===b.b&&a.t===b.t&&(a.r===b.l||b.r===a.l)){
          a={b:a.b,t:a.t,l:Math.min(a.l,b.l),r:Math.max(a.r,b.r)}
        }else continue
        parts[i]=a
        parts.splice(j,1)
        j=i
      }
    }
    extra+=Math.max(0,parts.length-1)
    delta+=parts.length-1
    return {face,parts}
  })

  // Pack once, reusing the losing face's four private slots for its first
  // surviving patch. Never rewrite the source batch (it can be drawn twice).
  const count=p.length/3+extra*4
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3)
  const ids=surface?new Uint8Array(count):undefined,slim=thin&&new Int16Array(count*8)
  const indices=count>65535?new Uint32Array(i.length+6*delta):new Uint16Array(i.length+6*delta)
  const from:[number,number,number]=[0,0,0]
  function put(n:number,a:number,b:number,c:number){
    if(project){
      from[0]=a;from[1]=b;from[2]=c
      const at=project(from)
      positions[3*n]=at[0];positions[3*n+1]=at[1];positions[3*n+2]=at[2]
    }else {positions[n*3]=a;positions[n*3+1]=b;positions[n*3+2]=c}
  }
  yield
  if(project)for(let j=0;j<p.length;j+=3){
    if(j%(12*STEP)===12*STEP-12)yield
    put(j/3,p[j],p[j+1],p[j+2])
  }
  else positions.set(p)
  colors.set(c)
  if(surface)ids?.set(surface)
  if(thin)slim?.set(thin)
  let cursor=0,out=0,tail=p.length/3
  yield
  for(const {face,parts} of changes){
    const {offset,axis}=face
    while(cursor<offset)indices[out++]=i[cursor++]
    cursor+=6
    const a=i[offset]*3,opposite=i[offset+across]*3
    const x=(axis+1)%3,y=(axis+2)%3
    const b=3*i[offset+1],d=3*i[offset+lastCorner]
    const x0=Math.fround(p[a+x]),y0=Math.fround(p[a+y])
    const w=Math.fround(p[opposite+x])-x0,h=Math.fround(p[opposite+y])-y0
    const alongX=Math.fround(p[b+x])!==x0
    function point(n:number,u:number,v:number){
      const plane=face.slope
        ? v===face.t?face.slope.high:face.slope.low+(v-face.b)/(face.t-face.b)*(face.slope.high-face.slope.low)
        : p[a+axis]
      if(axis===0)put(n,plane,u,v)
      else if(axis===1)put(n,v,plane,u)
      else put(n,u,v,plane)
      // Preserve the original four corner shades in the face's own frame.
      const fx=(u-x0)/w,fy=(v-y0)/h
      const t=alongX?fx:fy,s=alongX?fy:fx
      for(let k=0;k<3;k++){
        const lo=c[a+k]+t*(c[b+k]-c[a+k]),hi=c[d+k]+t*(c[opposite+k]-c[d+k])
        colors[n*3+k]=lo+s*(hi-lo)
      }
      if(ids&&surface)ids[n]=surface[a/3]
      if(thin&&slim)for(let k=0,[A,B,C,D]=[a,b,opposite,d].map(v=>v/3*8);k<8;k++){
        const lo=thin[A+k]+t*(thin[B+k]-thin[A+k]),hi=thin[D+k]+t*(thin[C+k]-thin[D+k])
        slim[n*8+k]=Math.round(lo+s*(hi-lo))
      }
    }
    for(let j=0;j<parts.length;j++){
      const {l,r,b,t}=parts[j],n=j?tail:i[offset]
      if(j)tail+=4
      point(n,l,b);point(n+1,r,b);point(n+2,r,t);point(n+3,l,t)
      const flip=face.reverse
      indices[out++]=n;indices[out++]=flip?n+2:n+1;indices[out++]=flip?n+1:n+2
      indices[out++]=n;indices[out++]=flip?n+3:n+2;indices[out++]=flip?n+2:n+3
    }
  }
  while(cursor<i.length)indices[out++]=i[cursor++]
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  slimmed(geometry,slim)
  if(ids)geometry.setAttribute('surfaceId',new T.BufferAttribute(ids,1))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  return geometry
}
