import * as T from 'three'
import {complete,type Work} from '../../../core/works.js'
import {MeshBasicNodeMaterial,MeshLambertNodeMaterial,type Node,type UniformNode} from 'three/webgpu'
import {Fn,abs,cameraPosition,clamp,dot,float,floor,fract,fwidth,instanceColor,length,max,min,mix,mod,positionGeometry,positionLocal,pow,referenceAttribute,sign,sin,
  smoothstep,step,uv,varyingProperty,vec3,vec4} from 'three/tsl'
import {number,steady} from '../../../render/gpu/nodes.js'
import {dress as dressed} from '../../../render/dress.js'
import {layout,slice,inside,type Residence,type ResidenceKind} from './layout.js'
import {resolveFacadeSpec} from './districts.js'
import {sashFlag} from '../stone/survey.js'
import {decorateWalls,eaves,surrounds} from './trim.js'
import {registerFacts} from './typology.js'
import {finite,record} from '../../../core/rc.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {dress,neighbours,outlines,skylineRows,type Extrusion} from './dress.js'
import {ringArea} from '../solid/outline.js'
import {frame,clearance,type Instance} from './place.js'
import {decorateBlock,decorateHall} from './block.js'
import {decorateShed,flatEdge} from './shed.js'
import {ordinary} from '../index.js'
import {drained,rainPipes,type Tubes} from './pipes.js'
import {entrances} from './entrances.js'
import {hangingBalconies} from './balconies.js'

type Area='meri'|'sompa'|'nihti'|'kruunu'
interface House extends Residence,Building {floors:number;year:number}

const SUPPORTED_KINDS:ReadonlySet<string>=new Set<ResidenceKind>([
  'waterfront','apartment','modern','office','classic','jugend','functional','timber','campus','civic',
])

const plain=(b:Building):b is Building & Extrusion=>
  b.mesh===false&&typeof b.kind==='string'&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&
  (b.register===undefined||registerFacts(b.register))

// Shops, schools and halls lack storeys or a year in the packed city.
const large=(b:Building)=>b.kind!=='timber'&&ringArea(b.rings[0]?.[0]??[])>330

function house(value:Building):value is House {
  const {kind,seed,base,top,mesh,floors,year,rings}=value
  return typeof kind==='string'&&SUPPORTED_KINDS.has(kind)
    &&finite(seed)&&finite(base)&&finite(top)&&finite(floors)&&finite(year)
    &&(mesh===undefined||typeof mesh==='boolean')&&rings.length>0
}


// View-dependent sky tint over the real wall and its lit windows. Encode panel
// count, opening and tint as instance data in the plane's RGB attribute.
function glazing(night:UniformNode<'float',number>){
  const mat=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide})
  mat.forceSinglePass=true
  const code=varyingProperty('vec3','glassCode'),ray=varyingProperty('vec3','glassRay')
  mat.positionNode=Fn(()=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    const eye=cameraPosition.sub(positionLocal).toVar()
    ray.assign(vec3(dot(eye,matrix.mul(vec4(0,0,1,0)).xyz),eye.y,length(eye)))
    // Three would tint the glass with the codes.
    code.assign(instanceColor)
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  mat.colorNode=Fn(()=>{
    const one=float(1),pane=uv(),u=pane.x.mul(code.r).toVar(),aa=max(.001,fwidth(u)).toVar()
    const joint=one.sub(smoothstep(float(.008).sub(aa.mul(.42)),aa.mul(.65).add(.009),abs(fract(u.add(.5)).sub(.5)))).toVar()
    const fres=pow(one.sub(clamp(abs(ray.x).div(ray.z),0,1)),3)
    const horizon=ray.y.negate().div(ray.z).toVar()
    const tower=fract(sin(floor(u.mul(1.6)).add(code.b)).mul(71.4)).mul(.068).add(.055).toVar()
    const sky=smoothstep(tower.sub(.014),tower.add(.019),horizon).toVar(),haze=smoothstep(.03,.54,horizon)
    const blind=step(.73,code.g).mul(smoothstep(code.g.sub(.29),code.g.sub(.28),pane.y)).toVar()
    const light=mix(vec3(.054,.095,.11),mix(vec3(.63,.74,.78),vec3(.20,.39,.56),haze),sky)
      .mul(code.b.mul(.22).add(.77).add(mod(floor(u),2).mul(.06)))
    return vec4(mix(mix(light,vec3(.61,.57,.49),blind),vec3(.107,.135,.14),joint).mul(one.sub(night.mul(.86))),
      min(.91,fres.mul(.36).add(.30).add(sky.mul(.18)).add(joint.mul(.34)).add(blind.mul(.39))))
  })()
  return steady(mat)
}

function district(b:House):Area|undefined{
  if(!['waterfront','apartment','modern'].includes(b.kind)||b.landmark||
    !(b.floors>=4)||b.top-b.base<11||!(b.year>=1970))return
  const [x,z]=b.rings[0][0][0]
  if(x>650&&x<990&&z>-1210&&z<-920&&b.kind==='apartment')return 'meri'
  if(b.sompa&&x>=1780)return 'sompa'
  if(b.year<2010)return
  if(x>1370&&x<1780&&z>-1270&&z<-850)return 'nihti'
  if(x>3800&&x<4530&&z>-180&&z<420)return 'kruunu'
}

function decorate(b:House,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],area:Area){
  const {planes,edges,lantern,levels,step}=layout(b)
  const cx=tile.x+96,cz=tile.z+96
  const meri=area==='meri',nihti=area==='nihti',seed=b.seed%251
  const zinc=0x505c60,ivory=0xdedbd0
  const rail=meri?[0x366893,0xd4a03e,0x537e76,0xb05542][seed%4]:nihti?0x393e42:0x9ca5a6
  const slab=meri?0xc0bcb2:nihti?[0xab9782,0xd5c8b7,0x968c82][seed%3]:ivory
  if(lantern&&seed%3!==1){
    const {x,z,y,dx,dz}=lantern
    const box=frame(solids,x+cx,z+cz,dx,dz)
    box(0,y+.11,0,4,.38,2.52,zinc)
    box(0,y+.65,0,3.8,.74,2.32,0x466271)
    // Shallow folded cap and overhanging ridge on the clerestory.
    for(const side of [-1,1]){
      box(side*1.03,y+1.17,0,2.06,.14,2.63,zinc,-side*.34)
      box(side*.95,y+.998,0,1.9,.405,2.31,0x466271,-side*.29)
    }
    box(0,y+1.36,0,.135,.13,2.69,0x89969a)
    if(near)for(let i=-2;i<=2;i++){
      const h=1.02-Math.abs(i)*.15
      box(i*.93,y+.29+h/2,0,.076,h,2.4,zinc)
    }
  }
  for(const {box,y,w,rise} of eaves(planes.values(),edges,solids,cx,cz))box(0,y+.095,0,w+.03,.26,.24,zinc,rise)
  for(const p of planes.values()){
    if(p.count<3||p.pitch<2.35||p.pitch>4.2)continue
    for(let i=(3-seed%3)%3;i<p.count;i+=3){
      const wide=nihti&&p.count>=6&&i+1<p.count
      const half=wide?p.pitch*.94:p.pitch*.46
      const u=p.lo+(i+(wide?1:.5))*p.pitch
      const y=b.base+step
      const a=slice(p,u-half,y),c=slice(p,u+half,y),m=slice(p,u,y)
      if(!a||!c||!m||Math.hypot(m.x-(a.x+c.x)/2,m.z-(a.z+c.z)/2)>.045)continue
      const w=Math.hypot(c.x-a.x,c.z-a.z)
      const x=cx+m.x,z=cz+m.z
      let dx=(c.x-a.x)/w,dz=(c.z-a.z)/w
      if(inside(b,x-dz*.28,z+dx*.28)){dx=-dx;dz=-dz}
      if(!inside(b,x+dz*.28,z-dx*.28))continue
      const depth=meri?1.26:wide?1.1:1.47
      // Reject re-entrant corners, adjacent wings and protected corridors.
      const grade=clearance(tile,b,x,z,dx,dz,w,depth)
      const top=Math.min(a.top,c.top,m.top)
      const last=Math.min(levels,Math.floor((top-b.base+.08)/step))
      const first=Math.max(meri?2:1,Math.ceil((grade+2.42-b.base)/step))
      if(last<=first)continue
      const box=frame(solids,x,z,dx,dz),glass=frame(panes,x,z,dx,dz)
      const bottom=b.base+step*first,roof=b.base+step*last
      const height=roof-bottom
      for(const side of [-1,1]){
        const edge=side*(w/2-.066)
        const solid=meri||wide
        box(edge,bottom+height/2,solid?depth/2+.015:depth-.09,
          solid?.16:.085,height,solid?depth+.03:.094,solid?slab:zinc)
        if(!solid){
          box(edge,bottom+height/2,.055,.093,height,.11,zinc)
        }
        if(near&&!solid){
          const sideGlass=frame(panes,x+edge*dx,z+edge*dz,-dz,dx)
          sideGlass(depth/2,bottom+height/2,0,depth-.08,height,1,new T.Color(2,0,.5))
        }
      }
      if(near&&wide)for(const side of [-1,1]){
        box(side*w*.247,bottom+height/2,depth-.08,.037,height,.058,zinc)
      }
      if(near&&i<3&&seed%2===0){
        const pipe=-w/2+.22
        box(pipe,bottom+height/2,.088,.105,height,.112,zinc)
        for(let j=first;j<last;j++)box(pipe,b.base+step*j+.43,.079,.14,.065,.158,0x92918a)
      }
      for(let j=first;j<last;j++){
        const level=b.base+step*j
        box(0,level,depth/2+.03,w,.19,depth+.06,slab)
        const solid=meri||area==='kruunu'
        box(0,level+(solid?.59:1.11),depth-.035,w,solid?1:.087,.105,rail)
        const variant=(seed+17*i+31*j+j*j)%23
        glass(0,level+step/2,depth-.104,w-.13,step-.18,1,
          new T.Color(Math.round(w/.85),variant/23,(variant%6)/6))
        if(near){
          box(0,level+.115,depth-.075,w-.11,.064,.125,zinc)
          if(area==='kruunu')for(const side of [-1,1]){
            box(side*(w/2-.066),level+.59,depth/2,.105,1,depth,rail)
          }
          if(solid)box(0,level+1.13,depth-.037,w,.075,.123,ivory)
          if(variant%4===0){
            box(w*.19,level+.32,depth-.4,.85,.46,.39,0x967555)
            box(w*.19,level+.63,depth-.4,.78,.26,.34,0x586849)
          }
        }
      }
      box(0,roof-.045,depth/2+.06,w+.045,.18,depth+.12,zinc)
      if(near&&wide){
        // A deeper terrace canopy with timber soffit under the first slab.
        box(0,bottom-.118,depth*.57,w,.085,depth*1.14,0xb18863)
      }
    }
  }
}

/** The city chooses the amount of trim when each tile is made. */
export function createResidential(fronts?:unknown,city:{readonly mobile?:boolean}={}){
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),pipe=new T.CylinderGeometry(.5,.5,1,8,1,true)
  const surround=surroundGeometry(),trim=joinery()
  const night=number(),glass=glazing(night)
  const finish=dressed(new T.MeshLambertMaterial(),{emissiveNode:vec3(1,.74,.42).mul(step(1.05,instanceColor.r)).mul(night.mul(1.6))})
  const color=new T.Color()
  const makeTile=(tile:Tile,level:number)=>complete(steps(tile,level))
  /** The same, a house at a time. */
  function* steps(tile:Tile,level:number):Work<T.Group|null>{
    if(level>1)return null
    const frames:Instance[]=[],solids:Instance[]=[],panes:Instance[]=[],tubes:Tubes=[],pipes:[number,number][]=[]
    const meshes:T.InstancedMesh[]=[]
    let near:ReturnType<typeof neighbours>|undefined,shape:ReturnType<typeof outlines>|undefined
    for(const b of tile.buildings){
      const lo=solids.length,glassLo=panes.length,pipesLo=tubes.length
      const known=house(b),area=known?district(b):undefined
      // Copings and belt courses follow the flat cap, not a pitched one.
      let styled:ReturnType<typeof dress<Building & Extrusion>>
      // The close shell dresses the same buildings.
      if(plain(b)&&(known||b.kind==='small'||b.kind==='works'||b.kind==='modern'||Number(b.floors)>2||large(b))&&ordinary(b)&&!b.landmark&&!b.sompa&&!(record(fronts)&&fronts[b.id])){
        near??=neighbours(tile.buildings.map(({id,rings})=>({id,ring:rings[0][0]})),tile.x+96,tile.z+96)
        shape??=outlines(skylineRows(tile.buildings),tile.x+96,tile.z+96)
        styled=dress(b,tile.x+96,tile.z+96,shape(b.id),near(b.id))
      }
      if(styled?.finish.type==='block'&&!area){
        decorateBlock(styled.finish,tile,level===0,solids,panes,!!styled.roof)
      }else if(styled&&!area&&['shop','hall','pavilion'].includes(styled.finish.type??'')){
        decorateHall(styled.finish,tile,level===0,solids,!!styled.roof)
      }else if(styled&&!area&&styled.finish.type==='outbuilding'){
        decorateShed(styled.finish,tile,level===0,solids,!!styled.roof)
      }else if(!known&&styled&&!styled.roof){
        flatEdge(styled.finish,tile,solids)
      }else if(b.mesh&&b.kind==='small'&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&b.top-b.base<6&&ordinary(b)&&!b.landmark&&ringArea(b.rings[0]?.[0]??[])<75){
        // A surveyed shed keeps its own roof.
        decorateShed({...b,kind:'small',seed:b.seed,base:b.base,top:b.top},tile,level===0,solids,true)
      }else if(known&&area){
        decorate(b,tile,level===0,solids,panes,area)
      }else if(known&&!styled?.roof){
        const [x,z]=b.rings[0][0][0]
        const spec=resolveFacadeSpec({
          x,z,kind:b.kind,facade:typeof b.facade==='string'?b.facade:null,year:b.year,floors:b.floors,height:b.top-b.base,seed:b.seed,sompa:b.sompa,
        })
        decorateWalls(b,styled?.finish??b,tile,level===0,solids,spec,record(fronts)?fronts[b.id]:undefined)
      }
      const rows=record(fronts)?fronts[b.id]:undefined
      const shell=styled?.finish??b
      if(level===0&&ordinary(b)&&!b.landmark&&!b.sompa&&!b.decorationCut&&
         typeof shell.kind==='string'&&SUPPORTED_KINDS.has(shell.kind)&&finite(shell.seed)&&finite(shell.base)&&
         sashFlag({year:finite(b.year)?b.year:null,ratu:finite(b.ratu)?b.ratu:null})===1)
        surrounds({kind:shell.kind,seed:shell.seed,base:shell.base,year:finite(b.year)?b.year:undefined},shell,tile,rows,frames)
      if(level===0&&ordinary(b)&&!b.landmark&&!b.sompa&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&b.top-b.base>5)
        entrances({...b,seed:b.seed,base:b.base,top:b.top},shell,tile,rows,solids,[0xc9bfa9,0xb5afa5,0xd2c8b4][b.seed%3])
      if(level===0&&!area&&ordinary(b)&&finite(b.seed))
        hangingBalconies({...b,seed:b.seed},shell,tile,rows,solids)
      // Last, so that the pipes keep off the trim of their own house.
      if(level===0&&!area&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&drained(b,styled))
        rainPipes({...b,seed:b.seed,base:b.base,top:b.top},styled?.finish??b,tile,
          styled?.roof&&{shape:styled.roof,overhang:styled.overhang??0},record(fronts)?fronts[b.id]:undefined,solids,lo,tubes,pipes,city.mobile)
      if(b.decorationCut){
        // The procedural trim is instanced separately from its own packed
        // building. Refuse only pieces that intersect an authored opening.
        for(const [batch,start] of [[solids,lo],[panes,glassLo],[tubes,pipesLo]] as const)for(let i=batch.length-1;i>=start;i--){
          const matrix=batch[i][0],corners: [number,number,number][]=[]
          for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
            corners.push(new T.Vector3(x,y,z).applyMatrix4(matrix).toArray())
          if(b.decorationCut(corners))batch.splice(i,1)
        }
      }
      yield
    }
    if(!solids.length&&!tubes.length&&!frames.length)return null
    const group=new T.Group()
    group.name='Parvekkeet '+tile.key
    for(const batch of [solids,panes,tubes,frames]){
      if(!batch.length)continue
      const opaque=batch!==panes
      const geometry=batch===frames?surround:batch===tubes?pipe:opaque?cube:plane
      const material=batch===frames?trim:opaque?finish:glass
      const mesh=new T.InstancedMesh(geometry,material,batch.length)
      batch.forEach(([matrix,tint],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,typeof tint==='number'?color.setHex(tint):tint)
      })
      mesh.castShadow=opaque&&level===0&&batch!==frames
      mesh.receiveShadow=opaque
      meshes.push(mesh)
      group.add(mesh)
      yield
    }
    group.userData.dispose=()=>meshes.forEach(m=>m.dispose())
    return group
  }
  function update(ctx:{night?:number}){night.value=ctx.night??0}
  function dispose(){for(const item of [cube,plane,pipe,finish,glass,surround,trim])item.dispose()}
  return {makeTile,steps,update,dispose}
}

// Local width and height are those of the glass. The projecting sill and
// hood have end returns. The open back is buried in the original wall.
function surroundGeometry(){
  type Point=[number,number,number]
  const vertices:number[]=[],tints:number[]=[],indices:number[]=[]
  function face(a:Point,b:Point,c:Point,d:Point,tone:number){
    const i=vertices.length/3
    vertices.push(...a,...b,...c,...d)
    for(let k=0;k<4;k++)tints.push(tone,tone,tone)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function strip(l:number,r:number,b:number,t:number,d:number,shade:number,ends:boolean){
    const back=-.08
    face([l,b,d],[r,b,d],[r,t,d],[l,t,d],shade)
    face([l,b,back],[l,b,d],[l,t,d],[l,t,back],.46)
    face([r,b,d],[r,b,back],[r,t,back],[r,t,d],.46)
    if(ends){
      face([l,t,d],[r,t,d],[r,t,back],[l,t,back],1)
      face([l,b,back],[r,b,back],[r,b,d],[l,b,d],.32)
    }
  }
  strip(-.556,-.495,-.5,.5,.68,.86,false)
  strip(.495,.556,-.5,.5,.68,.86,false)
  strip(-.571,.571,.5,.568,1,.97,true)
  strip(-.571,.571,-.559,-.5,1.22,.84,true)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function joinery(){
  const m=new MeshLambertNodeMaterial({vertexColors:true})
  m.positionNode=Fn(()=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    const centre=matrix.mul(vec4(0,0,0,1)).xyz
    const retreat=smoothstep(23,43,length(cameraPosition.sub(centre)))
    // Fold each rail into its own edge. Recessing the entire piece
    // through the wall would leave its ends visible at thin corners.
    const edge=matrix.mul(vec4(sign(positionGeometry.xy).mul(.5),-.08,1)).xyz
    return mix(positionLocal,edge,retreat)
  })()
  return m
}
