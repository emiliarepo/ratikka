import {burning} from '../../render/lit-windows.js'
import {lowSkyline} from '../buildings/heights.js'
import type {SkylineCell,SkylineSquares} from './skyline-squares.js'
import {KURVI_SHELL,legacyKurviShell} from '../buildings/kurvi.js'
import {upright} from '../buildings/upright.js'
import {openingMap} from '../buildings/solid/openings.js'
import {LitMaterial} from '../../render/gpu/lit.js'
import {ownNumber,ownTexture,steady} from '../../render/gpu/nodes.js'
import {freezeStaticSubtree} from '../../render/gpu/still.js'
import {openingAt} from '../buildings/facade.js'
import {mainsAt} from '../../render/mains.js'
import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,clamp,dot,float,floor,fract,fwidth,int,ivec2,max,min,mix,normalGeometry,positionWorld,property,select,smoothstep,varying,vec2,vec3} from 'three/tsl'
import {SQUARE} from './far-ground.js'
import {setback} from '../buildings/roof.js'
import {hall,unglazed} from '../buildings/halls.js'
import {bytes,cutRows,renderTriangles,SIZE} from './spatial.js'
import {packSurface} from '../../render/packed.js'
import {dress,neighbours,outlines,type Row,type Finish} from '../buildings/residential/dress.js'
import type {RegisterFacts} from '../buildings/residential/typology.js'
import type {Sky} from '../../render/weather.js'
import {complete,type Work} from '../../core/works.js'

type WeatherUniforms={u:Pick<Sky['u'],'skyMid'|'horizon'|'unaided'|'night'|'snow'|'awake'|'shutter'>}
type Proxy='paanu'|'pier'
type Mesh=T.Mesh<T.BufferGeometry,LitMaterial>
export type BuildingColour=readonly [wall:string|number|null,wallConfidence:number,roof:string|number|null,roofConfidence:number]
export interface BuildingFinish {
  id:string
  kind:string
  postwar?:boolean
  seed:number
  facade?:string|null
  floors?:number|null
  base:number
  top:number
  colour?:BuildingColour|null
}
type SkylineEntry=readonly [
  base:number,top:number,kind:string,ring:readonly number[],id:string,seed?:number,
  facade?:string|null,floors?:number|null,tri?:string|null,colour?:BuildingColour|null,wide?:boolean,cuts?:readonly number[][]|null,register?:RegisterFacts
]
export interface HorizonData {
  skyline:Readonly<Record<string,readonly SkylineEntry[]>>
  crowns?:Readonly<Record<string,string>>
}
export interface DistantData {
  /** What comes in squares near the player. */
  squares?:SkylineSquares
  skyline?:HorizonData['skyline']
  crowns?:HorizonData['crowns']
}
type Crown=[x:number,y:number,z:number,height:number,species:string,seed:number]
type Flora={makeTile(items:Crown[],lod:2):T.Group}
type Active={has(key:string):boolean}
type ModelScene={active:Active; zoo?:{group:{visible:boolean}}; piers?:unknown}
interface Cell {
  key:string;i:number;k:number;macroKey:string;x:number;z:number
  enabled?:boolean;resident?:boolean
  /** Its own trees stand already, so the far ones are gone although the houses may still wait. */
  felled?:boolean
  items?:readonly SkylineEntry[]|SkylineCell;payload?:string|Int16Array
  building?:Mesh|null;crownList?:Crown[]|null
}
interface MacroCanopy {
  cells:Cell[]
  group:T.Group|null
  dirty:boolean
}
function freezeStatic(obj:T.Object3D){
  freezeStaticSubtree(obj)
}
const emptyReplacements:ReadonlySet<string>=new Set()


type Layout=(building:BuildingFinish & Finish & {mesh:boolean;tri:Int16Array|Int32Array;renderTri?:Float64Array;renderSource?:Uint32Array},cx:number,cz:number,atlas:number[])=>{
  levels:number;storey:number
  faces:{q:number;plane?:{spans:number;offset:number;lo:number;hi:number;dx:number;dz:number;finish:number;bottom:number;top:number}}[]
}

// These shells are needed on cold starts and after a model leaves view.
// A loaded model can outlive its active tile by more than a kilometre.
const replacements=new Map<string,Proxy>([
  ['b881279','paanu'],['b881280','paanu'],['b831889','pier']])

class SkylineMaterial extends LitMaterial {
  readonly dry=true
  constructor(readonly openings:T.Texture,readonly paletted:boolean){super()}
}

// Carry the surveyed roof profile all the way to the fog, and use the same
// colour choice as the close material. No flattened wall around a landmark.
function createSkyline({skyMid,horizon,unaided,night,snow,awake,shutter}:WeatherUniforms['u']){
  // Seen from the street a far pane mirrors the low edge of the sky, not the deep blue above.
  const mirrored=mix(skyMid,horizon,unaided)
  const stand=new T.DataTexture(new Uint8Array(4),1,1)
  stand.needsUpdate=true
  const table=ownTexture<SkylineMaterial>(stand,m=>m.openings),paletted=ownNumber<SkylineMaterial>(m=>+m.paletted)
  const field=attribute<'vec4'>('openingField','vec4'),st=varying(field.xy.div(128).sub(32))
  const index=varying(field.z.add(field.w.mul(65536))).setInterpolation('flat','first')
  const lit=property('vec3','skylineLit')
  const paint=Fn(()=>{
    const paint=attribute<'vec3'>('color','vec3').toVar(),row=int(index.add(.5)).toVar()
    lit.assign(vec3(0))
    If(row.greaterThan(int(0)),()=>{
      const aa=clamp(fwidth(st).mul(.55),.001,.48).toVar(),levels=row.mod(int(64)).toVar(),cell=ivec2(floor(st)).toVar(),glass=float(0).toVar()
      If(cell.x.greaterThanEqual(int(0)).and(cell.y.greaterThanEqual(int(0))).and(cell.y.lessThan(levels)),()=>{
        const address=row.div(int(64)).add(cell.x.mul(levels)).add(cell.y).toVar()
        If(paletted.greaterThan(.5),()=>{
          const codes=openingAt(table,int(256).add(address.div(int(4)))) as unknown as {element(i:Node<'int'>):Node<'float'>}
          address.assign(int(codes.element(address.mod(int(4))).mul(255).add(.5)))
        })
        const bay=openingAt(table,address).toVar(),at=fract(st).toVar()
        const edge=vec2(bay.x.sub(abs(at.x.sub(.5))),min(at.y.sub(bay.y),bay.z.sub(at.y)))
        const well=smoothstep(aa.negate(),aa,edge).toVar()
        glass.assign(select(bay.x.greaterThan(0),well.x.mul(well.y),0))
      })
      // Subtle cornice overhang shadow at roofline and grounded plinth shade at street level.
      const top=float(levels),cornice=smoothstep(top.sub(.55),top.sub(.05),st.y),plinth=float(1).sub(smoothstep(0,.55,st.y))
      paint.mulAssign(float(1).sub(cornice.mul(.13)).sub(plinth.mul(.08)))
      paint.assign(mix(paint,vec3(.05,.066,.08),glass.mul(.69)))
      const home=fract(dot(floor(st),vec2(.27123,.318716)))
      lit.assign(vec3(.69,.406,.19).mul(burning(home,night,awake.x).mul(max(night,.45)).mul(shutter).mul(mainsAt(positionWorld.xz)).mul(smoothstep(.72,.86,home)).mul(glass)).add(mirrored.mul(glass.mul(.09))))
    }).ElseIf(varying(normalGeometry).y.greaterThan(.29),()=>{
      // What a roof or a pane mirrors is light of its own. In the paint, the sun would light the blue of the sky once more.
      lit.assign(skyMid.mul(float(1).sub(snow).mul(.035)))
      paint.assign(mix(paint,vec3(.73,.803,.86),snow.mul(.86)))
    })
    return paint
  })()
  return (map:T.Texture,packed:boolean)=>{
    const m=new SkylineMaterial(map,packed)
    m.side=T.DoubleSide
    m.colorNode=paint
    m.emissiveNode=lit
    return steady(m)
  }
}

const pairs=(ring:readonly number[])=>Array.from({length:ring.length/2},(_,i):[number,number]=>[ring[i*2],ring[i*2+1]])

// Rebuild the packed prism of a skyline footprint in tile-local centimetres.
function prism(ring:readonly number[],base:number,top:number,cx:number,cz:number){
  const points=pairs(ring).map(([x,z])=>new T.Vector2(Math.round((x-cx)*100),Math.round((z-cz)*100)))
  const caps=T.ShapeUtils.triangulateShape(points,[])
  if(!caps.length)return
  const low=Math.round(base*100),high=Math.round(top*100),out:number[]=[]
  for(const face of caps)for(const v of face)out.push(points[v].x,high,points[v].y)
  for(let i=0;i<points.length;i++){
    const p=points[i],q=points[(i+1)%points.length]
    out.push(p.x,low,p.y,p.x,high,p.y,q.x,high,q.y,p.x,low,p.y,q.x,high,q.y,q.x,low,q.y)
  }
  return new Int32Array(out)
}

// The first row holds up to 256 RGBA values. Subsequent rows pack four
// cell codes per texel. Keep the direct layout when it costs no more.
function palette(atlas:number[]){
  const cells=atlas.length/4
  if(Math.ceil(cells/256)<=1+Math.ceil(cells/1024))return atlas
  const packed=new Array<number>(1024+cells).fill(0)
  const codes=new Map<number,number>()
  for(let i=0;i<atlas.length;i+=4){
    const rgba=atlas[i]|atlas[i+1]<<8|atlas[i+2]<<16|atlas[i+3]<<24
    let code=codes.get(rgba)
    if(code===undefined){
      if(codes.size===256)return atlas
      code=codes.size
      codes.set(rgba,code)
      for(let j=0;j<4;j++)packed[4*code+j]=atlas[i+j]
    }
    packed[1024+i/4]=code
  }
  return packed
}

// Only the streamed, packed layout has a fixed 36-byte vertex. Compare all
// nine words after computing flat normals so no crease gets smoothed.
function indexPacked(g:T.BufferGeometry){
  const {position,normal,openingField}=g.attributes
  if(!(normal instanceof T.InterleavedBufferAttribute)||position.count>65535)return
  const pos=new Uint32Array(position.array.buffer),surface=new Uint32Array(normal.array.buffer)
  const field=new Uint32Array(openingField.array.buffer)
  const count=position.count,indices=new Uint16Array(count)
  const mask=2**Math.ceil(Math.log2(count*2))-1,table=new Uint16Array(mask+1)
  let used=0
  for(let i=0;i<count;i++){
    const a=3*i,b=2*i,s=4*i
    let slot=Math.imul(pos[a]^pos[a+1]^pos[a+2]^field[b]^field[b+1],0x9e3779b1)>>>0
    slot=(slot^(slot>>>16))&mask
    while(table[slot]){
      const j=table[slot]-1,c=3*j,d=2*j,r=4*j
      if(pos[a]===pos[c]&&pos[a+1]===pos[c+1]&&pos[a+2]===pos[c+2]&&
        surface[s]===surface[r]&&surface[s+1]===surface[r+1]&&surface[s+2]===surface[r+2]&&surface[s+3]===surface[r+3]&&
        field[b]===field[d]&&field[b+1]===field[d+1])break
      slot=(slot+1)&mask
    }
    if(!table[slot]){
      for(let k=0;k<3;k++)pos[3*used+k]=pos[a+k]
      for(let k=0;k<4;k++)surface[4*used+k]=surface[s+k]
      field[2*used]=field[b]
      field[2*used+1]=field[b+1]
      table[slot]=++used
    }
    indices[i]=table[slot]-1
  }
  g.setIndex(new T.BufferAttribute(indices,1))
  g.setAttribute('position',new T.BufferAttribute(position.array.slice(0,3*used),3))
  g.setAttribute('openingField',new T.BufferAttribute(openingField.array.slice(0,4*used),4))
  const buffer=new T.InterleavedBuffer(normal.array.slice(0,8*used),8)
  g.setAttribute('normal',new T.InterleavedBufferAttribute(buffer,3,0,true))
  g.setAttribute('color',new T.InterleavedBufferAttribute(buffer,3,4,true))
}

export function distantCity(data:DistantData,weather:WeatherUniforms,flora:Flora,
  swatch:(b:BuildingFinish & Finish,paint?:number)=>number,metal:(b:BuildingFinish & Finish)=>number,stream=false,
  builtSites:ReadonlySet<string>=emptyReplacements,layout?:Layout,compact=stream,ordinary?:(b:{id:string})=>boolean,
  plasterPaint?:(rows:readonly (Row&Pick<BuildingFinish,'seed'|'colour'|'kind'>)[])=>Map<string,number>){
  const root=new T.Group(),trees=new T.Group(),byKey=new Map<string,Cell>()
  const macros=new Map<string,MacroCanopy>()
  const color=new T.Color(),skyline=createSkyline(weather.u)
  const proxies=new Set<{row:Cell,model:Proxy,mesh:Mesh}>()
  let emptySkyline:SkylineMaterial|null=null
  let lastMobile=false,lastX=0,lastZ=0,lastDist=0,lastActive:Active|null=null,pendingHorizon=false
  function record(key:string):Cell{
    const existing=byKey.get(key)
    if(existing)return existing
    const [i,k]=key.split('_').map(Number)
    const macroKey=`${Math.floor(i/4)}_${Math.floor(k/4)}`
    const row:Cell={key,i,k,macroKey,x:(i+.5)*SIZE,z:(k+.5)*SIZE}
    byKey.set(key,row)
    let macro=macros.get(macroKey)
    if(!macro){macro={cells:[],group:null,dirty:false};macros.set(macroKey,macro)}
    macro.cells.push(row)
    return row
  }
  /** The houses of one place, a house at a time. None of them is in the city before the last step. */
  function *buildings(row:Cell,source:readonly SkylineEntry[]|SkylineCell){
    const items='rows' in source?source.rows():source
    const rows=ordinary?items.map(([,,kind,ring,id,seed,,,,colour])=>({id,ring:pairs(ring),kind,seed:seed||0,colour})):[]
    yield
    const paints=plasterPaint?.(rows)
    const near=neighbours(rows,row.x,row.z),shape=outlines(rows,row.x,row.z)
    const batches=new Map<Proxy|undefined,{pos:number[],rgb:number[],field:number[],atlas:number[]}>()
    for(const [base,top,kind,ring,id,seed,facade,floors,raw,colour,wide,cuts,register] of items){
      if(builtSites.has(id))continue
      yield
      const model=replacements.get(id)
      const batch=batches.get(model)??{pos:[],rgb:[],field:[],atlas:[0,0,0,0]}
      batches.set(model,batch)
      const {pos,rgb,field,atlas}=batch
      const postwar=kind==='postwar'
      const info={id,kind:postwar?'apartment':kind,postwar,seed:seed||0,facade,floors,base,top,colour,register}
      if(!raw&&layout&&ordinary?.(info)&&!model){
        const tri=prism(ring,base,top,row.x,row.z)
        // The skyline foot includes a 1.8 m foundation skirt.
        const styled=tri&&dress({...info,base:base+1.8,tri},row.x,row.z,shape(id),near(id))
        if(styled){
          // Chimneys are too small to see from here.
          extrusion(styled.finish,styled.roof?.roof??styled.plant)
          continue
        }
      }
      const wall=swatch(info,paints?.get(id)),roof=metal(info)
      // Same bays, colours and slopes as the close shell, without eave boards.
      function extrusion(b:NonNullable<ReturnType<typeof dress<typeof info & {tri:Int32Array}>>>['finish'],slopes?:Int32Array){
        const plan=layout!({...b,mesh:false},row.x,row.z,atlas)
        const body=swatch(b),cover=metal(b)
        let face=0
        function emit(tri:Int32Array,q:number,p?:typeof plan.faces[number]['plane']){
          for(let j=q;j<q+9;j+=3){
            const x=tri[j]*.01,y=tri[j+1]*.01,z=tri[j+2]*.01
            if(p?.offset){
              const u=p.spans*((x*p.dx+z*p.dz)-p.lo)/(p.hi-p.lo),index=p.offset*64+plan.levels
              field.push(Math.round((u+32)*128),Math.round(((y-b.base)/plan.storey+32)*128),index&65535,index>>>16)
            }else field.push(0,0,0,0)
            pos.push(x+row.x,y,z+row.z)
            rgb.push(color.r,color.g,color.b)
          }
        }
        for(let q=0;q<b.tri.length;q+=9){
          const p=plan.faces[face]?.q===q?plan.faces[face++].plane:undefined
          color.setHex(p?body:cover)
          emit(b.tri,q,p)
        }
        color.setHex(cover)
        if(slopes)for(let q=0;q<slopes.length;q+=9)emit(slopes,q)
      }
      if(raw){
        const repair=!wide&&legacyKurviShell(id,raw,row.x,row.z)
        const survey=repair?bytes(KURVI_SHELL,Int16Array):wide?bytes(raw,Int32Array):bytes(raw,Int16Array)
        const tri=repair?survey:upright(survey,cutRows(cuts),pairs(ring),row.x,row.z)
        const patch=repair||cuts==null?undefined:renderTriangles(tri,cuts,row.x,row.z)
        const src=patch?.renderTri??tri
        // The skyline base includes a 1.8 m foundation skirt. Use the
        // surveyed shell datum for glazing, as on the close mesh.
        let low=Infinity,high=-Infinity
        for(let i=1;i<tri.length;i+=3){low=Math.min(low,tri[i]);high=Math.max(high,tri[i])}
        const plan=layout?.({...info,base:low*.01,top:high*.01,tri,mesh:true,...patch},row.x,row.z,atlas)
        let face=0
        for(let i=0;i<src.length;i+=9){
          const p=plan?.faces[face]?.q===i?plan.faces[face++].plane:undefined
          const q=patch?patch.renderSource[i/9]*9:i
          const a=tri[q+3]-tri[q],b=tri[q+4]-tri[q+1],c=tri[q+5]-tri[q+2]
          const d=tri[q+6]-tri[q],e=tri[q+7]-tri[q+1],f=tri[q+8]-tri[q+2]
          const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d
          color.setHex(ny*ny>.094*(nx*nx+nz*nz)?roof:wall)
          for(let j=0;j<9;j+=3){
            if(p?.offset&&plan){
              const x=src[i+j]*.01,y=src[i+j+1]*.01,z=src[i+j+2]*.01
              const u=p.spans*((x*p.dx+z*p.dz)-p.lo)/(p.hi-p.lo)
              const v=p.finish===setback?plan.levels-1+(y-p.bottom)/(p.top-p.bottom):(y-low*.01)/plan.storey
              const index=p.offset*64+plan.levels
              field.push(Math.round((u+32)*128),Math.round((v+32)*128),index&65535,index>>>16)
            }else field.push(0,0,0,0)
            pos.push(src[i+j]*.01+row.x,src[i+j+1]*.01,src[i+j+2]*.01+row.z)
            rgb.push(color.r,color.g,color.b)
          }
        }
        continue
      }
      const n=ring.length/2,pts=[]
      color.setHex(wall)
      for(let i=0;i<n;++i){
        const j=(i+1)%n,x=ring[i*2],z=ring[i*2+1],a=ring[j*2],b=ring[j*2+1]
        const spans=Math.max(1,Math.round(Math.hypot(a-x,b-z)/3.2))
        const levels=Math.max(1,Math.min(60,Math.round((top-base-1.8)/3.37)))
        const index=unglazed(hall(id)?.kind??kind)?0:atlas.length/4*64+levels
        if(index)for(let k=0;k<levels*spans;k++)atlas.push(66,55,200,0)
        const foot=-1.8*levels/Math.max(1,top-base-1.8)
        for(const [u,v] of [[0,foot],[0,levels],[spans,levels],[0,foot],[spans,levels],[spans,foot]])
          field.push(Math.round((u+32)*128),Math.round((v+32)*128),index&65535,index>>>16)
        pos.push(x,base,z, x,top,z, a,top,b, x,base,z, a,top,b, a,base,b)
        pts.push(new T.Vector2(x,z))
        for(let v=0;v<6;v++)rgb.push(color.r,color.g,color.b)
      }
      color.setHex(roof)
      for(const face of T.ShapeUtils.triangulateShape(pts,[])){
        for(const v of face){
          field.push(0,0,0,0)
          pos.push(pts[v].x,top,pts[v].y)
          rgb.push(color.r,color.g,color.b)
        }
      }
    }
    const made:[Proxy|undefined,Mesh][]=[]
    for(const [model,{pos,rgb,field,atlas}] of batches){
      if(!pos.length)continue
      yield
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      // Two fixed-point coordinates and one split 32-bit atlas address.
      // Six low bits store the column stride, at most 60 storeys.
      g.setAttribute('openingField',new T.Uint16BufferAttribute(field,4))
      yield
      g.computeVertexNormals();g.computeBoundingSphere()
      let heights:Int8Array|undefined
      if(compact){
        yield
        // Only a phone looks for what stands behind the houses.
        heights=lowSkyline(pos,g.attributes.normal.array,pos.length/3,row.x-SIZE/2,row.z-SIZE/2)
        yield
        packSurface(g,0)
        yield
        indexPacked(g)
      }
      yield
      const pixels=compact?palette(atlas):atlas
      let material:SkylineMaterial
      if(pixels.length===4&&pixels[0]===0&&pixels[1]===0&&pixels[2]===0&&pixels[3]===0){
        if(!emptySkyline){
          const map=openingMap(g,pixels)
          emptySkyline=skyline(map,false)
        }
        material=emptySkyline
      }else{
        const map=openingMap(g,pixels)
        material=skyline(map,pixels!==atlas)
        g.addEventListener('dispose',()=>{map.dispose();material.dispose()})
      }
      const mesh=new T.Mesh(g,material)
      mesh.userData.skyline=heights
      made.push([model,mesh])
    }
    for(const [model,mesh] of made){
      if(model)proxies.add({row,model,mesh})
      else row.building=mesh
      root.add(mesh)
      freezeStatic(mesh)
    }
  }
  const species:readonly Crown[4][]=['birch','pine','linden','spruce']
  function markMacro(row:Cell){
    const m=macros.get(row.macroKey)
    if(m)m.dirty=true
  }
  const wooded=(row:Cell)=>!!row.enabled&&!row.felled
  function crowns(row:Cell,payload:string|Int16Array){
    const a=typeof payload==='string'?bytes(payload,Int16Array):payload,p:Crown[]=[]
    for(let i=0;i<a.length;i+=5){
      p.push([row.x-96+a[i]*.01,a[i+1]*.01,row.z-96+a[i+2]*.01,a[i+3]*.01,species[a[i+4]],a[i]*1511+a[i+2]])
    }
    row.crownList=p
    markMacro(row)
  }
  function flushCrowns(mobile:boolean){
    for(const macro of macros.values()){
      if(!macro.dirty)continue
      macro.dirty=false
      if(macro.group){
        macro.group.removeFromParent()
        const {dispose}:Record<string,unknown>=macro.group.userData
        if(typeof dispose==='function')dispose.call(macro.group.userData)
        macro.group=null
      }
      const combined:Crown[]=[]
      for(const cell of macro.cells){
        if(!wooded(cell)||!cell.crownList?.length)continue
        for(let i=0;i<cell.crownList.length;i++)combined.push(cell.crownList[i])
      }
      if(!combined.length)continue
      const g=flora.makeTile(combined,2)
      if(mobile)for(const mesh of g.children)mesh.renderOrder=2
      trees.add(g)
      freezeStatic(g)
      macro.group=g
    }
  }
  // Residency is independent of vertex packing and atlas precision.
  for(const [key,items] of Object.entries(data.skyline??{})){
    const row=record(key)
    if(stream)row.items=items
    else complete(buildings(row,items))
  }
  for(const [key,payload] of Object.entries(data.crowns??{})){
    const row=record(key)
    if(stream)row.payload=payload
    else{
      row.enabled=true
      crowns(row,payload)
    }
  }
  if(!stream)flushCrowns(false)
  const {squares}=data
  /** The tiles of the squares that are here. */
  const loaded=new Map<string,readonly string[]>(),loading=new Map<string,Promise<void>>()
  let wanted:readonly string[]=[]
  function request(){
    if(!squares)return
    for(const id of wanted){
      if(loading.size>=2)return
      if(loaded.has(id)||loading.has(id)||!squares.has(id))continue
      loading.set(id,squares.read(id).then(rows=>{
        if(!wanted.includes(id))return
        for(const row of rows)Object.assign(record(row.key),row)
        loaded.set(id,rows.map(({key})=>key))
        pendingHorizon=true
      }).catch(error=>{
        // It stays a gap on the skyline until the player comes back.
        console.warn('A square of the skyline is damaged',id,error)
        loaded.set(id,[])
      }).finally(()=>{loading.delete(id);request()}))
    }
  }
  if(squares)squares.arrived=request
  function selectSquares(x:number,z:number,radius:number){
    if(!squares)return
    wanted=squares.want(x,z,radius)
    for(const [id,keys] of loaded)if(!wanted.includes(id)){
      for(const key of keys){
        const row=byKey.get(key)!
        retire(row)
        byKey.delete(key)
        const macro=macros.get(row.macroKey)!
        macro.cells.splice(macro.cells.indexOf(row),1)
      }
      loaded.delete(id)
    }
    request()
  }
  // Reuse the canopy grid for desktop geometry as well. Visit the old
  // neighbourhood once on a jump so anything outside the new one retires.
  let nearby:Cell[]=[]
  /** The place that is being built. Nothing of it shows, so dropping its steps is enough. */
  let job:{row:Cell,steps:Work}|undefined
  /** Whether a place was missing at the last look that comes into view at once. */
  let near=false
  function *place(row:Cell):Work{
    if(row.items)yield* buildings(row,row.items)
    if(row.payload)crowns(row,row.payload)
    row.resident=true
  }
  /** Builds up to `most` places in reach until `end`, by at least one step. What is begun goes first, then the nearest
   * place that shows, and last those that stand under full streets.
   * It takes no pause while a place is missing that comes into view within 24 m. Gives the finished ones and whether some are left. */
  function raise(end:number,most:number,whole:boolean){
    const built:Cell[]=[],within=(r:Cell,metres:number)=>(r.x-lastX)**2+(r.z-lastZ)**2<metres**2
    const reached=(r:Cell)=>within(r,lastDist+64)
    if(job&&!reached(job.row))job=undefined
    const rows=()=>squares?byKey.values():nearby
    near=false
    for(const row of rows())if(!row.resident&&!lastActive?.has(row.key)&&within(row,lastDist+24)){near=whole=true;break}
    function finish(row:Cell){
      job??={row,steps:place(row)}
      while(!job.steps.next().done)if(!whole&&performance.now()>=end)return false
      job=undefined
      built.push(row)
      return true
    }
    if(job&&!finish(job.row))return {built,more:true}
    const rank=(r:Cell)=>(r.x-lastX)**2+(r.z-lastZ)**2+(lastActive?.has(r.key)?(lastDist+64)**2:0)
    // A riding frame takes one place. Find it without sorting the whole city.
    if(most===1){
      let next:Cell|undefined,best=Infinity,count=0
      for(const row of rows())if(!row.resident&&reached(row)){
        if(built.length)return {built,more:true}
        count++
        const at=rank(row)
        if(at<best){best=at;next=row}
      }
      return {built,more:next!==undefined&&(!finish(next)||count>1)}
    }
    const missing=[...rows()].filter(row=>!row.resident&&reached(row)).map(row=>({row,at:rank(row)})).sort((a,b)=>a.at-b.at)
    for(const {row} of missing){
      if(built.length>=most||built.length&&performance.now()>=end||!finish(row))return {built,more:true}
    }
    return {built,more:false}
  }
  function neighbourhood(x:number,z:number,radius:number){
    const side=4*SIZE,rows:Cell[]=[]
    for(let i=Math.floor((x-radius)/side);i<=Math.floor((x+radius)/side);i++)
      for(let j=Math.floor((z-radius)/side);j<=Math.floor((z+radius)/side);j++){
        const macro=macros.get(i+'_'+j)
        if(macro)rows.push(...macro.cells)
      }
    return rows
  }
  function retire(row:Cell){
    if(job?.row===row)job=undefined
    if(row.building){
      row.building.removeFromParent()
      row.building.geometry.dispose()
      row.building=null
    }
    for(const entry of proxies)if(entry.row===row){
      entry.mesh.removeFromParent()
      entry.mesh.geometry.dispose()
      proxies.delete(entry)
    }
    if(row.crownList){
      row.crownList=null
      markMacro(row)
    }
    row.resident=false
  }
  function show(row:Cell,enable:boolean){
    const before=wooded(row)
    row.enabled=enable
    if(enable)row.felled=false
    if(row.building)row.building.visible=enable
    if(wooded(row)!==before&&row.crownList)markMacro(row)
  }
  return {root,trees,byKey,
    /** How high the houses of a place stand that shows from afar, in 48 by 48 squares of 4 m. */
    skyline(key:string):Int8Array|undefined{
      const row=byKey.get(key)
      return row?.enabled&&row.building?row.building.userData.skyline as Int8Array|undefined:undefined
    },
    /** Every house of the skyline, a piece of the city at a time. Nothing is kept. */
    async *shells():AsyncGenerator<readonly SkylineEntry[]>{
      if(!squares)return yield Object.values(data.skyline??{}).flat()
      // Ask for some at a time, so that a slow connection is never idle.
      const ids=[...squares.ids],coming:ReturnType<typeof squares.read>[]=[]
      while(ids.length||coming.length){
        while(ids.length&&coming.length<6){
          const id=ids.shift()!
          coming.push(squares.read(id).catch(error=>{console.warn('A square of the skyline is missing',id,error);return []}))
        }
        yield (await coming.shift()!).flatMap(({items})=>items?.rows()??[])
      }
    },
    /** Settles when the skyline around the last eye is here, or after so many milliseconds. */
    async ready(patience=Infinity){
      if(!squares||patience<=0)return
      let over=false,timer:ReturnType<typeof setTimeout>|undefined
      const here=(async()=>{
        await squares.ready()
        while(loading.size&&!over)await Promise.all(loading.values())
      })()
      await(patience<Infinity?Promise.race([here,new Promise(resolve=>{timer=setTimeout(resolve,patience)})]):here)
      over=true
      clearTimeout(timer)
    },
    hide(key:string){const row=byKey.get(key);if(row)show(row,false)},
    /** The far trees of a place go before its far houses. `flush` takes them out of the picture. */
    fell(key:string){
      const row=byKey.get(key)
      if(!row||row.felled)return
      const before=wooded(row)
      row.felled=true
      if(before&&row.crownList)markMacro(row)
    },
    flush(mobile=lastMobile){lastMobile=mobile;flushCrowns(mobile)},
    /** Whether the next picture should go on: a place is begun, or missing where it comes into view at once. */
    get begun(){return job!==undefined||near&&pendingHorizon},
    /** How far the houses stand without a gap. */
    get reach(){
      let far=lastDist
      for(const row of byKey.values())if(!row.resident&&!lastActive?.has(row.key))far=Math.min(far,Math.hypot(row.x-lastX,row.z-lastZ)-SIZE)
      for(const id of wanted)if(!loaded.has(id)){
        const [i,k]=id.split('_').map(Number)
        far=Math.min(far,Math.max(i*SQUARE-lastX,lastX-(i+1)*SQUARE,k*SQUARE-lastZ,lastZ-(k+1)*SQUARE))
      }
      return Math.max(0,far)
    },
    /** Whether places in reach still wait. */
    get waiting(){return pendingHorizon},
    /** `whole` finishes the place that it begins, however long that takes. */
    pump(budgetMs:number,maxCells=2,whole=false){
      const active=lastActive
      if(!stream||!pendingHorizon||!active)return false
      const {built,more}=raise(performance.now()+budgetMs,maxCells,whole)
      for(const r of built)show(r,!active.has(r.key)&&(r.x-lastX)**2+(r.z-lastZ)**2<lastDist*lastDist)
      pendingHorizon=more
      if(built.length&&!more)flushCrowns(lastMobile)
      return built.length>0
    },
    syncModels(city:ModelScene){
      for(const {row,model,mesh} of proxies){
        if(model==='paanu'){
          mesh.visible=!city.zoo?.group.visible&&(row.enabled===true||city.active.has(row.key))
        }else if(model==='pier'){
          mesh.visible=row.enabled===true&&!city.piers
        }
      }
    },
    update(x:number,z:number,active:Active,distance:number,mobile=false,budgetMs=Infinity,whole=false){
      selectSquares(x,z,distance+SIZE)
      lastMobile=mobile;lastX=x;lastZ=z;lastDist=distance;lastActive=active
      const end=budgetMs<Infinity?performance.now()+budgetMs:Infinity,release=(distance+SIZE)**2
      const away=(r:Cell)=>(r.x-x)**2+(r.z-z)**2
      if(stream){
        for(const r of squares?byKey.values():nearby)if(r.resident&&away(r)>release)retire(r)
        if(!squares)nearby=neighbourhood(x,z,distance+SIZE)
        pendingHorizon=raise(end,Infinity,whole).more
      }
      for(const r of stream&&!squares?nearby:byKey.values())
        if(!stream||r.resident)show(r,!active.has(r.key)&&away(r)<distance*distance)
      flushCrowns(mobile)
    }}
}
