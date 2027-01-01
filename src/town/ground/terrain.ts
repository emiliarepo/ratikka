import * as T from 'three'
import {vec2} from 'three/tsl'
import {complete,type Work} from '../../core/works.js'
import {namesOf} from '../../core/cells.js'
import {SIZE,cellDistance,type Shift,type Tile} from './spatial.js'
import type {FarGround} from './far-ground.js'
import {decodeEdges} from './edges/index.js'
import {LINE_SIDE,linePicture,packLines,withLines} from './edges/lines.js'
import {initialLevel} from '../../render/levels.js'
import {shareShaders} from '../../render/gpu/forget.js'
import {flag,number} from '../../render/gpu/nodes.js'
import {freezeStaticSubtree,markStaticLayer} from '../../render/gpu/still.js'
import {waterline} from './bank.js'
import {facets} from './rock/facets.js'
import {openingAt} from '../../render/gpu/openings.js'
import {carve,type Sheet} from './carve.js'
import {levelled} from './level.js'
import {wallNormal} from './slope.js'
import {readHoles,type Box,type Solid} from './holes.js'
import {createGround,transition,type GroundMaterial} from './shader.js'
import type {SkyUniforms} from '../../render/weather.js'

type HeightField=Pick<Tile,'x'|'z'|'h'>&{shift?:Shift}
type NearTile=SurfaceTile & HeightField & Pick<Tile,'key'|'fineTerrain'|'shift'> & Partial<Pick<Tile,'bedrock'>>
/** The openings of a near tile: their text, what of it is left to a shader, and the ground without them at each level. */
type Opened={cuts:string; forced:boolean; rest:string; holes:readonly Solid[]; levels:({shape:T.BufferGeometry; sphere:T.Sphere}|undefined)[]}
type SurfaceTile=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'> & {height?:number; edgePixels?:Tile['edgePixels']; edges?:Tile['edges']; lines?:Tile['lines']; props?:Tile['props']; crosswalks?:unknown}
/** The rock of one tile, and what its loose rocks were drawn in, by the text of their openings. */
type OwnSkin=RockSkin&{ground:T.DataTexture;finishes:Map<string,GroundMaterial>}
type Bounds={cells?:readonly string[]; bounds:readonly [number,number,number,number]}
type RockSkin={map:T.DataTexture;at:T.Vector3}
type TerrainLevel=0|1|2
type TerrainMesh=T.Mesh<T.BufferGeometry,GroundMaterial>
type Patch={surveyed?:boolean; col:number; row:number; origin:[number,number]; dx:number; dz:number; mesh:TerrainMesh|null; /** Square of the way to the eye, for the order. */ away:number; laying?:Work<Laid|null>; laid?:Laid|null; /** All its triangles, once some are left out. */ whole?:Faces}
/** The shape of distant ground, the text of its openings and what of that is left to a shader. */
type Laid={shape:T.BufferGeometry; cuts:string; rest:string}

export {groundColours} from './colours.js'
const perimeterReach=SIZE*1.5
type Faces=Uint16Array<ArrayBuffer>|Uint32Array<ArrayBuffer>
const indices=new Map<string,Faces>()
// How surely each metre is rock, blended between them.
function rockMap(data:Uint8Array<ArrayBuffer>,side:number){
  const map=arrayTexture(data,side,side,T.RGFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  return map
}
function arrayTexture(data:Uint8Array<ArrayBuffer>|null,w:number,h:number,format:T.PixelFormat=T.RedFormat){
  const map=new T.DataTexture(data,w,h,format)
  map.needsUpdate=true
  return map
}

/** The picture of where materials meet takes 1.3 MB for a tile, and 80 kB as the city has it. It stays open until it
 * is on the graphics card. When the card needs it again, for example for a new mesh of the tile, it is opened anew. */
export function edgePicture(tile:SurfaceTile){
  const {edges}=tile
  let open=tile.edgePixels??undefined
  if(!open&&!edges)return null
  const side=tile.factor*SIZE+2,lined=!!edges&&initialLevel.passes===3
  const map=arrayTexture(null,side,lined?side+Math.ceil(LINE_SIDE*LINE_SIDE*2/side):side,T.RGBAFormat)
  let whole:Uint8Array|undefined
  function picture(){
    open??=decodeEdges({factor:tile.factor,edges,ground:tile.ground})!
    if(!lined)return open.data
    return whole??=withLines(open,tile.lines??=packLines(linePicture({...tile,edges:edges!}))).data
  }
  Object.defineProperties(map.image,{
    data:{get:picture},
    held:{get:()=>(open?.data.byteLength??0)+(whole?.byteLength??0)},
  })
  if(edges)map.onUpdate=()=>{
    open=whole=undefined
    tile.edgePixels=null
  }
  return map
}

/** Whether a rock may reach into a hole. Boulders are up to three metres wide. */
function beside(cells:ArrayLike<number>,holes:readonly Solid[]){
  for(let n=0;n<cells.length;n+=2){
    const x=cells[n],z=cells[n+1]
    if(holes.some(({box:[x0,z0,x1,z1]})=>x>x0-ROCK&&x<x1+ROCK&&z>z0-ROCK&&z<z1+ROCK))return true
  }
  return false
}
const ROCK=4

// Ask about distant ground this much before it is laid, in metres past its limit.
const SURVEY=480
// Start to cut its openings this much before, a little at a time.
const AHEAD=180
/**
 * How far detail steps can part at each metre of a tile edge, counted along x or z. A deeper skirt hangs into rooms and
 * tunnels below, so a bank at one end of the edge says nothing about the rest of it.
 */
export function skirtDrop(h:ArrayLike<number>,edge:number){
  const at=(i:number)=>h[[i,192+i*193,i+192*193,i*193][edge]]
  const drop=new Float32Array(193).fill(.05)
  // The steps are 1, 2 and 4 m, so all of them meet every 4 m.
  for(let from=0;from<192;from+=4){
    let worst=0
    for(const step of [2,4])for(let i=from+1;i<from+4;i++){
      const a=i-i%step
      if(i>a)worst=Math.max(worst,Math.abs(at(i)-T.MathUtils.lerp(at(a),at(a+step),(i-a)/step)))
    }
    // Either side of the edge may err by this much.
    for(let i=from;i<=from+4;i++)drop[i]=Math.max(drop[i],worst*.02+.05)
  }
  return drop
}

const CLIFF=200
/**
 * The cells of a coarse mesh in which a wall stands or the ground drops at once. Triangles of 2 or 4 m reach from
 * the ground behind a wall through to the way in front of it, and stand there as spikes.
 */
export function walled({h,shift}:Pick<HeightField,'h'|'shift'>,step:number){
  const side=192/step,cells=new Set<number>()
  function mark(x:number,z:number){
    // A point on the line between cells belongs to both.
    for(const k of new Set([Math.ceil(z/step)-1,Math.floor(z/step)]))for(const i of new Set([Math.ceil(x/step)-1,Math.floor(x/step)]))
      if(i>=0&&k>=0&&i<side&&k<side)cells.add(k*side+i)
  }
  if(shift?.split)for(const n of shift.split.keys()){
    const x=Math.floor(n/2)%192,z=Math.floor(n/384)
    mark(x,z);mark(x+1,z+1)
  }
  if(shift)for(const n of shift.points.keys())mark(n%193,Math.floor(n/193))
  for(let z=0,n=0;z<193;z++)for(let x=0;x<193;x++,n++){
    if(x<192&&Math.abs(h[n+1]-h[n])>CLIFF){mark(x,z);mark(x+1,z)}
    if(z<192&&Math.abs(h[n+193]-h[n])>CLIFF){mark(x,z);mark(x,z+1)}
  }
  return cells
}
/** Draw these cells of a near mesh with triangles of one metre. `others` are the triangles of all the rest. */
function refine(tile:HeightField,step:number,cells:ReadonlySet<number>,g:T.BufferGeometry,others:readonly number[]){
  const side=192/step,width=side+1,{h,shift}=tile
  const position=g.attributes.position.array,normal=g.attributes.normal.array
  const pos:number[]=[],norm:number[]=[],faces=[...others],made=new Map<number,number>(),first=position.length/3
  const corner=(x:number,z:number)=>x/step+z/step*width
  function vertex(x:number,z:number){
    const i=Math.floor(x/step),k=Math.floor(z/step),u=x%step,v=z%step
    if(!u&&!v)return corner(x,z)
    const n=z*193+x,known=made.get(n)
    if(known!==undefined)return known
    // Beside a cell that stays coarse, or another tile, the points keep to its straight edge.
    const open=(a:number,b:number)=>a>=0&&b>=0&&a<side&&b<side&&cells.has(b*side+a)
    if(!u&&!(open(i-1,k)&&open(i,k))||!v&&!(open(i,k-1)&&open(i,k))){
      const a=3*corner(i*step,k*step),b=3*corner(i*step+(u?step:0),k*step+(v?step:0)),t=(u+v)/step
      for(let c=0;c<3;c++){
        pos.push(T.MathUtils.lerp(position[a+c],position[b+c],t))
        norm.push(T.MathUtils.lerp(normal[a+c],normal[b+c],t))
      }
    }else{
      const [sx,sz]=shift?.points.get(n)??[0,0]
      pos.push(tile.x+x+sx,h[n]*.01,tile.z+z+sz)
      norm.push(...wallNormal(h,x,z))
    }
    const at=first+pos.length/3-1
    made.set(n,at)
    return at
  }
  for(const cell of cells){
    const i=cell%side*step,k=Math.floor(cell/side)*step
    for(let z=k;z<k+step;z++)for(let x=i;x<i+step;x++){
      const a=vertex(x,z),b=vertex(x+1,z),c=vertex(x,z+1),d=vertex(x+1,z+1)
      const n=(z*192+x)*2
      if(!shift?.split){faces.push(a,c,b,b,c,d);continue}
      for(let side=0;side<2;side++){
        const rows=shift.split.get(n+side)
        if(!rows){if(side)faces.push(b,c,d);else faces.push(a,c,b);continue}
        for(let j=0;j<rows.length;j+=9){
          const p=new T.Vector3(rows[j],rows[j+2],rows[j+1]),q=new T.Vector3(rows[j+3],rows[j+5],rows[j+4]),r=new T.Vector3(rows[j+6],rows[j+8],rows[j+7])
          const normal=T.Triangle.getNormal(p,q,r,new T.Vector3())
          for(const pt of [p,q,r]){
            faces.push(first+pos.length/3)
            pos.push(tile.x+pt.x,pt.y,tile.z+pt.z)
            norm.push(normal.x,normal.y,normal.z)
          }
        }
      }
    }
  }
  const joined=(name:string,a:ArrayLike<number>,b:number[])=>{
    if(!b.length)return
    const all=new Float32Array(a.length+b.length)
    all.set(a)
    all.set(b,a.length)
    g.setAttribute(name,new T.BufferAttribute(all,3))
  }
  joined('position',position,pos)
  joined('normal',normal,norm)
  const ball=g.boundingSphere!,p=new T.Vector3()
  for(let i=0;i<pos.length;i+=3)ball.radius=Math.max(ball.radius,p.fromArray(pos,i).distanceTo(ball.center))
  return faces
}
/** Keep only the points that these triangles use. */
function trim(g:T.BufferGeometry,faces:number[]){
  const {position,normal}=g.attributes,names=new Int32Array(position.count).fill(-1),used:number[]=[]
  for(let i=0;i<faces.length;i++){
    const v=faces[i]
    if(names[v]<0){names[v]=used.length;used.push(v)}
    faces[i]=names[v]
  }
  for(const [name,{array}] of [['position',position],['normal',normal]] as const){
    const own=new Float32Array(3*used.length)
    for(let i=0;i<used.length;i++)for(let k=0;k<3;k++)own[3*i+k]=array[3*used[i]+k]
    g.setAttribute(name,new T.BufferAttribute(own,3))
  }
  g.setIndex(new T.BufferAttribute(used.length>65535?new Uint32Array(faces):new Uint16Array(faces),1))
}
function geometry(tile:HeightField,step:number,nx=192/step,nz=nx,far=false,col=0,row=0,
  boundary?:readonly (number|null)[],coarseStep=8){
  const width=nx+1,height=nz+1
  const count=width*height
  const end=SIZE/step,limitX=far?nx:end,limitZ=far?nz:end
  const edges=far?[]:[row===0,col+nx===end,row+nz===end,col===0]
  const extra=edges.filter(Boolean).length*width
  const pos=new Float32Array(3*(count+extra))
  const norm=new Float32Array(pos.length)
  const pitch=far?width:193
  const h=tile.h
  const stride=far?1:step
  let idx=0,lo=Infinity,hi=-Infinity
  for(let k=0;k<height;k++){
    for(let i=0;i<width;i++){
      const n=((k+row)*pitch+i+col)*stride
      const x=tile.x+(i+col)*step,z=tile.z+(k+row)*step
      lo=Math.min(lo,h[n]);hi=Math.max(hi,h[n])
      pos[idx]=x;pos[idx+1]=h[n]*.01;pos[idx+2]=z
      const dx=(h[n+(i+col<limitX?stride:0)]-h[n-(i+col?stride:0)])*.005/step
      const dz=(h[n+(k+row<limitZ?pitch*stride:0)]-h[n-(k+row?pitch*stride:0)])*.005/step
      const inv=1/Math.sqrt(1+dx*dx+dz*dz)
      norm[idx]=-dx*inv;norm[idx+1]=inv;norm[idx+2]=-dz*inv
      idx+=3
    }
  }
  // The points beside a wall stand on its line, one row at the top and one at the foot.
  if(!far)tile.shift?.points.forEach(([sx,sz],n)=>{
    const x=n%193,z=(n-x)/193,i=x/step-col,k=z/step-row
    if(!Number.isInteger(i)||!Number.isInteger(k)||i<0||k<0||i>nx||k>nz)return
    const j=3*(i+k*width)
    pos[j]+=sx
    pos[j+2]+=sz
    norm.set(wallNormal(h,x,z),j)
  })
  const key=width+'x'+height+'x'+edges.map(Number).join('')
  const cached=indices.get(key)
  const Index=count+extra>65535?Uint32Array:Uint16Array
  const faces=cached||new Index((nx*nz+extra/width*nx)*6)
  let p=0,skirtDepth=0
  if(!cached){
    for(let k=0;k<nz;k++){
      for(let i=0;i<nx;i++){
        const a=i+k*width,b=a+1,c=a+width,d=c+1
        faces[p++]=a;faces[p++]=c;faces[p++]=b;faces[p++]=b;faces[p++]=c;faces[p++]=d
      }
    }
  }
  if(!far){
    // Downward skirts cover the height differences between adjacent LOD steps.
    let skirt=0
    for(let e=0;e<4;e++){
      if(!edges[e])continue
      const start=count+skirt++*width
      const reach=boundary?.[e],drop=skirtDrop(h,e)
      let prev=0
      for(let i=0;i<=nx;i++){
        const j=[i,nx+i*width,count-i-1,(nx-i)*width][e]
        const a=start+i,down=drop[(e<2?i:nx-i)*step]
        skirtDepth=Math.max(skirtDepth,down)
        pos[3*a]=pos[3*j];pos[3*a+1]=pos[3*j+1]-down;pos[3*a+2]=pos[3*j+2]
        // Join the 1/2/4 m edge to the actual coarse profile. A downward
        // skirt alone leaves a slit when that profile is above the detail.
        if(reach!=null){
          pos[3*a]+=[0,reach,0,-reach][e]
          pos[3*a+2]+=[-reach,0,reach,0][e]
          const span=coarseStep/step,offset=i%span
          const delta=[1,width,-1,-width][e]
          const first=j-offset*delta
          pos[3*a+1]=offset?T.MathUtils.lerp(pos[3*first+1],pos[3*(first+span*delta)+1],offset/span):pos[3*j+1]
        }
        norm[3*a+1]=1
        if(!cached&&i){
          faces[p++]=prev;faces[p++]=j;faces[p++]=a;faces[p++]=a;faces[p++]=a-1;faces[p++]=prev
        }
        prev=j
      }
    }
  }
  if(!cached)indices.set(key,faces)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('normal',new T.BufferAttribute(norm,3))
  g.setIndex(new T.BufferAttribute(faces,1))
  // We already visited every height. Avoid two more vertex scans per patch.
  const centre=new T.Vector3(tile.x+(col+nx*.5)*step,(hi+lo)*.005-skirtDepth*.5,tile.z+(row+nz*.5)*step)
  g.boundingSphere=new T.Sphere(centre,Math.hypot(nx*step,nz*step,(hi-lo)*.01+skirtDepth)*.5+.001+(boundary?.includes(transition)?transition:0))
  return g
}

export function terrainKit(meta:Bounds,far:FarGround,weather:{u:SkyUniforms&{grains:T.IUniform<T.Texture>}},cut?:(x:number,z:number,size:number,tile?:HeightField)=>string,farCut:string|((x:number,z:number,size:number)=>string)='',
  nearFragment?:(x:number,z:number,size:number)=>string,rockTier:()=>number=()=>1,
  /** Told of distant ground some time before its cuts are asked for. */
  survey?:(x:number,z:number,size:number)=>void,finishSurvey?:(x:number,z:number,size:number)=>Work<void>){
  const [x,z,x1,z1]=meta.bounds
  const cells=meta.cells&&namesOf(meta.cells)
  const {step}=far,nx=far.columns-1,nz=far.rows-1
  const shared={...weather.u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)}
  const ground=createGround(shared)
  const skins=new WeakMap<T.Material,OwnSkin>()
  // Tiles without rock share one empty texel.
  const noRock:RockSkin={map:rockMap(new Uint8Array(2),1),at:new T.Vector3()}
  function dispose(material:GroundMaterial,map:T.Texture,cuts:string){
    material.userData.cuts=cuts
    material.addEventListener('dispose',()=>map.dispose())
    material.userData.dispose=()=>material.dispose()
  }
  function surface(tile:SurfaceTile,land:T.Texture,skin:RockSkin,cuts:string,rest:string,relief=false){
    const edges=relief?null:edgePicture(tile)
    const material=ground.near(land,new T.Vector3(tile.x,tile.z,tile.factor),skin,edges,relief)
    material.maskNode=ground.mask(rest)
    // Keep the few ordinary ground programs with the city. A station opening
    // writes tile-specific shader code and must still go with its tile.
    if(!material.maskNode)shareShaders(material,distantMaterial(''))
    if(!relief)dispose(material,land,cuts)
    if(edges)material.addEventListener('dispose',()=>edges.dispose())
    return material
  }
  const maskW=(x1-x)/SIZE,maskH=(z1-z)/SIZE
  const maskData=new Uint8Array(maskW*maskH)
  const mask=arrayTexture(maskData,maskW,maskH)
  // A single continuous mesh defeats frustum culling for the 8 km extent.
  // Partition it on identical grid corners, excluding entirely submerged slabs.
  const distant=new T.Group()
  markStaticLayer(distant)
  const horizonMap=arrayTexture(far.picture,far.wrap,far.wrap)
  const distantGround=ground.far(mask,vec2(x1-x,z1-z),far.shift,far.wrap)
  const materials=new Map<string,GroundMaterial>()
  // All distant ground shares a shader, except where an opening needs one of its own.
  function distantMaterial(cuts:string){
    let material=materials.get(cuts)
    if(!material){
      material=distantGround(horizonMap,new T.Vector3(x,z,1))
      material.maskNode=ground.mask(cuts)
      dispose(material,horizonMap,cuts)
      materials.set(cuts,material)
    }
    return material
  }
  const sheetOf=(g:T.BufferGeometry)=>({position:g.attributes.position.array,normal:g.attributes.normal.array,index:g.index!.array}) as Sheet
  function use(g:T.BufferGeometry,{position,normal,index}:Sheet){
    g.setAttribute('position',new T.BufferAttribute(position,3))
    g.setAttribute('normal',new T.BufferAttribute(normal,3))
    g.setIndex(new T.BufferAttribute(index,1))
  }
  function areaOf(g:T.BufferGeometry):Box{
    const {min,max}=g.boundingBox??(g.computeBoundingBox(),g.boundingBox!)
    return [min.x,min.z,max.x,max.z]
  }
  /** Leaves out the triangles in the openings. Returns the text of those that only a shader can read. */
  function* open(g:T.BufferGeometry,cuts:string):Work<string>{
    if(!cuts.trim())return ''
    yield
    const {solids,rest}=yield* readHoles(cuts,areaOf(g)),sheet=sheetOf(g),cut=yield* carve(sheet,solids)
    if(cut!==sheet)use(g,cut)
    return rest
  }
  distant.name='Maa • far'
  const stride=72,patches:Patch[]=[]
  const across=Math.ceil(nx/stride),down=Math.ceil(nz/stride)
  const laid=new Uint8Array(across*down),coverage=arrayTexture(laid,across,down)
  for(let row=0;row<nz;row+=stride)for(let col=0;col<nx;col+=stride){
    const dx=Math.min(nx-col,stride),dz=Math.min(nz-row,stride)
    patches.push({origin:[x+(col+dx*.5)*step,z+(row+dz*.5)*step],col,row,dx,dz,mesh:null,away:0})
  }
  // The coarse grid spans omitted and inactive detail cells too. Only its
  // outside perimeter needs a fade, including corners crossed by whole roofs.
  function patchGeometry(sample:HeightField,dx:number,dz:number){
    const left=Number(sample.x===x),right=Number(sample.x+dx*step===x1)
    const top=Number(sample.z===z),bottom=Number(sample.z+dz*step===z1)
    if(!(left||right||top||bottom))return geometry(sample,step,dx,dz,true)
    const w=dx+left+right,h=dz+top+bottom
    const heights=new Int16Array((w+1)*(h+1))
    for(let j=0;j<=h;j++){
      const row=Math.min(dz,Math.max(0,j-top))*(dx+1)
      for(let i=0;i<=w;i++)heights[j*(w+1)+i]=sample.h[row+Math.min(dx,Math.max(0,i-left))]
    }
    const grid={x:sample.x-left*step,z:sample.z-top*step,h:heights}
    const g=geometry(grid,step,w,h,true)
    const p=g.attributes.position
    for(let j=0;j<=h;j++){
      if(left)p.setX(j*(w+1),x-perimeterReach)
      if(right)p.setX(j*(w+1)+w,x1+perimeterReach)
    }
    for(let i=0;i<=w;i++){
      if(top)p.setZ(i,z-perimeterReach)
      if(bottom)p.setZ(h*(w+1)+i,z1+perimeterReach)
    }
    g.computeBoundingSphere()
    return g
  }
  function* lay({col,row,dx,dz}:Patch,h:HeightField['h']):Work<Laid|null>{
    if(!h.some(t=>t>=18))return null
    const sample={x:x+col*step,z:z+row*step,h}
    if(finishSurvey)yield* finishSurvey(sample.x,sample.z,step*Math.max(dx,dz))
    const cuts=typeof farCut==='string'?farCut:farCut(sample.x,sample.z,step*Math.max(dx,dz))
    yield
    const shape=patchGeometry(sample,dx,dz)
    return {shape,cuts,rest:yield* open(shape,cuts)}
  }
  const laying=new Set<Patch>()
  /** How far distant ground is drawn, how many squares of it had arrived then, and whether some was laid too late. */
  let reach=0,seen=0,late=false
  /** Lays distant ground that is about to come into reach, for some milliseconds. Says whether there was any. */
  function prepare(ms:number){
    const until=performance.now()+ms
    let any=false
    for(const patch of [...laying].sort((a,b)=>a.away-b.away))for(;;){
      if(any&&performance.now()>=until)return true
      any=true
      const {done,value}=patch.laying!.next()
      if(done){
        patch.laid=value
        laying.delete(patch)
        if(patch.away<(reach+48)**2)late=true
        break
      }
    }
    return any
  }
  // Expand only nearby patches, with a margin on either side of the original cutoff.
  /** Returns how many patches had to be laid at once, because nobody had come near them before. Without `hurry` none are. */
  function cull(cx:number,cz:number,radius:number,hurry:boolean|'ahead'=true){
    const limit=reach=radius+410
    let hurried=0
    if(hurry)far.want(cx,cz,limit+AHEAD+stride*step)
    if(seen!==far.arrivals)horizonMap.needsUpdate=true
    seen=far.arrivals
    late=false
    let changed=false
    for(const patch of patches){
      const {origin,col,row,dx,dz}=patch
      const d2=patch.away=(origin[0]-cx)**2+(origin[1]-cz)**2
      if(patch.mesh&&d2>(limit+192)**2){
        patch.mesh.removeFromParent()
        patch.mesh.geometry.dispose()
        patch.mesh=null
        patch.whole=undefined
      }
      if(survey&&!patch.surveyed&&d2<(limit+SURVEY)**2){
        patch.surveyed=true
        survey(x+col*step,z+row*step,step*Math.max(dx,dz))
      }
      if(patch.laid===undefined&&!patch.mesh&&d2<(limit+AHEAD)**2){
        if(!patch.laying){
          const h=far.patch(col,row,dx,dz)
          if(!h)continue
          patch.laying=lay(patch,h)
        }
        laying.add(patch)
      }else if(patch.laying&&d2>(limit+AHEAD+100)**2)forget(patch)
      if(!patch.mesh&&patch.laid!==null&&d2<(limit+48)**2){
        if(!patch.laid){
          // Under cover, request the same patches but let prepare() lay them in slices.
          if(hurry!==true)continue
          // After a jump the ground cannot wait.
          hurried++
          const started=performance.now()
          patch.laid=complete(patch.laying!)
          if(cx>-8700&&(cz===-1200||cz===-4800)&&radius===1000)console.log('hurried',cx,cz,origin,Math.sqrt(d2),'visible',d2<limit**2,'cost',performance.now()-started,'cuts',patch.laid?.cuts.length)
          laying.delete(patch)
          if(!patch.laid)continue
        }
        const {shape,cuts,rest}=patch.laid
        patch.laid=patch.laying=undefined
        const mesh=patch.mesh=new T.Mesh(shape,distantMaterial(rest))
        mesh.userData.cuts=cuts
        mesh.renderOrder=10
        mesh.userData.origin=origin
        clear(patch)
        distant.add(mesh)
        freezeStaticSubtree(mesh)
      }
      if(patch.mesh)patch.mesh.visible=d2<limit**2
      const index=row/stride*across+col/stride,value=patch.mesh?.visible?255:0
      if(laid[index]!==value){laid[index]=value;changed=true}
    }
    if(changed)coverage.needsUpdate=true
    return hurried
  }
  /** Leaves out the triangles that lie below a near tile. The shader throws their pixels away, but a card works out all the light of a pixel first. In a street
   * full of lamps, ground that nobody sees took a third of the whole picture. */
  function clear(patch:Patch){
    const {mesh,col,row,dx,dz}=patch,g=mesh?.geometry,index=g?.index
    if(!g||!index)return
    const near=(a:number,b:number)=>{
      const i=Math.floor((a-x)/SIZE),k=Math.floor((b-z)/SIZE)
      return i>=0&&k>=0&&i<maskW&&k<maskH&&maskData[i+k*maskW]>0
    }
    let any=!!patch.whole
    for(let k=row*step;!any&&k<(row+dz)*step;k+=SIZE)for(let i=col*step;!any&&i<(col+dx)*step;i+=SIZE)any=near(x+i,z+k)
    if(!any)return
    // The list may belong to other patches too.
    const whole=patch.whole??=index.array as Faces,own=index.array===whole?whole.slice():index.array,p=g.attributes.position.array
    for(let f=0;f<whole.length;f+=3){
      const a=3*whole[f],b=3*whole[f+1],c=3*whole[f+2],out=near((p[a]+p[b]+p[c])/3,(p[a+2]+p[b+2]+p[c+2])/3)
      own[f]=whole[f]
      own[f+1]=out?whole[f]:whole[f+1]
      own[f+2]=out?whole[f]:whole[f+2]
    }
    index.array=own
    index.needsUpdate=true
  }
  /** Whether distant ground has arrived that `cull` has not seen. */
  const arrived=()=>late||far.arrivals!==seen
  /** Drops what was prepared on a way that was not taken. */
  function forget(patch:Patch){
    laying.delete(patch)
    patch.laid?.shape.dispose()
    patch.laid=patch.laying=undefined
  }
  function* nearGeometry(tile:NearTile,level:TerrainLevel):Work<T.BufferGeometry>{
    const nearStep=[1,2,4][level]
    const span=SIZE/nearStep
    const i=tile.x/SIZE,k=tile.z/SIZE
    // Keep interior shorelines at the surveyed edge. Outside the survey
    // spread the height difference over a short strip rather than a cliff.
    function reach(outer:boolean,a:number,b:number){
      if(outer)return transition
      return cells&&!cells.has(a+'_'+b)?0:null
    }
    const boundary=[reach(tile.z===z,i,k-1),reach(tile.x+SIZE===x1,i+1,k),
      reach(tile.z+SIZE===z1,i,k+1),reach(tile.x===x,i-1,k)]
    const g=geometry(tile,nearStep,span,span,false,0,0,boundary,step)
    yield
    const walls=walled(tile,nearStep),index=g.index!.array
    yield
    const faces=yield* levelled({position:g.attributes.position.array as Float32Array,normal:g.attributes.normal.array,side:span+1},walls)
    // The skirts stay as they are.
    for(let i=6*span*span;i<index.length;i++)faces.push(index[i])
    const all=refine(tile,nearStep,walls,g,faces)
    yield
    trim(g,all)
    yield
    return g
  }
  const opened=new WeakMap<object,Opened>()
  const cutsOf=(tile:HeightField,opening=cut?.(tile.x,tile.z,SIZE,tile))=>(opening??'')+(nearFragment?.(tile.x,tile.z,SIZE)??'')
  /** Cuts the openings of a near tile, once its heights are final. `create` does it at once where nobody did it before. */
  function* cutTile(tile:NearTile):Work<Opened>{
    const opening=cut?.(tile.x,tile.z,SIZE,tile)??''
    const cuts=cutsOf(tile,opening),forced=!!(opening||tile.fineTerrain)
    const made:Opened={cuts,forced,rest:'',holes:[],levels:[]}
    if(cuts.trim()){
      yield
      // Coarser triangles can cross the track beyond the retaining wall.
      for(const level of forced?[0] as const:[0,1,2] as const){
        const g=yield* nearGeometry(tile,level),sheet=sheetOf(g)
        yield
        if(!level)Object.assign(made,yield* nearHoles(cuts,areaOf(g)))
        const cut=yield* carve(sheet,made.holes)
        if(cut!==sheet){
          const shape=new T.BufferGeometry()
          use(shape,cut)
          made.levels[level]={shape,sphere:g.boundingSphere!}
        }
      }
    }
    opened.set(tile,made)
    return made
  }
  function* nearHoles(cuts:string,area:Box):Work<Pick<Opened,'holes'|'rest'>>{
    const {solids,rest}=yield* readHoles(cuts,area)
    return {holes:solids,rest}
  }
  /** The ground of a near tile before `create` needs it, unless its openings are cut and it is ready. */
  function* shape(tile:NearTile,level:TerrainLevel):Work<T.BufferGeometry|undefined>{
    const {forced,levels}=opened.get(tile)??(yield* cutTile(tile)),drawn=forced?0:level
    return levels[drawn]?undefined:yield* nearGeometry(tile,drawn)
  }
  // Compute a 1 m resolution nearby surface, relaxing to 2 or 4 m farther out.
  function create(tile:NearTile,level:TerrainLevel,retained?:TerrainMesh['material'],made?:T.BufferGeometry){
    // A fragment-only finish on an existing shaft must not force a new
    // mesh LOD or alter any shared Ground heights around it.
    const bed=tile.bedrock,{cuts,forced,rest,holes,levels}=opened.get(tile)??complete(cutTile(tile))
    let material=retained
    if(!material){
      const land=arrayTexture(tile.ground,tile.dim,tile.height||tile.dim)
      let skin=noRock
      if(bed){
        skin={map:rockMap(bed.map,193),at:new T.Vector3(tile.x,tile.z,1)}
      }
      material=surface(tile,land,skin,cuts,rest)
      if(bed){
        const finishes:OwnSkin['finishes']=new Map()
        skins.set(material,{...skin,ground:land,finishes})
        material.addEventListener('dispose',()=>{
          skin.map.dispose()
          for(const finish of finishes.values())finish.dispose()
        })
      }
    }
    if(forced)level=0
    // Every mesh gets buffers of its own, because the old one of a tile is dropped after the new one is made.
    const open=levels[level],laid=open?new T.BufferGeometry():made??complete(nearGeometry(tile,level))
    if(open){
      use(laid,sheetOf(open.shape))
      // Only the shape that is drawn keeps the numbers, so that they can rest.
      open.shape=laid
      laid.boundingSphere=open.sphere.clone()
    }
    const field=new T.Mesh(laid,material)
    field.receiveShadow=true
    field.name='maa '+tile.key
    // Broken faces and boulders near the camera, in the ground's own finish.
    const tier=shared.rcRockTier.value=rockTier(),own=skins.get(material)
    const bank=tier>=2&&!cuts.trim()?waterline(tile,shared.snow,shared.autumn):null
    const reliefs:TerrainMesh[]=[]
    if(bed&&own&&(level<2||bank?.stones.length||bed.backs)&&(tier>0||bed.boulders.length)){
      const boulders=level===2?bank?.stones??[]:bank?.stones.length?[...bed.boulders,...bank.stones]:bed.boulders
      const sphere=field.geometry.boundingSphere,steep=facets(tile,{map:bed.map,boulders},level===0&&tier>0,[4,4,7,10][tier],material,sphere)
      const smooth=bed.backs?facets(tile,{map:bed.map,boulders:[],backs:bed.backs},false,2,material,sphere):null
      for(const relief of [steep,smooth])if(relief){
        // Rocks take their shape in the shader, so there their holes have to be too.
        const text=holes.length&&beside(relief.geometry.attributes.rockCell.array,holes)?cuts:rest
        // They keep their finish at every level of the tile, as the ground does. A shader goes with its material,
        // and beside a station opening no other tile has the same one.
        let finish=own.finishes.get(text)
        if(!finish)own.finishes.set(text,finish=surface(tile,own.ground,own,cuts,text,true))
        relief.material=finish
        field.add(relief)
        reliefs.push(relief)
      }
    }
    if(bank?.reeds)field.add(bank.reeds)
    field.userData.dispose=(keepMaterial?:boolean)=>{
      bank?.reeds?.geometry.dispose()
      bank?.reeds?.material.dispose()
      field.geometry.dispose()
      for(const relief of reliefs)relief.geometry.dispose()
      if(!keepMaterial)material.userData.dispose()
    }
    return field
  }
  function mark(tile:Pick<Tile,'i'|'k'>,value:boolean){
    const i=tile.i-x/SIZE,k=tile.k-z/SIZE
    maskData[i+k*maskW]=value?255:0
    mask.needsUpdate=true
    const at=(n:number)=>Math.floor(n*SIZE/step/stride),patch=patches[at(i)+at(k)*across]
    if(patch)clear(patch)
  }
  const gone=new WeakMap<object,(x:number,y:number,z:number)=>boolean>()
  /** Has a station taken the ground of this tile away here? Whatever grows or lies on it goes too. */
  function removed(tile:SurfaceTile&HeightField){
    let at=gone.get(tile)
    if(!at){
      const row=tile.dim
      gone.set(tile,at=openingAt(opened.get(tile)?.cuts??cutsOf(tile),{rcOrigin:[tile.x,tile.z,tile.factor],rcLand:(a,b)=>tile.ground[b*row+a]}))
    }
    return at
  }
  const opening=(x:number,z:number)=>cut?.(x,z,SIZE)??''
  /** All that opens the near ground of a tile. */
  const texts=(x:number,z:number)=>opening(x,z)+(nearFragment?.(x,z,SIZE)??'')
  // The only part of a station opening that needs a new program is what
  // could not be cut from the mesh. Survey it without loading any tiles.
  function* entrances(at:{x:number;z:number},reach:number,offer:(mesh:TerrainMesh)=>void):Work{
    const seen=new Set<string>()
    for(let i=Math.floor((at.x-reach)/SIZE);i<=Math.floor((at.x+reach)/SIZE);i++){
      for(let j=Math.floor((at.z-reach)/SIZE);j<=Math.floor((at.z+reach)/SIZE);j++){
        if(cellDistance(at.x,at.z,i,j)>reach)continue
        yield
        const x=i*SIZE,z=j*SIZE,cuts=texts(x,z)
        if(!cuts.trim())continue
        const {rest}=yield* readHoles(cuts,[x,z,x+SIZE,z+SIZE])
        if(!rest||seen.has(rest))continue
        seen.add(rest)
        // The layout of a street tile, with just one texel of each picture.
        const land=arrayTexture(new Uint8Array(1),1,1),edges=arrayTexture(new Uint8Array(4),1,1,T.RGBAFormat)
        const material=ground.near(land,new T.Vector3(x,z,1),noRock,edges,false)
        material.maskNode=ground.mask(rest)
        material.addEventListener('dispose',()=>{land.dispose();edges.dispose()})
        const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material)
        mesh.geometry.deleteAttribute('uv')
        mesh.receiveShadow=true
        mesh.name='maa '+i+'_'+j+' ahead'
        offer(mesh)
        yield
      }
    }
  }
  return {entrances,distant,coverage,horizonMap,patchSize:stride*step,create,shape,cutTile,mark,shared,cull,arrived,ready:()=>far.ready(),prepare,opening,removed,texts}
}
