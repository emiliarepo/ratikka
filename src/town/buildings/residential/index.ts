import * as T from 'three'
import {MeshBasicNodeMaterial,type Node,type UniformNode} from 'three/webgpu'
import {Fn,abs,cameraPosition,clamp,dot,float,floor,fract,fwidth,instanceColor,length,max,min,mix,mod,positionLocal,pow,referenceAttribute,sin,
  smoothstep,step,uv,varyingProperty,vec3,vec4} from 'three/tsl'
import {number,steady} from '../../../render/gpu/nodes.js'
import {layout,slice,inside,fitsWallSpan,type Residence,type ResidenceKind} from './layout.js'
import {resolveFacadeSpec,type FacadeSpec} from './districts.js'
import {registerFacts} from './typology.js'
import {finite,record} from '../../../core/rc.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {dress,neighbours,outlines,skylineRows,type Extrusion} from './dress.js'
import {ringArea} from '../solid/outline.js'
import {frame,clearance,type Instance} from './place.js'
import {decorateBlock,decorateHall} from './block.js'
import {ordinary} from '../index.js'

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
  for(const p of planes.values()){
    for(const face of p.faces)for(let i=0;i<3;i++){
      const a=face[i],c=face[(i+1)%3]
      if(!edges.has(a.id+'|'+c.id))continue
      const w=Math.hypot(c.x-a.x,c.z-a.z)
      if(w<1.6||Math.abs(c.y-a.y)>.45*w)continue
      const box=frame(solids,cx+(a.x+c.x)/2,cz+(a.z+c.z)/2,(c.x-a.x)/w,(c.z-a.z)/w)
      box(0,(a.y+c.y)/2+.095,0,w+.03,.26,.24,zinc,c.y-a.y)
    }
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

function decorateDistrict(b:House,tile:Tile,near:boolean,solids:Instance[],spec:FacadeSpec){
  if(b.landmark||b.top-b.base<6)return
  const {planes,edges,levels,step}=layout(b,spec.profile.bayWidth)
  const cx=tile.x+96,cz=tile.z+96
  const {profile}=spec

  for(const p of planes.values()){
    // Roof silhouette: district-specific parapet / cornice coping along eaves.
    for(const face of p.faces)for(let i=0;i<3;i++){
      const a=face[i],c=face[(i+1)%3]
      if(!edges.has(a.id+'|'+c.id))continue
      const w=Math.hypot(c.x-a.x,c.z-a.z)
      if(w<1.6||Math.abs(c.y-a.y)>.45*w)continue
      const box=frame(solids,cx+(a.x+c.x)/2,cz+(a.z+c.z)/2,(c.x-a.x)/w,(c.z-a.z)/w)
      box(0,(a.y+c.y)/2+profile.roof.copingHeight*.38,0,w+.03,profile.roof.copingHeight,profile.roof.copingDepth,spec.roofColor,c.y-a.y)
    }

    const width=p.hi-p.lo
    if(width<3.2)continue
    const mid=(p.lo+p.hi)/2
    const half=Math.max(1.2,width/2-.18)

    // Ground-floor plinth along street-facing walls, offset outward to avoid z-fighting.
    if(profile.plinth.enabled){
      const span=fitsWallSpan(b,p,cx,cz,mid,half,b.base+.08,b.base+profile.plinth.height+.08)
      if(span){
        const box=frame(solids,span.x,span.z,span.dx,span.dz)
        box(0,b.base+profile.plinth.height/2,profile.plinth.depth/2+.02,span.w,profile.plinth.height,profile.plinth.depth,spec.plinthColor)
      }
    }

    // First-floor stringcourse / belt course for historic stone, Jugend, and courtyard blocks.
    if(spec.stringCourse&&levels>=2){
      const yBelt=b.base+step
      const span=fitsWallSpan(b,p,cx,cz,mid,half,yBelt-.15,yBelt+.25)
      if(span){
        const box=frame(solids,span.x,span.z,span.dx,span.dz)
        box(0,yBelt,.065,span.w,.18,.09,spec.slabColor)
      }
    }

    // Horizontal ribbon spandrel bands for Pasila office slabs and Otaniemi campus blocks.
    if(spec.ribbonBands&&levels>=2){
      for(let j=1;j<levels;j++){
        const yBand=b.base+step*j
        const span=fitsWallSpan(b,p,cx,cz,mid,half,yBand-.22,yBand+.22)
        if(!span)continue
        const box=frame(solids,span.x,span.z,span.dx,span.dz)
        box(0,yBand,.055,span.w,.34,.07,spec.trimColor)
      }
    }

    // Near-field vertical bay relief: pilasters in Central/Kallio, mullion fins in Pasila/Otaniemi.
    if(near&&levels>=2&&p.count>=3&&p.pitch>=2.2&&p.pitch<=4.5){
      const yLo=b.base+step+.12
      const yHi=b.base+step*levels-.18
      if(spec.cornerPilasters){
        for(const side of [-1,1]){
          const u=mid+side*(half-.15)
          const span=fitsWallSpan(b,p,cx,cz,u,.16,yLo,yHi)
          if(!span)continue
          const h=Math.min(yHi,span.top-.12)-yLo
          if(h<1.8)continue
          const box=frame(solids,span.x,span.z,span.dx,span.dz)
          box(0,yLo+h/2,.055,.24,h,.08,spec.slabColor)
        }
      }else if(spec.ribbonBands){
        for(let i=1;i<p.count;i+=2){
          const u=p.lo+i*p.pitch
          const span=fitsWallSpan(b,p,cx,cz,u,.12,yLo,yHi)
          if(!span)continue
          const h=Math.min(yHi,span.top-.12)-yLo
          if(h<1.8)continue
          const box=frame(solids,span.x,span.z,span.dx,span.dz)
          box(0,yLo+h/2,.06,.11,h,.09,spec.trimColor)
        }
      }
    }
  }
}

export function createResidential(economy:()=>boolean=()=>false,fronts?:unknown){
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry()
  const finish=new T.MeshLambertMaterial(),night=number(),glass=glazing(night)
  const color=new T.Color()
  function makeTile(tile:Tile,level:number){
    if(level>1)return null
    const solids:Instance[]=[],panes:Instance[]=[]
    const meshes:T.InstancedMesh[]=[]
    let near:ReturnType<typeof neighbours>|undefined,shape:ReturnType<typeof outlines>|undefined
    for(const b of tile.buildings){
      const lo=solids.length,glassLo=panes.length
      const known=house(b),area=known?district(b):undefined
      // Copings and belt courses follow the flat cap, not a pitched one.
      let styled:ReturnType<typeof dress<Building & Extrusion>>
      // The close shell dresses the same buildings.
      if(plain(b)&&(known||b.kind==='modern'||Number(b.floors)>2||large(b))&&ordinary(b)&&!b.landmark&&!b.sompa&&!b.renderTri&&!(record(fronts)&&fronts[b.id])){
        near??=neighbours(tile.buildings.map(({id,rings})=>({id,ring:rings[0][0]})),tile.x+96,tile.z+96)
        shape??=outlines(skylineRows(tile.buildings),tile.x+96,tile.z+96)
        styled=dress(b,tile.x+96,tile.z+96,shape(b.id),near(b.id))
      }
      if(styled?.finish.type==='block'&&!area){
        if(!economy())decorateBlock(styled.finish,tile,level===0,solids,panes,!!styled.roof)
      }else if(styled&&!area&&['shop','hall','pavilion'].includes(styled.finish.type??'')){
        if(!economy())decorateHall(styled.finish,tile,level===0,solids,!!styled.roof)
      }else if(!known||styled?.roof)continue
      else if(area){
        decorate(b,tile,level===0,solids,panes,area)
      }else{
        const [x,z]=b.rings[0][0][0]
        const spec=resolveFacadeSpec({
          x,z,kind:b.kind,facade:typeof b.facade==='string'?b.facade:null,year:b.year,floors:b.floors,height:b.top-b.base,seed:b.seed,sompa:b.sompa,
        })
        decorateDistrict(b,tile,level===0,solids,spec)
      }
      if(b.decorationCut){
        // The procedural trim is instanced separately from its own packed
        // building. Refuse only pieces that intersect an authored opening.
        for(const [batch,start] of [[solids,lo],[panes,glassLo]] as const)for(let i=batch.length-1;i>=start;i--){
          const matrix=batch[i][0],corners: [number,number,number][]=[]
          for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
            corners.push(new T.Vector3(x,y,z).applyMatrix4(matrix).toArray())
          if(b.decorationCut(corners))batch.splice(i,1)
        }
      }
    }
    if(!solids.length)return null
    const group=new T.Group()
    group.name='Parvekkeet '+tile.key
    for(const batch of [solids,panes]){
      if(!batch.length)continue
      const opaque=batch===solids
      const mesh=new T.InstancedMesh(opaque?cube:plane,opaque?finish:glass,batch.length)
      batch.forEach(([matrix,tint],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,typeof tint==='number'?color.setHex(tint):tint)
      })
      mesh.castShadow=opaque&&level===0
      mesh.receiveShadow=opaque
      meshes.push(mesh)
      group.add(mesh)
    }
    group.userData.dispose=()=>meshes.forEach(m=>m.dispose())
    return group
  }
  function update(ctx:{night?:number}){night.value=ctx.night??0}
  function dispose(){for(const item of [cube,plane,finish,glass])item.dispose()}
  return {makeTile,update,dispose}
}
