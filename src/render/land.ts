import {initialLevel} from './levels.js'
import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {float,floor,int,ivec2,positionWorld,select,smoothstep,texture,vec4} from 'three/tsl'
import {frustumOf} from './depth.js'
import {smooth} from '../core/route.js'
import {flag,four,pair} from './gpu/nodes.js'
import {keepOutside,type Hollow} from './gpu/cut-map.js'
import {openings,type Keep} from './gpu/openings.js'
import {SIZE,type Bridge,type Tile} from '../town/ground/spatial.js'

export interface RegionalRelief {
  readonly regional:boolean
  readonly hills:Uint8Array
  readonly step:number
  readonly columns:number
  readonly rows:number
  readonly bounds:readonly [number,number,number,number]
}

type Ground=Pick<Tile,'i'|'k'|'h'>&Partial<Pick<Tile,'ground'|'factor'|'dim'|'buildings'>>
/** Metres per cell. Tiles divide evenly, and a height sample lies on every cell corner. */
const CELL=3
export const MIRROR_REACH=480
/** The far land and its houses sink away between these distances from the eye, in metres. Nothing is drawn beyond. */
export const LAND_ENDS=[4300,5000] as const
// Fraction of land around a point at which the winter sheet is solid.
export const ICE_COVER=.47
const PER=SIZE/CELL
/** Tiles along one side of the map. They reach at least 576 m from the eye. */
const SPAN=8
const WIDTH=PER*SPAN

/** Mark the cells whose ground lies wholly above a height in centimetres. */
export function dryCells(h:ArrayLike<number>,level:number,out:Uint8Array,offset=0,stride=PER){
  for(let row=0;row<PER;row++)for(let col=0;col<PER;col++){
    let dry=255
    for(let b=0;b<=CELL&&dry;b++)for(let a=0;a<=CELL;a++)
      if(h[(row*CELL+b)*(SIZE+1)+col*CELL+a]<=level){dry=0;break}
    out[offset+row*stride+col]=dry
  }
}

// Keep the exact tunnel mask in red. The other channels count the
// fraction of each cell occupied by sand, exposed rock or low vegetation.
// A paved waterfront contributes to shelter but never to the seabed.
function paintBank(tile:Ground,level:number,data:Uint8Array,offset:number,dry:Uint8Array){
  const {h,ground,dim,factor}=tile
  dryCells(h,level,dry)
  for(let z=0;z<PER;z++)for(let x=0;x<PER;x++){
    const n=(offset+z*WIDTH+x)*4
    data[n]=dry[z*PER+x]
    data[n+1]=data[n+2]=data[n+3]=0
    if(!ground||!dim||!factor)continue
    for(let b=1;b<=2;b++)for(let a=1;a<=2;a++){
      const u=x*CELL+a,v=z*CELL+b,height=h[v*(SIZE+1)+u]
      if(height<=level||height>level+360)continue
      const id=ground[(v*factor+1)*dim+u*factor+1]
      if(id===5)data[n+1]+=63
      else if(id===4)data[n+2]+=63
      else if(id>=1&&id<=3&&height<=level+85)data[n+3]+=63
    }
  }
}

/**
 * Where solid ground covers the sea. The sea is one endless plane, so without
 * this it also fills every tunnel and hall that dips below its surface. From
 * above, the sea stays whole, so it still shows through openings in the ground.
 */
export function createLand(level:number){
  const dry=new Uint8Array(PER*PER),data=new Uint8Array(WIDTH*WIDTH*4),map=new T.DataTexture(data,WIDTH,WIDTH,T.RGBAFormat)
  map.unpackAlignment=1
  // Island cover at several radii, from the same cells as the exact
  // underground test. The atlas wraps at the world origin.
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  const slots=Array.from({length:SPAN*SPAN},():Ground|undefined=>undefined)
  // Sixteen 12 m squares to a row. One bit per square, 2 KiB for
  // the whole atlas. Only loaded tiles can provide a reflection.
  const water=new Uint16Array(slots.length*16)
  const clip=new T.Matrix4(),view=new T.Frustum(),box=new T.Box3()
  function behindHill(p:T.Vector3,x:number,z:number){
    for(let i=1;i<4;i++){
      const u=Math.floor(p.x+(x-p.x)*i/4),v=Math.floor(p.z+(z-p.z)*i/4)
      const a=Math.floor(u/SIZE),b=Math.floor(v/SIZE)
      const tile=slots[(b&SPAN-1)*SPAN+(a&SPAN-1)]
      if(tile&&tile.i===a&&tile.k===b&&tile.h[(v-b*SIZE)*(SIZE+1)+u-a*SIZE]>(p.y+(level-p.y)*i/4+1)*100)return true
    }
    return false
  }
  const nearest={x:0,y:level,z:0}
  function nearestWater(p:{x:number;z:number},camera?:T.PerspectiveCamera){
    if(camera){
      camera.updateMatrixWorld()
      frustumOf(view,clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
    }
    let best=camera?MIRROR_REACH**2:160**2,loaded=false
    for(let n=0;n<slots.length;n++){
      const tile=slots[n]
      if(!tile)continue
      const x=tile.i*SIZE,z=tile.k*SIZE
      const dx=Math.max(0,x-p.x,p.x-x-SIZE),dz=Math.max(0,z-p.z,p.z-z-SIZE)
      if(dx*dx+dz*dz>=best)continue
      for(let row=0;row<16;row++){
        const b=z+row*12
        for(let mask=water[n*16+row];mask;mask&=mask-1){
          loaded=true
          const a=x+(31-Math.clz32(mask&-mask))*12
          const d=(a+6-p.x)**2+(b+6-p.z)**2
          if(d>=best)continue
          if(!camera){best=d;nearest.x=a+6;nearest.z=b+6;continue}
          box.min.set(a,level,b)
          box.max.set(a+12,level,b+12)
          if(!view.intersectsBox(box)||behindHill(camera.position,a+6,b+6))continue
          if(d<=160**2)return 160
          best=d
        }
      }
    }
    return loaded||!camera?Math.sqrt(best):Infinity
  }
  const streets=new Float32Array(slots.length)
  // One grey sample per 64 metres. Unlike the near coast this survey
  // stays fixed when a tile leaves the view or the player moves inland.
  const sheet=new T.DataTexture(new Uint8Array(1),1,1,T.RedFormat)
  sheet.magFilter=sheet.minFilter=T.LinearFilter
  sheet.unpackAlignment=1
  sheet.needsUpdate=true
  const region=four(),winterMap=texture(sheet)
  // The same without the currents under bridges. Plates of ice drift through there too. Only Ultra draws them.
  const calm=initialLevel.deep?new T.DataTexture(new Uint8Array(1),1,1,T.RedFormat):undefined,calmMap=calm&&texture(calm)
  if(calm){
    calm.magFilter=calm.minFilter=T.LinearFilter
    calm.unpackAlignment=1
    calm.needsUpdate=true
  }
  // Where the sea is, one grey sample per 32 metres.
  const far=new T.DataTexture(new Uint8Array(1),1,1,T.RedFormat),farWater=texture(far),farRegion=four()
  far.magFilter=far.minFilter=T.LinearFilter
  far.unpackAlignment=1
  far.needsUpdate=true
  let relief:RegionalRelief|undefined
  function survey(land:RegionalRelief,bridges:readonly Bridge[],
    sites:readonly {x:number;z:number;yaw:number;winterPassage?:number}[]=[]){
    if(!land.regional)return
    relief=land
    const width=Math.ceil(land.columns/8),height=Math.ceil(land.rows/8),step=land.step*8
    const [west,north]=land.bounds,stride=Math.ceil(land.columns/4)
    const data=new Uint8Array(width*height),rows=new Uint8Array(data.length)
    // Count raised ground half a kilometre in each direction. Two sliding
    // sums keep setup linear in the number of cells.
    const r=Math.round(512/step),side=2*r+1
    for(let z=0;z<height;z++){
      const dry=(x:number)=>x>=0&&x<width&&land.hills[4*(z*stride+x)]>16?1:0
      let n=0
      for(let x=-r;x<width;x++){
        n+=dry(x+r)-dry(x-r-1)
        if(x>=0)rows[z*width+x]=n
      }
    }
    for(let x=0;x<width;x++){
      let n=0
      for(let z=-r;z<height;z++){
        n+=(rows[(z+r)*width+x]??0)-(rows[(z-r-1)*width+x]??0)
        if(z>=0)data[z*width+x]=Math.round(255*n/(side*side))
      }
    }
    if(calm){
      calm.image={data:data.slice(),width,height}
      calm.needsUpdate=true
    }
    function open(x:number,z:number){
      const a=Math.round((x-west)/step),b=Math.round((z-north)/step)
      if(a>=0&&a<width&&b>=0&&b<height)data[b*width+a]=0
    }
    // A constriction under a bridge carries a current even in a quiet bay.
    for(const {points} of bridges)for(let i=1;i<points.length;i++){
      const [x,,z]=points[i-1],[u,,v]=points[i]
      const count=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/(step*.4)))
      for(let j=0;j<=count;j++)open(x+(u-x)*j/count,z+(v-z)*j/count)
    }
    // Keep the full swept hull of a winter vessel between open samples.
    // The sea interpolates between four of them at any point in its run.
    for(const {x,z,yaw,winterPassage:reach} of sites)if(reach){
      const count=Math.ceil(2*reach/(step*.4))
      for(let j=0;j<=count;j++){
        const along=reach*(2*j/count-1)
        const u=x+Math.sin(yaw)*along,v=z+Math.cos(yaw)*along
        for(const a of [-.5,.5])for(const b of [-.5,.5])open(u+a*step,v+b*step)
      }
    }
    sheet.image={data,width,height}
    sheet.needsUpdate=true
    const across=Math.ceil(land.columns/4),down=Math.ceil(land.rows/4)
    far.image={data:Uint8Array.from({length:across*down},(_,n)=>land.hills[2*n]<=16?255:0),width:across,height:down}
    far.needsUpdate=true
    farRegion.value.set(west-step/4,north-step/4,2/(step*across),2/(step*down))
    region.value.set(west-step/2,north-step/2,1/(step*width),1/(step*height))
  }
  let share=0,fresh=1,delayed=false,inView=false
  const uniforms={land:texture(map),landFrom:pair(NaN,NaN),underground:flag()}
  // Drop the parts of the sea that lie inside the ground, for an eye that is down there itself.
  const cell=floor(positionWorld.xz.div(CELL)),at=cell.sub(uniforms.landFrom),wrap=(v:Node<'float'>)=>int(v).bitAnd(int(WIDTH-1))
  const known=at.x.greaterThanEqual(0).and(at.y.greaterThanEqual(0)).and(at.x.lessThan(WIDTH)).and(at.y.lessThan(WIDTH))
  const solid=(uniforms.land.load(ivec2(wrap(cell.x),wrap(cell.y))) as unknown as Node<'vec4'>).r.greaterThan(.5)
  const above:Keep=uniforms.underground.and(known).and(solid).not()
  let ci=NaN,ck=NaN,seen=NaN
  let outside:ReturnType<typeof keepOutside>|undefined
  return {
    uniforms,
    /** How far the water is and where, and how much of a city there is. */
    surroundings(p:{x:number;y:number;z:number}){
      // Blend neighbouring surveys so a street does not end at a tile seam.
      let sum=0,weight=0
      for(let n=0;n<slots.length;n++){
        const tile=slots[n]
        if(!tile)continue
        const dx=(tile.i+.5)*SIZE-p.x,dz=(tile.k+.5)*SIZE-p.z
        const w=Math.max(0,1-(dx*dx+dz*dz)/(SIZE*SIZE*1.6))
        sum+=w*streets[n]
        weight+=w
      }
      return {distance:Math.hypot(nearestWater(p),p.y-level),water:nearest,density:weight?sum/weight:0}
    },
    // A missed refresh can leave an old shore in the texture for many
    // frames. Fade towards the sky until the next scheduled draw.
    freshness(dt:number,draw:boolean,missed:boolean,cut:boolean){
      if(draw)delayed=false
      else if(missed)delayed=true
      const target=delayed?0:1
      fresh=cut?1:fresh+(target-fresh)*(1-Math.exp(-4*dt))
      return fresh
    },
    get waterInView(){return inView},
    mirror(camera:T.PerspectiveCamera,dt:number,cut:boolean){
      const distance=camera.position.y<.3?Infinity:nearestWater(camera.position,camera)
      inView=distance<MIRROR_REACH
      if(!Number.isFinite(distance)){share=0;return 0}
      const target=smooth((MIRROR_REACH-distance)/(MIRROR_REACH-160))
      // A camera cut has no previous picture to blend from.
      share=cut?target:share+(target-share)*(1-Math.exp(-4*dt))
      if(share<.001)share=0
      return share
    },
    survey,
    /** How much of the sea around a place in the world is open, from 0 to 1. Ice closes it in sheltered bays. */
    water(at:Node<'vec2'>){
      const cell=at.div(CELL),q=cell.sub(uniforms.landFrom),inside=q.x.greaterThan(2).and(q.y.greaterThan(2)).and(q.x.lessThan(WIDTH-2)).and(q.y.lessThan(WIDTH-2))
      const shore=smoothstep(.2,.6,farWater.sample(at.sub(farRegion.xy).mul(farRegion.zw)).level(float(0)).r)
      const land=select(inside,(uniforms.land.sample(cell.div(WIDTH)) as unknown as TextureNode).level(float(2)).r,0)
      const frozen=smoothstep(.31,.45,winterMap.sample(at.sub(region.xy).mul(region.zw)).level(float(0)).r)
      return shore.mul(smoothstep(.15,.75,land).oneMinus()).mul(frozen.oneMinus())
    },
    shelter:(at:Node<'vec2'>=positionWorld.xz)=>winterMap.sample(at.sub(region.xy).mul(region.zw)).level(float(0)).r,
    /** The same where currents keep the ice in pieces. */
    drift:(at:Node<'vec2'>)=>(calmMap??winterMap).sample(at.sub(region.xy).mul(region.zw)).level(float(0)).r,
    /** Whether the sea is open at a place: to 12 m where the city is loaded, and as the relief of the region has it farther out. */
    open(x:number,z:number){
      const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE),n=(k&SPAN-1)*SPAN+(i&SPAN-1),tile=slots[n]
      if(tile?.i===i&&tile.k===k)return !!(water[n*16+Math.floor((z-k*SIZE)/12)]>>Math.floor((x-i*SIZE)/12)&1)
      if(!relief)return false
      const {hills,step,bounds:[west,north],columns,rows}=relief,wide=Math.ceil(columns/4),a=Math.round((x-west)/(step*4)),b=Math.round((z-north)/(step*4))
      return a>=0&&b>=0&&a<wide&&b<Math.ceil(rows/4)&&hills[2*(b*wide+a)]<=16
    },
    /** Require loaded water and a margin inside the irregular sheet edge.
     * Callers still check the whole footprint for obstructions. */
    iceLevel(x:number,z:number,season:string){
      if(season!=='winter')return
      const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE),tile=slots[(k&SPAN-1)*SPAN+(i&SPAN-1)]
      if(tile?.i!==i||tile.k!==k||tile.h[Math.floor(z-k*SIZE)*(SIZE+1)+Math.floor(x-i*SIZE)]>=level*100)return
      const {data,width,height}=sheet.image,m=region.value
      const u=(x-m.x)*m.z*width-.5,v=(z-m.y)*m.w*height-.5,a=Math.floor(u),b=Math.floor(v)
      if(!data||a<0||b<0||a+1>=width||b+1>=height)return
      const row=(k:number)=>data[k*width+a]*(1-u+a)+data[k*width+a+1]*(u-a)
      if(row(b)*(1-v+b)+row(b+1)*(v-b)>=255*(ICE_COVER+.06))return level
    },
    coast(radius:number,at:Node<'vec2'>=positionWorld.xz){
      const uv=at.div(CELL*WIDTH)
      const area=(uniforms.land.sample(uv) as unknown as TextureNode).level(float(Math.log2(radius/CELL))) as unknown as Node<'vec4'>
      return known.select(area,vec4(0))
    },
    /** Cuts other hollows from now on, for stations that open later. */
    reopen(hollows:readonly Hollow[]){outside?.redraw(hollows)},
    /** True where the sea stays, with the openings that stations ask for in `cuts`, and outside `hollows`. */
    sea(cuts:string,hollows?:readonly Hollow[]):Keep{
      outside=hollows&&keepOutside(hollows,level)
      const masks=[openings()(cuts),outside?.keep??null].filter(m=>m!==null)
      return masks.reduceRight((rest,mask)=>mask.and(rest),above)
    },
    /** Call each frame. The map only changes when the eye or the city has moved on by a tile. */
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:Ground}>,version:number,underground:boolean,sealed=false){
      uniforms.underground.value=underground
      const i0=Math.floor(eye.x/SIZE)-SPAN/2,k0=Math.floor(eye.z/SIZE)-SPAN/2
      if(i0===ci&&k0===ck&&version===seen)return
      ci=i0;ck=k0;seen=version
      uniforms.landFrom.value.set(i0*PER,k0*PER)
      let changed=false
      for(let i=i0;i<i0+SPAN;i++)for(let k=k0;k<k0+SPAN;k++){
        // Each tile keeps its place in the texture while the eye moves.
        const col=i&SPAN-1,row=k&SPAN-1,n=row*SPAN+col,tile=active.get(i+'_'+k)?.tile
        if(slots[n]===tile)continue
        // Below a closed roof the sea is hidden. Catch up one tile at a time,
        // and finish the whole map at once if the sky comes into view.
        if(sealed&&changed){seen=NaN;map.needsUpdate=true;return}
        slots[n]=tile
        changed=true
        const offset=row*PER*WIDTH+col*PER
        water.fill(0,n*16,n*16+16)
        if(tile){
          paintBank(tile,level*100,data,offset,dry)
          // Sample carriageway cover every 12 m alongside the shore survey.
          const {ground,dim,factor}=tile
          let roads=0
          if(ground&&dim&&factor)for(let z=6;z<SIZE;z+=12)for(let x=6;x<SIZE;x+=12){
            const id=ground[(z*factor+1)*dim+x*factor+1]
            if(id===7||id===22||id===25)roads++
          }
          streets[n]=Math.min(1,roads/64+(tile.buildings?.length??0)/50)
          for(let row=0;row<PER;row++)for(let col=0;col<PER;col++){
            if(!dry[row*PER+col]&&tile.h[(row*CELL+1)*(SIZE+1)+col*CELL+1]<level*100)
              water[n*16+(row>>2)]|=1<<(col>>2)
          }
        }else for(let r=0;r<PER;r++)data.fill(0,4*(offset+r*WIDTH),4*(offset+r*WIDTH+PER))
      }
      if(changed)map.needsUpdate=true
    },
    dispose(){sheet.dispose();calm?.dispose();far.dispose();map.dispose()}
  }
}
