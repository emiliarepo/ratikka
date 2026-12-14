import * as T from 'three'

interface Channels {
  p:number[]
  c:number[]
  i:number[]
  surface?:number[]
}
interface Rect { l:number; r:number; b:number; t:number }
interface Face extends Rect {
  offset:number
  axis:number
  reverse:boolean
}

// Only the static tram paint shader has a known extra channel. City batches
// with custom shaders may attach UVs or other attributes after mesh creation.
function panelMaterial(m:T.Material,tram=false){
  return (m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial)
    && m.vertexColors && m.side===T.DoubleSide && m.opacity===1 && !m.transparent
    && m.depthWrite && m.depthTest && m.depthFunc===T.LessEqualDepth
    && !m.polygonOffset && !m.alphaTest && !m.alphaHash && !m.wireframe
    && !m.map && !m.alphaMap && !m.emissiveMap && !m.normalMap && !m.bumpMap
    && !m.displacementMap && !m.aoMap && !m.lightMap && !m.specularMap
    && (tram || m.onBeforeCompile===T.Material.prototype.onBeforeCompile)
}

function subtract(a:Rect,cut:Rect,out:Rect[]){
  const l=Math.max(a.l,cut.l),r=Math.min(a.r,cut.r),b=Math.max(a.b,cut.b),t=Math.min(a.t,cut.t)
  if(l>=r||b>=t){out.push(a);return}
  if(a.l<l)out.push({...a,r:l})
  if(r<a.r)out.push({...a,l:r})
  if(a.b<b)out.push({l,r,b:a.b,t:b})
  if(t<a.t)out.push({l,r,b:t,t:a.t})
}

// Offsets point only to six-index faces emitted by Batch.quad or BoxGeometry.
// Both own their four vertices. Never infer quads from adjacent mesh triangles.
export function panelGeometry(source:Channels,offsets:number[],material:T.Material){
  if(!offsets.length||!panelMaterial(material,!!source.surface))return
  const {p,c,i,surface}=source
  const planes=[new Map<number,Face[]>(),new Map<number,Face[]>(),new Map<number,Face[]>()]
  for(const offset of offsets){
    // A, B, C, D in perimeter order. BoxGeometry uses the B-D diagonal.
    const a=3*i[offset],b=3*i[offset+1],opposite=3*i[offset+(surface?4:2)],d=3*i[offset+(surface?2:5)]
    for(let axis=0;axis<3;axis++){
      const plane=Math.fround(p[a+axis])
      if(plane!==Math.fround(p[b+axis])||plane!==Math.fround(p[d+axis])||plane!==Math.fround(p[opposite+axis]))continue
      const x=(axis+1)%3,y=(axis+2)%3
      const ax=Math.fround(p[a+x]),ay=Math.fround(p[a+y]),cx=Math.fround(p[opposite+x]),cy=Math.fround(p[opposite+y])
      if(ax===cx||ay===cy)continue
      const bx=Math.fround(p[b+x]),by=Math.fround(p[b+y]),dx=Math.fround(p[d+x]),dy=Math.fround(p[d+y])
      if(!(bx===cx&&by===ay&&dx===ax&&dy===cy || bx===ax&&by===cy&&dx===cx&&dy===ay))continue
      let list=planes[axis].get(plane)
      if(!list)planes[axis].set(plane,list=[])
      list.push({offset,axis,l:Math.min(ax,cx),r:Math.max(ax,cx),b:Math.min(ay,cy),t:Math.max(ay,cy),
        reverse:(bx-ax)*(dy-ay)<(by-ay)*(dx-ax)})
      break
    }
  }

  // Sweep each plane. A later opaque layer always owns the intersection,
  // even when a third layer in turn covers some of that later layer.
  const cuts=new Map<Face,Face[]>()
  for(const map of planes)for(const list of map.values()){
    if(list.length<2)continue
    list.sort((a,b)=>a.l-b.l)
    for(let j=0;j<list.length;j++){
      const a=list[j]
      for(let k=j+1;k<list.length&&list[k].l<a.r;k++){
        const b=list[k]
        if(a.t<=b.b||b.t<=a.b)continue
        const first=a.offset<b.offset?a:b,last=first===a?b:a
        let later=cuts.get(first)
        if(!later)cuts.set(first,later=[])
        later.push(last)
      }
    }
  }
  if(!cuts.size)return
  let extra=0,delta=0
  const changes=[...cuts].sort(([a],[b])=>a.offset-b.offset).map(([face,later])=>{
    let parts:Rect[]=[face]
    for(const cut of later){
      const next:Rect[]=[]
      for(const part of parts)subtract(part,cut,next)
      parts=next
      if(!parts.length)break
    }
    extra+=Math.max(0,parts.length-1)
    delta+=parts.length-1
    return {face,parts}
  })

  // Pack once, reusing the losing face's four private slots for its first
  // surviving patch. Never rewrite the source batch (it can be drawn twice).
  const count=p.length/3+extra*4
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3)
  const ids=surface?new Uint8Array(count):undefined
  const indices=count>65535?new Uint32Array(i.length+6*delta):new Uint16Array(i.length+6*delta)
  positions.set(p);colors.set(c)
  if(surface)ids?.set(surface)
  let cursor=0,out=0,tail=p.length/3
  for(const {face,parts} of changes){
    const {offset,axis}=face
    while(cursor<offset)indices[out++]=i[cursor++]
    cursor+=6
    const a=i[offset]*3,opposite=i[offset+(surface?4:2)]*3
    const y0=Math.fround(p[a+1]),y1=Math.fround(p[opposite+1])
    const x=(axis+1)%3,y=(axis+2)%3
    function point(n:number,u:number,v:number){
      positions[n*3+axis]=p[a+axis]
      positions[n*3+x]=u
      positions[n*3+y]=v
      // Box paint has linear vertex occlusion along Y. City quads are solid ink.
      const f=y1===y0?0:(positions[n*3+1]-y0)/(y1-y0)
      for(let k=0;k<3;k++)colors[n*3+k]=c[a+k]+f*(c[opposite+k]-c[a+k])
      if(ids&&surface)ids[n]=surface[a/3]
    }
    for(let j=0;j<parts.length;j++){
      const {l,r,b,t}=parts[j],n=j?tail:i[offset]
      if(j)tail+=4
      point(n,l,b);point(n+1,r,b);point(n+2,r,t);point(n+3,l,t)
      indices.set(face.reverse?[n,n+2,n+1,n,n+3,n+2]:[n,n+1,n+2,n,n+2,n+3],out)
      out+=6
    }
  }
  while(cursor<i.length)indices[out++]=i[cursor++]
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  if(ids)geometry.setAttribute('surfaceId',new T.BufferAttribute(ids,1))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  return geometry
}
