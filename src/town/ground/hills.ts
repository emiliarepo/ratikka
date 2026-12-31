import {BufferAttribute,BufferGeometry,DataTexture,DoubleSide,Group,InstancedBufferAttribute,InstancedBufferGeometry,RGFormat,type Vector3} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Discard,Fn,abs,attribute,cameraPosition,dot,float,floor,fract,fwidth,ivec2,length,max,mix,normalize,positionLocal,positionWorld,select,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {burning} from '../../render/lit-windows.js'
import {number,pair,steady} from '../../render/gpu/nodes.js'
import {LAND_ENDS} from '../../render/land.js'
import {mainsAt} from '../../render/mains.js'
import type {SkyUniforms} from '../../render/weather.js'
import type {terrainKit} from './terrain.js'
import type {FarGround} from './far-ground.js'
import {farTown} from '../far/town.js'
import type {HouseList} from '../far/houses.js'
import {stillThere} from '../../render/standing.js'
import {WEDGES,Wedge,everywhere,wedgeOf} from './wedges.js'

type Sky=Pick<SkyUniforms,'night'|'snow'|'open'|'awake'|'shutter'|'skyMid'|'haze'>
/** The last of the loaded houses stand among the first far ones, from so many metres before the end of their reach until so many behind it. */
const BEFORE=75,BEHIND=90
/** Milliseconds until the far city is asked for again after a fault. */
const AGAIN=20000

/** One grid beyond the individual ground patches. Snap it to the survey,
 * so the distant banks stay still as the eye moves. With `houses` the true
 * city takes the place of invented blocks, and the ground goes on below it. */
export function hills(land:FarGround,u:Sky,terrain:ReturnType<typeof terrainKit>,houses?:()=>Promise<HouseList>){
  const step=land.step*4,half=houses&&land.regional?100:84,n=half*2+1
  // Sample the nearby islands every 32 metres, the middle distance
  // every 64 and the outer districts every 128.
  const at=(i:number)=>Math.sign(i)*step*(Math.abs(i)+Math.max(0,Math.abs(i)-48)+(land.regional?2*Math.max(0,Math.abs(i)-64):0))
  const p=new Float32Array(n*n*3)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i
    p[k*3]=at(i-half)
    p[k*3+2]=at(j-half)
  }
  const places=new BufferAttribute(p,3)
  /** The two triangles before a point, and the piece of the cake that each belongs to. */
  function triangles(each:(corners:readonly [number,number,number],wedge:number)=>void,omit=0){
    for(let j=1;j<n;j++)for(let i=1;i<n;i++){
      const k=j*n+i
      const x=Math.max(Math.abs(p[k*3]),Math.abs(p[(k-1)*3]))
      const z=Math.max(Math.abs(p[k*3+2]),Math.abs(p[(k-n)*3+2]))
      if(x*x+z*z<omit)continue
      const wedge=wedgeOf(p[k*3]+p[(k-1)*3],p[k*3+2]+p[(k-n)*3+2])
      each([k-n-1,k-1,k-n],wedge)
      each([k-n,k-1,k],wedge)
    }
  }
  const sizes=new Array<number>(WEDGES).fill(0)
  triangles((_,wedge)=>{sizes[wedge]+=3})
  // A detailed patch extends at most 408 m from its centre, and is
  // drawn out to reach + 410 m. Keep 96 m for the snapped grid origin
  // (under 46 m), camera travel before reselection (34 m) and rounding.
  function omitCentre(reach:number){
    const used=new Array<number>(WEDGES).fill(0)
    for(const piece of pieces)piece.forget()
    triangles((corners,wedge)=>{
      const piece=pieces[wedge],index=piece.geometry.index!
      for(const k of corners){
        index.setX(used[wedge]++,k)
        piece.hold(p[k*3],p[k*3+2])
      }
    },Math.max(0,reach-96)**2)
    for(const [i,{geometry}] of pieces.entries()){
      geometry.setDrawRange(0,used[i])
      geometry.index!.needsUpdate=true
    }
  }
  const side=land.wrap/4
  const width=Math.ceil(land.columns/4),height=Math.ceil(land.rows/4)
  const relief=land.regional?new DataTexture(land.hills,width,height,RGFormat):new DataTexture(land.hills,side,side)
  relief.needsUpdate=true
  /** The place that the real houses and the detailed ground stand around, and how far. */
  const middle=pair(),radius=number(),wood=varyingProperty('float','forestCover')
  const m=new MeshBasicNodeMaterial({side:DoubleSide})
  m.positionNode=Fn(()=>{
    const offset=positionLocal.xz.div(step)
    const cell=floor(cameraPosition.xz.div(step)).add(offset).toVar()
    const page=floor(cell.div(side)).toVar()
    const at=ivec2(land.regional?cell.sub(vec2(land.bounds[0]/step,land.bounds[1]/step)):cell.sub(page.mul(side)))
    const sample=texture(relief).load(at).mul(255).toVar()
    // Stale texels from another part of the repeating map cannot
    // become islands across a bay, even on a jump to another route.
    const delta=abs(sample.zw.sub(page.add(128)))
    const here=land.regional?sample.x.greaterThan(0):max(delta.x,delta.y).lessThan(.5)
    const xz=cell.mul(step),d=length(xz.sub(cameraPosition.xz)).toVar()
    const out=length(xz.sub(middle)).toVar(),cover=smoothstep(radius.sub(90),radius.add(140),out)
    wood.assign((land.regional?select(sample.y.lessThan(128),sample.y.div(14).min(1),0):sample.y.div(255)).mul(cover))
    const rise=smoothstep(1200,2600,d).mul(8)
    const y=sample.x.mul(.5).sub(8).add(wood.mul(rise))
    const base=mix(float(-12),y,smoothstep(radius.sub(490),radius.sub(120),out))
    return vec3(xz.x,select(here,base,-12),xz.y)
  })()
  const {coverage,horizonMap,patchSize}=terrain
  m.colorNode=Fn(()=>{
    const xz=positionWorld.xz,origin=vec2(land.bounds[0],land.bounds[1])
    // Use the same patch boundaries as the detailed terrain, including
    // partial rows at the survey edge. Never paint over a loaded patch.
    Discard(texture(coverage).load(ivec2(floor(xz.sub(origin).div(patchSize)))).r.greaterThan(.5))
    const d=length(xz.sub(cameraPosition.xz))
    const uv=floor(xz.div(land.step).add(.5))
    const at=ivec2(uv.sub(floor(uv.div(land.wrap)).mul(land.wrap)))
    const id=texture(horizonMap).load(at).r.mul(255).round()
    const cover=select(id.lessThan(4),select(id.equal(2),vec3(.03,.056,.034),vec3(.13,.15,.082)),
      select(id.equal(4),vec3(.26,.23,.20),vec3(.31,.30,.264)))
    const tint=mix(cover,mix(vec3(.155,.165,.135),vec3(.034,.058,.042),wood),smoothstep(1450,1900,d))
    const bank=smoothstep(.15,4,positionWorld.y)
    return mix(tint,vec3(.65,.72,.76),u.snow.mul(.74)).mul(bank.mul(.62).add(.38)).mul(u.open)
  })()
  const paint=steady(m,relief,coverage,horizonMap),group=new Group()
  const pieces=sizes.map((size,i)=>{
    const g=new BufferGeometry()
    g.setAttribute('position',places)
    g.setIndex(new BufferAttribute(new Uint16Array(size),1))
    // The shader snaps the grid to the survey.
    const piece=new Wedge(everywhere(g),paint,i,step*1.5)
    piece.renderOrder=11 // Let the detailed ground write depth first.
    piece.name='Kaukoranta'
    return piece
  })
  group.add(...pieces)
  const blocks=districts(land,width,height,middle,radius,u)
  group.add(...blocks.pieces)
  let seen=0,town:ReturnType<typeof farTown>|undefined
  let coming=!houses||!land.regional
  return {mesh:group,
    /** Fetch the far city, once. Call it when a ride is under way, so that no first picture waits for it. */
    begin(){
      if(coming)return
      coming=true
      void houses?.().then(list=>{
        town=farTown(list,land,u)
        group.add(town.group)
      }).catch((error:unknown)=>{
        console.warn('The far city is missing for now',error)
        setTimeout(()=>{coming=false},AGAIN)
      })
    },
    /** The true houses stand there, and the invented blocks are gone. */
    get built(){return !!town?.ready},
    /** Builds and thins out the far city for an eye. A point of the picture covers `pixel` metres at one metre. */
    look(eye:Vector3,pixel:number,budget?:number){
      if(!town)return
      town.leave(middle.value.x,middle.value.y,radius.value-BEFORE,BEFORE+BEHIND)
      town.update(eye,pixel,budget)
      if(town.ready)blocks.clear()
    },
    /** Call for each picture with the place of the eye, and the one that the city stands around if that is another. */
    follow(x:number,z:number,around={x,z}){
      middle.value.set(around.x,around.z)
      for(const piece of pieces)piece.centre(x,z)
    },
    update(reach:number,x:number,z:number){
    if(radius.value!==reach)omitCentre(reach)
    radius.value=reach
    blocks.update(x,z)
    if(!land.regional&&land.arrivals!==seen){seen=land.arrivals;relief.needsUpdate=true}
  }}
}

/** Blocks around the eye. */
const MOST=40000

/** One roof per occupied cell, using its tallest building. The survey
 * takes over again before the eye can distinguish individual windows. */
function districts(land:FarGround,width:number,height:number,middle:ReturnType<typeof pair>,radius:ReturnType<typeof number>,u:Sky){
  const step=land.step*4,data=land.hills,[west,north]=land.bounds
  // Each strip has a solid foot and a broken top. Adjacent strips overlap
  // across a wood. A roof uses the same vertices with a straight top, and two more behind it.
  function room(count:number){
    const g=new InstancedBufferGeometry()
    // Not shared. The graphics card lets go of all that a shape has when it grows.
    g.setIndex([0,2,1,1,2,3,1,3,4,4,3,5])
    g.setAttribute('position',new BufferAttribute(new Float32Array([-.5,0,0,-.5,1,0,.5,0,0,.5,1,0,-.5,1,1,.5,1,1]),3))
    g.setAttribute('block',new InstancedBufferAttribute(new Float32Array(count*4),4))
    return everywhere(g)
  }
  const m=new MeshBasicNodeMaterial({side:DoubleSide}),block=attribute<'vec4'>('block','vec4')
  const shade=varyingProperty('vec3','blockTone'),local=varyingProperty('vec4','silhouette'),size=varyingProperty('vec2','blockSize')
  m.positionNode=Fn(()=>{
    const ray=cameraPosition.xz.sub(block.xz),d=length(ray)
    const seed=fract(block.x.mul(.0131).add(block.z.mul(.0073))).toVar()
    const tree=block.w.lessThan(0)
    const nearTree=block.w.lessThan(-64)
    const show=smoothstep(radius.sub(BEFORE),radius.add(BEHIND),length(middle.sub(block.xz))).mul(smoothstep(select(nearTree,1740,LAND_ENDS[0]),select(nearTree,2040,LAND_ENDS[1]),d).oneMinus())
    // The roof goes on above the front, from one to two.
    local.assign(vec4(positionLocal.x,positionLocal.y.add(positionLocal.z),seed,block.w))
    // Woods stand on every other square of 32 m, so their strips reach over the one between. Narrower ones left single trees on the islands.
    size.assign(vec2(select(tree,select(nearTree,seed.mul(11).add(20),seed.mul(12).add(48)),seed.mul(9).add(20)),abs(block.w).sub(select(nearTree,64,0)).add(3)))
    const y=block.y.sub(3).add(positionLocal.y.mul(size.y).mul(show).mul(select(tree,1,stillThere(seed))))
    const side=normalize(vec2(ray.y,ray.x.negate()).add(vec2(.001,0)))
    // A house is as deep as it is wide, and always turns its front to the eye.
    const xz=block.xz.add(side.mul(positionLocal.x).mul(size.x)).add(vec2(side.y,side.x.negate()).mul(positionLocal.z.sub(.5)).mul(select(tree,0,size.x)))
    const sky=positionLocal.y.mul(.72).add(.31)
    const plaster=mix(vec3(.26,.256,.238),vec3(.57,.53,.44),seed)
    const wall=select(seed.lessThan(.17),vec3(.36,.14,.075),plaster)
    shade.assign(select(tree,mix(vec3(.018,.042,.026),vec3(.058,.094,.042),seed),wall).mul(sky))
    return vec3(xz.x,y,xz.y)
  })()
  m.colorNode=Fn(()=>{
    const tree=local.w.lessThan(0),seed=local.z
    // Irregular groups of crowns, with a different height per stem.
    const stem=local.x.mul(size.x.mul(.13)).add(seed.mul(17))
    const random=fract(floor(stem).mul(.618).add(seed.mul(5.1)))
    const crown=abs(fract(stem).sub(.5)).mul(2)
    const edge=random.mul(.27).add(.73).sub(crown.mul(crown).mul(.31))
    Discard(tree.and(local.y.greaterThan(edge)))
    const roof=select(local.y.greaterThan(.85),vec3(.105,.114,.118),shade)
    const paint=select(tree,shade.mul(random.mul(.4).add(.82)),roof).toVar()
    // Rows of windows, which melt into an even tone before they are finer than a pixel.
    const at=vec2(local.x.add(.5),local.y).mul(size).div(vec2(3.4,3.2)).toVar(),span=fwidth(at).toVar()
    const wall=select(tree.or(local.y.greaterThan(.85)).or(at.y.lessThan(1)),0,1).toVar(),fine=smoothstep(.5,1.1,max(span.x,span.y)).oneMinus()
    const sill=vec2(.23,.28).sub(abs(fract(at).sub(.5))).div(max(span,.001)).add(.5).clamp(0,1),glass=mix(float(.26),sill.x.mul(sill.y),fine).mul(wall).toVar()
    paint.assign(mix(paint,vec3(.085,.12,.15),glass.mul(.6)))
    paint.assign(mix(paint,vec3(.7,.74,.78),u.snow.mul(select(tree.or(local.y.greaterThan(1)),.74,.2))))
    const home=fract(dot(floor(at),vec2(.27123,.318716)).add(seed.mul(7.3))),lamp=mix(u.awake.x.mul(.2),burning(home,u.night,u.awake.x).mul(smoothstep(.72,.86,home)),fine)
    return paint.mul(u.open).add(vec3(.69,.406,.19).mul(lamp.mul(glass).mul(u.night).mul(u.shutter).mul(mainsAt(positionWorld.xz))))
  })()
  const paint=steady(m)
  const pieces=Array.from({length:WEDGES},(_,i)=>{
    // A strip of wood is up to 60 m wide. A block is up to 31 m wide, and its roof as deep.
    const piece=new Wedge(room(0),paint,i,32)
    piece.renderOrder=12
    piece.name='Kaupunkikuva'
    return piece
  })
  let a=Infinity,b=Infinity,last=-1,previous=0,invented=true
  return {pieces,
    /** The true houses are there. Keep the woods. */
    clear(){if(invented){invented=false;const [x,z]=[a,b];a=Infinity;this.update(x,z)}},
    update(x:number,z:number){
    if(Math.abs(x-a)<128&&Math.abs(z-b)<128&&last===land.arrivals&&previous===radius.value)return
    a=x;b=z;last=land.arrivals;previous=radius.value
    let n=0
    const sites=pieces.map(():number[]=>[])
    const add=(u:number,y:number,v:number,kind:number)=>{
      const wedge=wedgeOf(u-x,v-z)
      n++
      sites[wedge].push(u,y,v,kind)
    }
    const i=Math.round((x-west)/step),j=Math.round((z-north)/step)
    if(land.regional)for(let r=Math.max(0,j-164);r<=Math.min(height-1,j+164);r++)for(let c=Math.max(0,i-164);c<=Math.min(width-1,i+164);c++){
      const k=(r*width+c)*2
      const d=(c-i)**2+(r-j)**2
      if(d>164**2||d*step*step<(radius.value-280)**2||n>=MOST)continue
      if(data[k+1]<=128){
        if(data[k+1]>=8&&((r^c)&1))add(west+c*step,data[k]*.5-8,north+r*step,-data[k+1]-3)
        continue
      }
      if(invented)add(west+c*step,data[k]*.5-8,north+r*step,data[k+1]-128)
    }
    const low=Math.max(0,radius.value-280)**2
    for(let r=Math.max(0,j*4-280);r<Math.min(land.rows,j*4+280);r+=2)for(let c=Math.max(0,i*4-280);c<Math.min(land.columns,i*4+280);c+=2){
      const u=west+c*land.step,v=north+r*land.step,d=(x-u)**2+(z-v)**2
      if(d<low||d>2240**2||n>=MOST)continue
      const p=land.wrap,k=((v/land.step%p+p)%p)*p+(u/land.step%p+p)%p
      if(land.picture[k]!==2)continue
      const h=land.height(c,r)
      if(h===undefined||h<=0)continue
      const seed=((c*1877^r*4937)>>>1)%113
      add(u+seed%7-3,h*.01,v+seed%11-5,-76-seed%11)
    }
    for(const [k,piece] of pieces.entries()){
      const list=sites[k],count=list.length/4
      piece.forget()
      piece.centre(x,z)
      for(let i=0;i<list.length;i+=4)piece.hold(list[i]-x,list[i+2]-z)
      if(count>piece.geometry.attributes.block.count){
        piece.geometry.dispose()
        piece.geometry=room(Math.ceil(count*1.2))
      }
      const {block}=piece.geometry.attributes as {block:InstancedBufferAttribute}
      block.array.set(list)
      block.needsUpdate=true
      piece.geometry.instanceCount=count
    }
  }}
}
