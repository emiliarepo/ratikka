import {lightsUp,type Day} from '../../../core/calendar.js'
import * as T from 'three'
import {mainsAt} from '../../../render/mains.js'
import {complete,type Work} from '../../../core/works.js'
import {MeshBasicNodeMaterial,MeshLambertNodeMaterial,type Node,type UniformNode} from 'three/webgpu'
import {attribute,Fn,If,abs,cameraPosition,clamp,dot,float,floor,fract,fwidth,instanceColor,length,max,min,mix,mod,positionGeometry,positionLocal,pow,referenceAttribute,sin,
  smoothstep,step,uv,varying,varyingProperty,vec3,vec4,positionWorld} from 'three/tsl'
import {number,steady} from '../../../render/gpu/nodes.js'
import {skyLeft} from '../../../render/lamplight.js'
import {dress as dressed} from '../../../render/dress.js'
import {carved,evening} from '../masonry.js'
import {layout,slice,inside,type Residence,type ResidenceKind} from './layout.js'
import {resolveFacadeSpec,quarter,type Area} from './districts.js'
import {generatedRows} from '../shopfronts/model.js'
import {sashFlag} from '../stone/survey.js'
import {decorateWalls,eaves,windowSills} from './trim.js'
import {registerFacts,slabHouse} from './typology.js'
import {finite,record} from '../../../core/rc.js'
import {SIZE,heightOn,localSurface,type Building,type Tile} from '../../ground/spatial.js'
import {dress,neighbours,outlines,skylineRows,type Extrusion} from './dress.js'
import {ringArea} from '../solid/outline.js'
import {modelled} from '../../../render/models.js'
import {frame,clearance,type Instance} from './place.js'
import {decorateBlock,decorateHall} from './block.js'
import {decorateShed,flatEdge} from './shed.js'
import {ordinary,paintedWalls,type Opening,type PaintedWall} from '../index.js'
import {mastsOf,type Mast} from '../../streets/flags/places.js'
import {streetRows} from '../shopfronts/model.js'
import {initialLevel} from '../../../render/levels.js'
import {SOAKS} from '../../../render/soak.js'
import {createFitter,panesOf,standing,unitsFor,type Unit,type createUnits} from './units.js'
import {ageOf} from './sashes.js'
import {yields} from './joinery.js'
import {drained,rainPipes,type Tubes} from './pipes.js'
import {entrances,OLD} from './entrances.js'
import {houseNumbers,type Plate} from './numbers.js'
import {balconyTowers,type Barrier} from './towers.js'
import {hangingBalconies,furnish,type Balcony} from './balconies.js'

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
    // The sky at noon in the glass of a balcony, dimmed a little, was brighter after sunset than the rooms behind it.
    const left=(initialLevel.passes>=2?skyLeft():undefined)??vec3(one.sub(night.mul(.86)))
    return vec4(mix(mix(light,vec3(.61,.57,.49),blind),vec3(.107,.135,.14),joint).mul(left),
      min(.91,fres.mul(.36).add(.30).add(sky.mul(.18)).add(joint.mul(.34)).add(blind.mul(.39))))
  })()
  return steady(mat)
}

function decorate(b:House,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],area:Area,flats?:Balcony[]){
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
          flats?.push({x,z,dx,dz,floor:level+.095,w,depth,rail:1.04,glazed:true,storey:j,ceiling:step-.19})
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
export function createResidential(fronts?:unknown,city:{readonly mobile?:boolean;readonly level?:{passes:number}}={},grains?:T.Texture,units?:ReturnType<typeof createUnits>){
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),pipe=new T.CylinderGeometry(.5,.5,1,8,1,true)
  const cast=grains&&carved(grains),still=<M extends T.Material>(m:M)=>grains?steady(m,grains):steady(m)
  const flashing=flashingGeometry(),trim=still(Object.assign(sillMaterial(),grains&&carved(grains,SOAKS.sheet)))
  // Models bring the casing of their window along.
  const surround=city.mobile||units?undefined:windowSurround(),night=number()
  /** The simple shapes on Ultra lie in the light of the evening like the parts that take over from them. */
  const dusk=cast&&{...cast,colorNode:cast.colorNode.mul(varying(evening(night,attribute<'float'>('above','float')) as unknown as Node<'vec3'>))}
  // Smooth from close by.
  const drain=units?new T.CylinderGeometry(.5,.5,1,14,1,true):pipe
  const glass=glazing(night),numbers=grains&&!city.mobile?houseNumbers(night):undefined
  // Red over 1 marks a light. On balcony linings the pool of light
  // fades out towards the corners of each box face.
  const pool=uv().sub(.5)
  const spill=smoothstep(0,.43,dot(pool,pool)).oneMinus()
  const glow=mix(vec3(1,.74,.42).mul(1.6),vec3(1,.39,.085).mul(spill.mul(.82).add(.075)),step(1.15,instanceColor.r))
  const look={...cast,emissiveNode:mix(glow,vec3(2.4,.92,.17),step(1.25,instanceColor.r)).mul(step(1.05,instanceColor.r)).mul(night).mul(mainsAt(positionWorld.xz))}
  const finish=still(dressed(new T.MeshLambertMaterial(),look)),yielding=units&&still(dressed(new T.MeshLambertMaterial(),{...look,...dusk,...yields(units.ready.fronts,units.eye)}))
  const color=new T.Color()
  let winter=false,dark=false,festive=true
  const seasonal=new Set<()=>void>()
  /** The ground of the tiles that are there. A house belongs to one of them, and its front may stand on the next. */
  const grounds=new Map<string,{x:number;z:number;h:WeakRef<Tile['h']>;shift?:WeakRef<NonNullable<Tile['shift']>>}>()
  const groundAt=(x:number,z:number)=>{
    const of=grounds.get(`${Math.floor(x/SIZE)}_${Math.floor(z/SIZE)}`),h=of?.h.deref(),shift=of?.shift?.deref()
    return of&&h&&!(of.shift&&!shift)?heightOn({x:of.x,z:of.z,h,shift},x,z):undefined
  }
  const makeTile=(tile:Tile,level:number)=>complete(steps(tile,level))
  /** The same, a house at a time. */
  function* steps(tile:Tile,level:number):Work<T.Group|null>{
    if(units)grounds.set(`${Math.floor(tile.x/SIZE)}_${Math.floor(tile.z/SIZE)}`,{x:tile.x,z:tile.z,h:new WeakRef(tile.h),shift:tile.shift&&new WeakRef(tile.shift)})
    if(level>1)return null
    const surrounds:Instance[]=[],flats:Balcony[]=[],barriers:Barrier[]=[],plates:Plate[]=[],fitter=units&&createFitter((x,_,z)=>localSurface(tile,x,z).y)
    let refresh:(()=>void)|undefined
    const frames:Instance[]=[],solids:Instance[]=[],bands:Instance[]=[],panes:Instance[]=[],tubes:Tubes=[],pipes:[number,number][]=[]
    const meshes:T.InstancedMesh[]=[],masts:Mast[]=[]
    let near:ReturnType<typeof neighbours>|undefined,shape:ReturnType<typeof outlines>|undefined
    for(const b of tile.buildings){
      const homes=b.decorationCut?undefined:flats
      const lo=solids.length,bandsLo=bands.length,glassLo=panes.length,pipesLo=tubes.length,standsLo=fitter?.stands.length,unitsLo=fitter?.units.length
      const kit=b.decorationCut?undefined:fitter
      const mapped=record(fronts)?fronts[b.id]:undefined
      const extra=mapped||!fronts?undefined:generatedRows(tile,b)
      const rows=extra?.length?extra:mapped
      const known=house(b),area=known?quarter({...b,x:b.rings[0][0][0][0],z:b.rings[0][0][0][1]}):undefined
      // Copings and belt courses follow the flat cap, not a pitched one.
      let styled:ReturnType<typeof dress<Building & Extrusion>>
      // The close shell dresses the same buildings.
      if(plain(b)&&(known||b.kind==='small'||b.kind==='works'||b.kind==='modern'||Number(b.floors)>2||large(b))&&ordinary(b)&&!b.landmark&&!b.sompa&&!(record(fronts)&&fronts[b.id])){
        near??=neighbours(tile.buildings.map(({id,rings})=>({id,ring:rings[0][0]})),tile.x+96,tile.z+96)
        shape??=outlines(skylineRows(tile.buildings),tile.x+96,tile.z+96)
        styled=dress(b,tile.x+96,tile.z+96,shape(b.id),near(b.id))
      }
      // A slab house has its balconies in towers, whether the city surveyed it or not.
      const towers=modelled()&&!area&&(!!b.mesh||styled?.finish.type==='block')&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&ordinary(b)&&!b.decorationCut&&slabHouse({...b,base:b.base,top:b.top})
      if(styled?.finish.type==='block'&&!area){
        decorateBlock(styled.finish,tile,level===0,solids,panes,!!styled.roof,homes,towers,rows)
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
        decorate(b,tile,level===0,solids,panes,area,homes)
      }else if(known&&!styled?.roof){
        const [x,z]=b.rings[0][0][0]
        const spec=resolveFacadeSpec({
          x,z,kind:b.kind,facade:typeof b.facade==='string'?b.facade:null,year:b.year,floors:b.floors,height:b.top-b.base,seed:b.seed,sompa:b.sompa,
        })
        decorateWalls(b,styled?.finish??b,tile,level===0,solids,spec,rows,kit,bands,groundAt)
      }
      const shell=styled?.finish??b
      if(level===0&&ordinary(b)&&!b.landmark&&!b.sompa&&!b.decorationCut&&
         typeof shell.kind==='string'&&SUPPORTED_KINDS.has(shell.kind)&&finite(shell.seed)&&finite(shell.base)&&
         sashFlag({year:finite(b.year)?b.year:null,ratu:finite(b.ratu)?b.ratu:null})===1)
        windowSills(shell,tile,rows,frames,surround&&(city.level?.passes??0)>=2?surrounds:undefined,fitter&&joiner(b,fitter.units))
      if(level===0&&ordinary(b)&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&b.top-b.base>5){
        const shops=streetRows(rows).length>0,doors=!b.landmark&&!b.sompa,flies=initialLevel.detail===2&&!b.decorationCut,own={...b,seed:b.seed,base:b.base,top:b.top}
        const painted=flies||doors&&!shops?paintedWalls(shell,tile.x+96,tile.z+96,rows,tile.h):undefined
        if(doors)entrances(own,painted,tile,shops,solids,[0xc9bfa9,0xb5afa5,0xd2c8b4][b.seed%3],numbers&&plates,kit)
        if(flies&&painted)masts.push(...mastsOf(own,painted,tile,shops,OLD.has(b.kind)))
      }
      if(level===0&&!area&&ordinary(b)&&finite(b.seed))
        hangingBalconies({...b,seed:b.seed},shell,tile,rows,solids,homes,kit)
      if(towers&&finite(b.seed)&&finite(b.base)&&finite(b.top))balconyTowers({...b,seed:b.seed,base:b.base,top:b.top},shell,tile,rows,level===0,solids,panes,homes,barriers)
      // Last, so that the pipes keep off the trim of their own house.
      if(level===0&&!area&&finite(b.seed)&&finite(b.base)&&finite(b.top)&&drained(b,styled))
        rainPipes({...b,seed:b.seed,base:b.base,top:b.top},styled?.finish??b,tile,
          styled?.roof&&{shape:styled.roof,overhang:styled.overhang??0},rows,
          kit?[...solids.slice(lo),...bands.slice(bandsLo),...kit.stands.slice(standsLo).flatMap(s=>s.boxes)]:solids,kit?0:lo,tubes,pipes,city.mobile,kit,unitsLo)
      if(b.decorationCut){
        // The procedural trim is instanced separately from its own packed
        // building. Refuse only pieces that intersect an authored opening.
        for(const [batch,start] of [[solids,lo],[bands,bandsLo],[panes,glassLo],[tubes,pipesLo]] as const)for(let i=batch.length-1;i>=start;i--){
          const matrix=batch[i][0],corners: [number,number,number][]=[]
          for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
            corners.push(new T.Vector3(x,y,z).applyMatrix4(matrix).toArray())
          if(b.decorationCut(corners))batch.splice(i,1)
        }
      }
      yield
    }
    const held=fitter?.stands.filter(s=>s.boxes.length)??[]
    if(!solids.length&&!bands.length&&!tubes.length&&!frames.length&&!surrounds.length&&!held.length&&!masts.length)return null
    const group=new T.Group()
    group.name='Parvekkeet '+tile.key
    group.userData.masts=masts
    group.userData.pipes=pipes
    const builtForWinter=winter,builtForDark=dark,builtForFeast=festive
    for(const batch of [solids,bands,panes,tubes,frames,surrounds]){
      if(!batch.length)continue
      const opaque=batch!==panes
      const geometry=batch===surrounds&&surround?surround:batch===frames?flashing:batch===tubes?drain:opaque?cube:plane
      const material=batch===frames||batch===surrounds?trim:opaque?finish:glass
      const homes=batch===solids&&flats.length>0
      const extra=homes?furnish(flats,builtForWinter,builtForDark,builtForFeast):[]
      const capacity=homes?Math.max(...[false,true].flatMap(w=>[false,true].map(d=>furnish(flats,w,d).length))):0
      const mesh=new T.InstancedMesh(geometry,material,batch.length+capacity)
      const write=([matrix,tint]:Instance,i:number)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,typeof tint==='number'?color.setHex(tint):tint)
      }
      batch.forEach(write)
      if(homes){
        // Keep seasonal furnishings at the end of the opaque batch.
        // On a change of season or at dusk only that tail is rewritten.
        const first=batch.length
        const fill=(items:Instance[])=>{
          items.forEach((item,i)=>write(item,first+i))
          mesh.count=first+items.length
          mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
          mesh.boundingSphere=null
        }
        fill(extra)
        refresh=()=>fill(furnish(flats,winter,dark,festive))
      }
      mesh.castShadow=opaque&&level===0&&batch!==frames&&batch!==surrounds&&batch!==bands
      mesh.receiveShadow=opaque
      meshes.push(mesh)
      group.add(mesh)
      yield
    }
    const stands=yielding?[false,true].flatMap(round=>standing(round?drain:cube,yielding,held.filter(s=>s.round===round))??[]):[]
    if(stands.length)group.add(...stands)
    const digits=plates.length?numbers?.mesh(plates):undefined
    if(digits)group.add(digits)
    if(fitter&&(fitter.units.length||fitter.crowds.length))units?.offer(tile.key,fitter.units,fitter.crowds)
    const glazed=fitter&&panesOf(fitter.units)
    if(glazed)group.add(glazed)
    if(refresh){
      if(winter!==builtForWinter||dark!==builtForDark||festive!==builtForFeast)refresh()
      seasonal.add(refresh)
    }
    if(barriers.length)group.userData.barriers=barriers
    group.userData.dispose=()=>{
      if(refresh)seasonal.delete(refresh)
      if(fitter)units?.drop(tile.key,fitter.units)
      glazed?.dispose()
      meshes.forEach(m=>m.dispose())
      for(const stand of stands){stand.geometry.dispose();stand.dispose()}
      digits?.geometry.dispose()
    }
    return group
  }
  function update(ctx:{night?:number;season?:string;day?:Day}){
    night.value=ctx.night??0
    // Lamps go on at dusk, and a little later off again than they came on, so that they do not blink.
    const cold=ctx.season?ctx.season==='winter':winter,late=night.value>(dark?.3:.45),lights=!ctx.day||lightsUp(ctx.day)
    if(winter!==cold||dark!==late||festive!==lights){
      winter=cold;dark=late;festive=lights
      for(const refresh of seasonal)refresh()
    }
  }
  function dispose(){seasonal.clear();surround?.dispose();numbers?.dispose();yielding?.dispose();for(const item of [cube,plane,pipe,drain,finish,glass,flashing,trim])item.dispose()}
  return {makeTile,steps,update,dispose}
}

/** Takes down the windows of a house that have a model, and says of each whether it does. */
function joiner(b:Building,models:Unit[]){
  const age=typeof b.kind==='string'?ageOf(b.kind,finite(b.year)?b.year:null):undefined
  if(!age||!finite(b.seed))return
  const seed=b.seed%251
  return (wall:PaintedWall,opening:Opening,{levels,...house}:{levels:number;paint:number;office:boolean},free:boolean)=>{
    const row=opening.bay?.[1]??0,arched=(age==='jugend'||age==='classic')&&row===0||age==='jugend'&&row===levels-1
    const found=[...unitsFor(wall,opening,age,arched,seed,house,free)]
    models.push(...found)
    return found.length>0
  }
}

// A sloping zinc cap folds down over the nose and returns under the sill.
// The shader supplies the wall, reveal and sash behind this sheet.
function flashingGeometry(){
  const profile=[[-.12,.1],[.98,-.19],[1,-.83],[.85,-1],[-.12,-.69]]
  const points:number[]=[],indices:number[]=[]
  for(const x of [-.5,.5])for(const [z,y] of profile)points.push(x,y,z)
  const n=profile.length
  for(let i=0;i<n-1;i++)indices.push(i,i+1,i+n,i+1,i+n+1,i+n)
  for(let i=1;i<n-1;i++)indices.push(0,i,i+1,n,n+i+1,n+i)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// All windows share a hollow casing. Local x spans the opening and y
// runs from the sill to the lintel. The instance supplies the true depth.
function windowSurround(){
  const points:number[]=[],indices:number[]=[],colors:number[]=[]
  function face(a:number[],b:number[],c:number[],d:number[],tone:number){
    const i=points.length/3
    points.push(...a,...b,...c,...d)
    indices.push(i,i+1,i+2,i,i+2,i+3)
    for(let k=0;k<4;k++)colors.push(tone,tone,tone)
  }
  // Mitred inner and outer edges. The darker soffit faces down.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const rim=(width:number,height:number,z:number)=>corners.map(([x,y])=>[x*width,.5+y*height,z])
  const back=rim(.50,.5,-.10),inner=rim(.50,.5,.75),outer=rim(.568,.561,.75),foot=rim(.568,.561,-.10)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    face(outer[i],outer[j],inner[j],inner[i],1)
    face(inner[i],inner[j],back[j],back[i],[.9,.56,.28,.56][i])
    face(foot[i],foot[j],outer[j],outer[i],.75)
  }
  const a=-.59,b=.59
  face([a,-.065,1.12],[b,-.065,1.12],[b,0,1.12],[a,0,1.12],.82)
  face([a,0,1.12],[b,0,1.12],[b,.009,0],[a,.009,0],1.22)
  face([a,-.065,0],[b,-.065,0],[b,-.065,1.12],[a,-.065,1.12],.36)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function sillMaterial(){
  const m=new MeshLambertNodeMaterial({vertexColors:true}),matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
  const retreat=smoothstep(34,68,length(cameraPosition.sub(matrix.mul(vec4(0,0,0,1)).xyz)))
  m.positionNode=mix(positionLocal,matrix.mul(vec4(positionGeometry.xy,-.12,1)).xyz,retreat)
  return m
}
