import * as T from 'three'
import {localSurface,type Tile} from '../ground/spatial.js'
import {rockAt} from '../ground/rock/field.js'
import type {Season} from './atlas.js'

export const CELL=12
const TUFT=6,REACH=46,DENSITY=120
// Paving is looked up at points this far apart. Grass keeps at least as far away from it.
const PAVED=.5
/** The floor that people walk on at a place, on the level nearest to a height. */
export type Walked=(x:number,z:number,y:number)=>{y:number,id?:number|string}|null
type Uniforms=Record<string,T.IUniform<unknown>>
interface Track {points:readonly (readonly number[])[]}
const isTrack=(value:unknown):value is Track=>typeof value==='object'&&value!==null&&'points' in value&&Array.isArray(value.points)
interface Cell {mesh:T.Mesh<T.InstancedBufferGeometry>|null;x:number;z:number;count:number}

// Blade height in metres and share of the full density for each ground identity.
const growth:Record<number,readonly [height:number,share:number]>={
  0:[.21,.62],1:[.135,1],2:[.27,.42],3:[.17,.95]
}
const tints=`
  uniform sampler2D grains,rcTint;
  uniform float t,wind,autumn,snow,rain;
  float grain(vec2 p){return textureLod(grains,p/256.,0.).x;}
`

/** Places the tufts of one cell. Tracks nearby come as pairs of points. */
export function sow(tile:Tile,i:number,k:number,near:readonly number[],walked:Walked){
  const x=i*CELL,z=k*CELL,total=CELL*CELL*DENSITY,root=new Float32Array(total*4),kind=new Float32Array(total*2)
  const side=CELL/PAVED+3,known=new Uint8Array(side*side)
  /** Whether something is laid over the ground at one point of the grid, which begins one step outside the cell. */
  function covered(a:number,b:number){
    const n=b*side+a
    if(!known[n]){
      const at=localSurface(tile,x+(a-1)*PAVED,z+(b-1)*PAVED),floor=walked(at.x,at.z,at.y),over=floor?floor.y-at.y:NaN
      known[n]=over>-.02&&over<1&&(over>.02||floor?.id!==at.id)?2:1
    }
    return known[n]===2
  }
  function paved(px:number,pz:number){
    const a=Math.floor((px-x)/PAVED),b=Math.floor((pz-z)/PAVED)
    for(let i=a;i<a+4;i++)for(let k=b;k<b+4;k++)if(covered(i,k))return true
    return false
  }
  let seed=Math.imul(i,73856093)^Math.imul(k,19349663)|1,n=0,low=Infinity,high=-Infinity
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  for(let j=0;j<total;j++){
    const px=x+random()*CELL,pz=z+random()*CELL,chance=random(),pick=random()
    const at=localSurface(tile,px,pz),type=growth[at.id]
    if(!type||chance>type[1]||at.blocked||rockAt(tile,px,pz)>.35)continue
    // Keep off kerbs, where the drawn edge is smoother than these samples.
    if(!growth[localSurface(tile,px+.3,pz).id]||!growth[localSurface(tile,px-.3,pz).id]||
       !growth[localSurface(tile,px,pz+.3).id]||!growth[localSurface(tile,px,pz-.3).id])continue
    let tall=type[0],rail=false
    for(let s=0;s<near.length;s+=4){
      const ax=near[s],az=near[s+1],dx=near[s+2]-ax,dz=near[s+3]-az,l2=dx*dx+dz*dz||1
      const along=((px-ax)*dx+(pz-az)*dz)/l2
      if(along<-.1||along>1.1)continue
      const off=Math.abs((px-ax)*dz-(pz-az)*dx)/Math.sqrt(l2)
      if(off<1.7)tall=Math.min(tall,.075)
      if(Math.abs(off-.53)<.2){rail=true;break}
    }
    if(rail||paved(px,pz))continue
    root.set([px,at.y,pz,pick],n*4)
    kind[n*2]=tall;kind[n*2+1]=at.id
    low=Math.min(low,at.y);high=Math.max(high,at.y)
    n++
  }
  return {n,root,kind,low,high}
}

// Short grass around the eye on Ultra. Every blade stands on the compiled
// ground, but not where a platform or other paving is drawn over it. Cells are
// filled a few at a time as the eye moves and take their colour from the same
// swatches and noise as the turf below them.
export function createBlades(shared:Uniforms,routes:Record<string,unknown>,opening:(x:number,z:number)=>string,walked:Walked){
  const group=new T.Group()
  group.name='grass blades'
  const cells=new Map<string,Cell>()
  // Side, height and strand number for every vertex of one tuft.
  const outline=[-1,0, 1,0, -.86,.36, .86,.36, -.55,.72, .55,.72, 0,1]
  const shape=new Float32Array(TUFT*21),index:number[]=[]
  for(let i=0;i<TUFT;i++){
    for(let j=0;j<7;j++)shape.set([outline[2*j],outline[2*j+1],i],i*21+j*3)
    index.push(...[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6].map(v=>v+i*7))
  }
  const materials=new Map<string,T.MeshLambertMaterial>()
  const pixel={value:.001}
  let rails:Map<string,number[]>|undefined

  function material(cut:string){
    let mat=materials.get(cut)
    if(mat)return mat
    mat=new T.MeshLambertMaterial({side:T.DoubleSide})
    mat.customProgramCacheKey=()=>'grass-blades-2'+cut
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,shared,{bladePixel:pixel})
      shader.vertexShader=`
        attribute vec4 root; attribute vec2 kind;
        varying vec3 worldPos; varying vec4 bladeColour;
        uniform float bladePixel;
      `+tints+shader.vertexShader.replace('#include <beginnormal_vertex>',`
        float strand=position.z,own=fract(root.w*13.7+strand*.618);
        float pick=fract(own*7.31),turnBy=own*39.7;
        vec2 across=vec2(cos(turnBy),sin(turnBy));
        float level=.42*(1.-.8*smoothstep(5.,24.,distance(root.xyz,cameraPosition)));
        vec3 objectNormal=normalize(vec3(-across.y*level,1.,across.x*level));
      `).replace('#include <begin_vertex>',`
        vec3 foot=root.xyz;
        float away=distance(foot,cameraPosition);
        foot.xz+=strand*.024*vec2(cos(strand*2.4+root.w*50.),sin(strand*2.4+root.w*50.));
        // Lose the outer strands of a tuft first.
        float last=strand<.5?1.e4:strand<2.5?26.:13.;
        float spare=1.-smoothstep(last*.62,last,away+pick*2.);
        float keep=1.-smoothstep(${REACH*.42},${REACH-4}.,away+pick*9.);
        float tall=kind.x*(.45+.75*fract(own*3.17))*(.62+.95*smoothstep(.3,.72,grain(foot.xz*1.7)*.6+grain(foot.xz*.43)*.4))*keep*spare;
        float up=position.y;
        // A blade never gets thinner than its pixel. Far rows stay calm.
        float breadth=max(.0045+.0045*pick,away*bladePixel*.7)*step(.001,keep*spare);
        vec2 gust=vec2(t*1.15*max(.3,wind),t*.42);
        float sway=(grain(foot.xz*.55-gust*1.9)-.5)*1.3+(grain(foot.xz*2.6-gust*4.6)-.5)*.6;
        vec2 lean=vec2(-across.y,across.x)*(.18+.5*fract(own*11.3))+vec2(.85,.5)*sway*wind*1.25;
        float bend=up*up;
        vec3 transformed=foot+vec3(across.x*position.x*breadth+lean.x*bend*tall,up*tall*(1.-.22*bend)-.012,across.y*position.x*breadth+lean.y*bend*tall);
        worldPos=transformed;
        vec2 p=foot.xz;
        vec3 base=texture2D(rcTint,vec2((kind.y+.5)/32.,.5)).rgb;
        float patina=grain(p*.293),scatter=grain(p*.049),m=grain(p*.71);
        float stain=scatter*.5+patina*.5;
        base=kind.y<.5?base*mix(vec3(.77,.90,.68),vec3(1.08,1.11,.84),stain):
          mix(base*vec3(.77,.84,.71),base*vec3(1.33,1.15,.88),stain)*mix(.80,1.17,m);
        float dry=smoothstep(.35,.76,m*.48+patina*.32+mix(pick,.5,smoothstep(6.,20.,away))*.20);
        base*=mix(vec3(.80,.95,.92),vec3(1.12,1.04,.80),dry);
        // Some straw, and fresher tips.
        base=mix(base,vec3(.36,.31,.15),step(.93,fract(own*23.9))*.55*(1.-smoothstep(6.,20.,away)));
        base=mix(base,base*vec3(1.55,.88,.68),autumn);
        float tip=smoothstep(0.,1.,up);
        // Far blades are finer than a pixel. Bring them to one shade so
        // they do not sparkle as the tram moves.
        float calm=smoothstep(5.,24.,away);
        float shade=mix(mix(.42,1.45,tip)*(.80+.42*fract(own*17.7)),1.02,calm*.85);
        bladeColour=vec4(base*shade*(1.-.18*rain),tip);
      `)
      shader.fragmentShader='varying vec3 worldPos; varying vec4 bladeColour; uniform vec3 sunDir;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',cut+'diffuseColor.rgb=bladeColour.rgb;')
          // Both faces of a leaf see the same light, and thin leaves glow
          // when the sun is behind them.
          .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal),nonPerturbedNormal=normal;')
          .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
            float behind=max(0.,dot(normalize(worldPos-cameraPosition),sunDir));
            reflectedLight.directDiffuse*=1.+bladeColour.w*vec3(1.1,1.25,.45)*behind*behind*1.5;`)
    }
    materials.set(cut,mat)
    return mat
  }

  // Track centres in coarse buckets. Mown turf stays below the railheads.
  function tracks(){
    const map=new Map<string,number[]>()
    for(const {points} of Object.values(routes).filter(isTrack))for(let i=0;i+1<points.length;i++){
      const [x,,z]=points[i],[u,,w]=points[i+1]
      const key=Math.floor(x/CELL)+'_'+Math.floor(z/CELL)
      const row=map.get(key)
      if(row)row.push(x,z,u,w)
      else map.set(key,[x,z,u,w])
    }
    return map
  }

  function fill(i:number,k:number,tile:Tile):Cell{
    const x=i*CELL,z=k*CELL,cell:Cell={mesh:null,x:x+CELL/2,z:z+CELL/2,count:0}
    // Skip paved cells before placing anything.
    let green=false
    for(let a=.5;a<CELL&&!green;a+=1)for(let b=.5;b<CELL;b+=1)if(growth[localSurface(tile,x+a,z+b).id]){green=true;break}
    if(!green)return cell
    rails??=tracks()
    const near:number[]=[]
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.push(...rails.get((i+a)+'_'+(k+b))??[])
    const {n,root,kind,low,high}=sow(tile,i,k,near,walked)
    if(!n)return cell
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(shape,3))
    // The shader makes its own normals. Without this attribute Three shades flat.
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(shape.length),3))
    g.setIndex(index)
    g.setAttribute('root',new T.InstancedBufferAttribute(root.slice(0,n*4),4))
    g.setAttribute('kind',new T.InstancedBufferAttribute(kind.slice(0,n*2),2))
    g.instanceCount=n
    g.boundingSphere=new T.Sphere(new T.Vector3(cell.x,(low+high)/2,cell.z),CELL*.75+(high-low)/2)
    const mesh=new T.Mesh(g,material(opening(tile.x,tile.z)))
    mesh.receiveShadow=true
    mesh.matrixAutoUpdate=false
    cell.mesh=mesh
    cell.count=n
    group.add(mesh)
    return cell
  }
  function drop(key:string,cell:Cell){
    cell.mesh?.removeFromParent()
    cell.mesh?.geometry.dispose()
    cells.delete(key)
  }
  function clear(){for(const [key,cell] of cells)drop(key,cell)}

  function update(camera:T.Camera,active:ReadonlyMap<string,{tile:Tile}>,on:boolean,season?:Season){
    group.visible=on&&season!=='winter'
    if(!group.visible){if(cells.size)clear();return}
    const eye=camera.position
    pixel.value=2/(camera.projectionMatrix.elements[5]*Math.max(1,innerHeight*devicePixelRatio))
    const ci=Math.floor(eye.x/CELL),ck=Math.floor(eye.z/CELL),n=Math.ceil(REACH/CELL)
    const wanted:[number,number,number][]=[]
    for(let i=ci-n;i<=ci+n;i++)for(let k=ck-n;k<=ck+n;k++){
      const d=Math.hypot(Math.max(0,Math.abs((i+.5)*CELL-eye.x)-CELL/2),Math.max(0,Math.abs((k+.5)*CELL-eye.z)-CELL/2))
      const cell=cells.get(i+'_'+k)
      if(d<REACH&&!cell)wanted.push([d,i,k])
    }
    wanted.sort((a,b)=>a[0]-b[0])
    let budget=cells.size?2:Infinity
    for(const [,i,k] of wanted){
      if(budget<=0)break
      const tile=active.get(Math.floor((i+.5)*CELL/192)+'_'+Math.floor((k+.5)*CELL/192))?.tile
      if(!tile)continue
      const cell=fill(i,k,tile)
      cells.set(i+'_'+k,cell)
      if(cell.mesh)budget--
    }
    for(const [key,cell] of cells){
      const d=Math.hypot(cell.x-eye.x,cell.z-eye.z)
      if(d>REACH+CELL*1.6){drop(key,cell);continue}
      if(cell.mesh){
        cell.mesh.visible=d<REACH+CELL*.75
        // Blades are in random order, so a prefix is an even thinning.
        const edge=d-CELL*.75
        cell.mesh.geometry.setDrawRange(0,15*(edge<13?TUFT:edge<26?3:1))
        cell.mesh.geometry.instanceCount=Math.ceil(cell.count*(1-.72*T.MathUtils.smoothstep(d,8,REACH)))
      }
    }
  }
  function dispose(){
    clear()
    for(const mat of materials.values())mat.dispose()
  }
  return {group,update,dispose}
}
