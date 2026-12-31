import * as T from 'three'
import {normalWorldGeometry} from 'three/tsl'
import {LitMaterial} from '../../../render/gpu/lit.js'
import {steady} from '../../../render/gpu/nodes.js'
import type {SkyUniforms} from '../../../render/weather.js'
import {masonryLight} from '../facade.js'
import {carved} from '../masonry.js'
import {initialLevel} from '../../../render/levels.js'
import {SOAKS} from '../../../render/soak.js'
import {packCopies} from '../../../render/packed.js'
import {modelled} from '../../../render/models.js'
import {buildingKit} from '../index.js'
import {coursed} from '../residential/districts.js'
import {limed} from '../residential/units.js'
import {displays,type DisplayCase} from './display.js'
import {survey,type SurveyBuilding} from './survey.js'
import {generatedRows,streetRows,streetSign,type StreetRow} from '../shopfronts/model.js'
import {finite,record} from '../../../core/rc.js'
import type {Building,Tile} from '../../ground/spatial.js'

interface KivitaloBuilding extends Building,SurveyBuilding {
  id:string
  base:number
  year:number
  seed:number
  ratu?:number|null
  landmark?:string|null
}
type Bay=ReturnType<ReturnType<typeof survey<KivitaloBuilding>>>[number]['bays'][number]
type Batch=ReturnType<typeof batch>
type Glass=ReturnType<typeof bayGlass>
type Colour=number|T.Color
type SurveyTile=Pick<Tile,'x'|'z'|'key'> & {buildings:KivitaloBuilding[]}

function surveyed(value:Building):value is KivitaloBuilding {
  const {base,seed,year,ratu,landmark}=value
  return finite(base)&&finite(seed)&&finite(year)
    &&(ratu==null||finite(ratu))&&(landmark==null||typeof landmark==='string')
}


const brass=0xbb9258,iron=0x32383b,granite=0x716860,cream=0xede4cf
// Phones draw no shadow under a sill, so its underside is painted dark there.
const zinc=initialLevel.compact?iron:0x848b8d,dark=initialLevel.compact?.34:.74
const sides=[-1,1]

// Cache matrices in a flat arena. All returns, hoods and arch segments share
// one unit cube and a single material, including sloping and splayed pieces.
function batch(cube:T.BoxGeometry,material:T.Material){
  const m=new T.Matrix4(),c=new T.Color()
  let data=new Float32Array(19*512),n=0
  function box(x:number,y:number,z:number,dx:number,dz:number,w:number,h:number,d:number,tint:Colour,angle=0){
    const a=Math.cos(angle),b=Math.sin(angle)
    m.set(dx*a*w,-dx*b*h,-dz*d,x,b*w,a*h,0,y,dz*a*w,-dz*b*h,dx*d,z,0,0,0,1)
    if(n*19===data.length){
      const next=new Float32Array(data.length*2)
      next.set(data);data=next
    }
    m.toArray(data,n*19)
    c.set(tint).toArray(data,n*19+16)
    n++
  }
  function finish(){
    if(!n)return
    const mesh=new T.InstancedMesh(cube,material,n)
    for(let i=0;i<n;i++){
      mesh.setMatrixAt(i,m.fromArray(data,i*19))
      mesh.setColorAt(i,c.fromArray(data,i*19+16))
    }
    if(initialLevel.compact)packCopies(mesh)
    mesh.receiveShadow=true
    return mesh
  }
  return {box,finish}
}

// Streetfront owns the whole depth of every furnished opening, including
// projecting signs. Use world distances so curved and split walls work too.
function reserved(rows:readonly StreetRow[],X:number,Z:number,w:number){
  let y=-Infinity
  for(const row of rows){
    const [x,z,u,v]=row.wall,l=Math.hypot(u-x,v-z)
    const along=((X-x)*(u-x)+(Z-z)*(v-z))/l
    if(Math.abs((X-x)*(v-z)-(Z-z)*(u-x))>l*1.35)continue
    for(const shop of row.shops)if(Math.abs(along-shop.x)<w+shop.width/2+.24)y=Math.max(y,shop.y+3.68)
    for(const door of row.doors)if(Math.abs(along-door.x)<w+1)y=Math.max(y,door.y+2.7)
    const sign=streetSign(row)
    // Trim reaches past its own window.
    if(sign&&Math.abs(along-sign.x)<w+sign.width/2+.3)y=Math.max(y,sign.y+sign.height/2+.05)
  }
  return y
}

function elevation({p,i,X,Z,top,ground,point,levelEdge,admitted}:Bay,b:KivitaloBuilding,rows:readonly StreetRow[]|undefined,near:boolean,draw:Batch,glazing:Glass|undefined,cases:DisplayCase[]){
  const {nx,nz,pitch:w,levels,step:h,count,style}=p
  const jugend=style===6,classic=style===5||style===3,office=style===11
  const palace=classic||jugend,early=b.year<1931&&!palace
  const stone=b.facade==='stone',brick=b.facade==='brick'
  const hall=b.ratu===2112,fluted=b.ratu===289||b.ratu===295||b.ratu===362
  const wall=new T.Color().fromArray(p.wall)
  const trim=wall.clone().lerp(new T.Color(cream),hall?.89:classic?.75:stone?.32:early?.56:jugend?.47:.39)
  // Piers age with their wall. Cream ones beside a worn wall flicker like a fence as a tram goes by.
  if(modelled()&&!hall)trim.copy(limed(trim,wall))
  const shade=wall.clone().multiplyScalar(dark),shadow=initialLevel.compact?0x62574c:shade
  const frame=jugend||office?iron:classic?0xd4c4a4:0xbcb5a7
  // Without a streetfront manifest, leave the entire shop storey alone.
  const cap=rows?reserved(rows,X,Z,w/2):b.base+p.step
  const y0=b.base,H=Math.min(top,y0+h*levels)
  // Kaisaniemenkatu 7 has two basement tiers in its municipal envelope.
  const first=b.ratu===360?2:1
  const line=y0+h*first
  if(H<line+.8)return
  function box(x:number,y:number,width:number,height:number,depth:number,col:Colour,back=-.014,angle=0){
    const t=(depth+back)*.5
    const origin=back>.5?{x:X,z:Z}:point(y)
    draw.box(origin.x+x*nz+t*nx,y,origin.z-x*nx+t*nz,nz,-nx,width,height,depth-back,col,angle)
  }
  function slope(a:number,y:number,u:number,v:number,t:number,d:number,col:Colour,back=-.01){
    box((a+u)/2,(y+v)/2,Math.hypot(u-a,v-y)+.012,t,d,col,back,Math.atan2(v-y,u-a))
  }
  function band(y:number,t:number,d:number,col:Colour){box(0,y,w-.003,t,d,col)}
  const cornice=palace?.57:early?.43:office?.17:.31
  // Cut diagonals at setbacks are not eaves. Do not follow a descending
  // edge with a stair of short cornices through the shader's window rows.
  if(H>y0+h*levels-.18||levelEdge&&H-line>2*h){
    band(H-.105,.19,cornice,office?zinc:trim)
    band(H-.275,.152,cornice*.73,shade)
    if(palace||early){
      band(H-.4,.16,.17,trim)
      if(near&&early&&!fluted)band(H-.561,.074,.142,shade)
      if(near&&classic)for(let j=-2;j<=2;j++)box(j*w/5,H-.38,.19,.24,.31,trim)
    }
  }
  // A belt goes on over a shop. Its board may cover the lower part.
  function belt(low:number,top:number,d:number,col:Colour){
    const from=modelled()?low:Math.max(low,cap+.01)
    if(top-from>.05)band((from+top)/2,top-from,d,col)
  }
  if(modelled()&&coursed({...b,top}).course){
    // The moulding of trim.ts runs along the whole front.
  }else if(b.ratu===360){
    belt(line+h-.135,line+h+.135,.25,trim)
    belt(line+h-.235,line+h-.135,.18,shade)
  }else{
    belt(line-.05,line+.14,office?.14:.29,office?modelled()?wall.clone().multiplyScalar(.72):iron:trim)
    belt(line-.138,line-.055,.18,shadow)
  }
  const pier=hall||fluted||stone||classic&&i%3===0||early&&i%4===0
  if(pier&&b.ratu!==231&&H>cap+1&&i>0&&H-line>1.3){
    const a=Math.max(line+.14,cap+.02),t=H-.485,width=hall?.51:stone?.34:.38
    box(-w/2,(a+t)/2,width,t-a,.20,hall?cream:trim)
    if(near&&!stone){
      box(-w/2,(a+t)/2,width*.54,t-a-.34,.227,hall?trim:wall,.19)
      box(-w/2,a+.13,width+.13,.26,.27,trim)
      box(-w/2,t-.1,width+.18,.20,.30,trim)
    }
  }
  const oriel=glazing&&line+.18>cap&&((b.ratu===379&&i===Math.floor(count/2))||
    (b.ratu===305&&count>=6&&i===2)||(b.ratu===231&&count===15&&(i===2||i===count-3)&&nz<-.9))
  // End the projection in a solid spandrel. A clipped top row stays flush.
  const endFloor=Math.min(levels,Math.floor((H-y0+.06)/h))
  const orielTop=y0+endFloor*h-.35
  if(oriel){
    const a=line+.2,t=orielTop,face=.346*w
    const rise=.72,run=w*.46-face
    for(const s of sides){
      const x=s*(face+run/2),angle=Math.atan2(-s*rise,run)
      const dx=nz*Math.cos(angle)+nx*Math.sin(angle),dz=-nx*Math.cos(angle)+nz*Math.sin(angle)
      const ox=X+x*nz+.35*nx,oz=Z-x*nx+.35*nz
      draw.box(ox,(t+a)/2,oz,dx,dz,Math.hypot(run,rise)+.075,t-a,.085,trim)
      if(near)for(let k=first;k<endFloor;k++){
        const mid=y0+h*(k+.49)
        draw.box(ox-.053*dz,mid,oz+.053*dx,dx,dz,.49,h*.51,.047,iron)
        cases.push({x:ox-.082*dz,y:mid,z:oz+.082*dx,nx:-dz,nz:dx,w:.41,h:h*.51-.08,arch:0,id:i*4+k,house:b.seed})
        draw.box(ox-.08*dz,mid+h*.12,oz+.08*dx,dx,dz,.53,.06,.045,trim)
      }
      box(s*(face-.04),(t+a)/2,.097,t-a,.805,trim,.68)
    }
    glazing.front(p,b,i,X,Z,a,t,face,rise)
    box(0,a,w*.86,.26,.76,shade)
    box(0,a+.16,w*.88,.12,.81,trim)
    box(0,t,w*.85,.18,.84,iron)
    const peak=endFloor===levels?1.18:.85
    for(const s of sides)slope(0,t+peak,s*w*.42,t+.1,.13,.83,iron)
    glazing.gable(X,Z,p,t+.065,w*.42,.74,trim,peak-.065)
    box(0,t+.34,.23,.23,.794,iron,.737,Math.PI/4)
    for(const s of sides)box(s*.60,a-.185,.22,.21,.53,trim)
  }
  for(let j=first;j<levels;j++){
    const floor=y0+h*j,sill=floor+.225*h,head=floor+h*(classic?(style===3?.812:.777):jugend?.824:office?.871:.766)
    if(head>H-.09||sill-.23<cap)continue
    if(!admitted[j])continue
    // Windows with models bring their own trim.
    if(modelled()&&!(oriel&&j<endFloor))continue
    const r=w*(jugend||style===5?.244:style===3?.258:office?.441:style===2?.284:.301)
    const d=oriel&&j<endFloor?.72:0,arch=jugend&&j===levels-1
    if(b.ratu===360&&j===first){
      band(sill-.48,.74,.092,granite)
      band(sill-.16,.075,.164,zinc)
      for(const s of sides)box(s*(r+.09),(sill+head)/2,.15,head-sill,.176,trim)
    }
    if(!office)box(0,sill-.073,2*r+.35,.155,d+(palace?.29:.226),palace?trim:stone?shade:frame,d-.01)
    if(!near)continue
    if(!office)box(0,sill-.206,2*r+.22,.106,d+.116,shade,d-.013)
    if((fluted||hall||stone)&&j>1){
      const bottom=floor-h*(hall?.176:.234)+.15
      const t=sill-.23
      box(0,(bottom+t)/2,2*r-.06,t-bottom,.042,hall?shade:wall.clone().multiplyScalar(.79))
      if(hall||b.ratu===289)for(const s of sides)box(s*r*.77,(bottom+t)/2,.075,t-bottom,.068,trim)
    }
    const topY=arch?head-.175*h:head
    if(!initialLevel.compact&&!office&&!arch&&!oriel){
      const cross=floor+h*.61
      const sash=stone||early?0x514b44:0xe6e1d7
      box(0,(sill+head)/2,.066,head-sill,.055,sash)
      box(0,cross,2*r,.072,.062,sash)
      // A sloped flashing overlaps the lower frame and shields the render.
      box(0,sill+.018,2*r+.26,.045,.30,zinc)
    }
    for(const s of sides)box(s*(r+.048),(sill+topY)/2,.106,topY-sill+.035,d+(palace?.232:.188),trim,d-.012)
    if(classic||jugend){
      for(const s of sides)box(s*(r-.028),(sill+topY)/2,.048,topY-sill,d+.073,frame,d-.011)
    }
    if(arch){
      for(let q=0;q<10;q++){
        const a=q*Math.PI/10,t=a+Math.PI/10
        slope((r+.05)*Math.cos(a),topY+(.175*h+.055)*Math.sin(a),(r+.05)*Math.cos(t),topY+(.175*h+.055)*Math.sin(t),.11,d+.14,trim,d-.01)
      }
    }else if(!office){
      box(0,head+.062,2*r+.2,.126,d+.185,palace?trim:shade,d-.012)
      if(!oriel&&(classic||b.ratu===379)&&j<=2){
        for(const s of sides)box(s*(r-.08),head+.075,.16,.22,.187,trim)

        for(const s of sides)slope(0,head+.39,s*(r+.23),head+.17,.115,.246,trim)
        box(0,head+.14,2*r+.53,.092,.22,trim)
      }else if(!oriel&&j===1&&early)box(0,head+.14,2*r+.37,.11,.21,trim)
    }
  }
  // The street floor has windows with models too, or a real shop front.
  if(modelled()||!near||!ground||!admitted[0]||b.ratu===360||cap>y0||style===3||style===2||count<2)return
  const entry=i===Math.floor(count*.51),r=w*(entry?.32:.417)
  const sill=y0+h*(entry?.012:.103),head=y0+h*.85,stop=palace?head-h*.175:head
  if(!entry)band(y0+.05*h,.105*h,.143,granite)
  const sash=brick?0x443630:iron
  if(!entry){
    const y=(sill+head)/2,o=point(y)
    cases.push({x:o.x+nx*.036,y,z:o.z+nz*.036,nx,nz,w:r*2,h:head-sill,
      arch:palace?.175*h/(head-sill):0,id:b.seed+i,house:b.seed})
  }
  if(!office){
    // Recessed skirting and weather bar at the point of contact.
    box(0,sill+.185,2*r,.044,.155,brass)
    if(entry){
      for(const s of sides){
        box(s*r*.49,sill+.42,r-.14,.51,.062,0x513426)
        box(s*r*.49,sill+.42,r-.27,.39,.084,0x684431)
      }
    }
  }
  for(const s of sides){
    box(s*(r+.044),(sill+stop)/2,.112,stop-sill,.138,sash)
    if(entry){
      box(s*.105,y0+1.13,.036,.48,.176,brass,.135)
      for(const a of sides)box(s*.105,y0+1.13+.195*a,.044,.044,.172,brass)
    }
  }
  box(0,(sill+head)/2,.094,head-sill,.11,sash)
  box(0,y0+h*.727,r*1.96,.084,.124,sash)
  box(0,sill+.098,2*r,.19,.151,entry?brass:sash)
  if(palace)for(let q=0;q<12;q++){
    const a=q*Math.PI/12,t=a+Math.PI/12
    slope((r+.055)*Math.cos(a),stop+(.175*h+.05)*Math.sin(a),(r+.055)*Math.cos(t),stop+(.175*h+.05)*Math.sin(t),.128,.168,trim)
  }
  else box(0,head+.04,r*2+.2,.098,.127,sash)
  band(y0+h*.965,.044,.176,brass)
}

// Retain the game's reflective and illuminated panes on projected fronts.
function bayGlass(material:T.Material){
  const pos:number[]=[],rgb:number[]=[],normal:number[]=[],field:number[]=[],type:number[]=[]
  function front(p:Bay['p'],b:KivitaloBuilding,i:number,X:number,Z:number,a:number,t:number,r:number,d:number){
    for(const [s,y] of [[-1,a],[1,a],[1,t],[-1,a],[1,t],[-1,t]]){
      pos.push(X+p.nx*d+s*r*p.nz,y,Z+p.nz*d-s*r*p.nx)
      rgb.push(...p.wall);normal.push(p.nx,0,p.nz)
      field.push(i+.5+s*r/p.pitch,(y-b.base)/p.step,p.levels,p.count)
      type.push(p.style,b.seed%251,0,1)
    }
  }
  function gable(X:number,Z:number,p:Bay['p'],y:number,r:number,d:number,trim:T.Color,height:number){
    for(const [s,h,t] of [[-r,0,d],[r,0,d],[0,height,d]]){
      pos.push(X+p.nx*t+s*p.nz,y+h,Z+p.nz*t-s*p.nx)
      rgb.push(trim.r,trim.g,trim.b);normal.push(p.nx,0,p.nz)
      field.push(0,1,1,0);type.push(0,0,0,1)
    }
  }
  function finish(){
    if(!pos.length)return
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',pos,3],['normal',normal,3],['color',rgb,3],['fieldInfo',field,4],['houseInfo',type,4]] as const)
      g.setAttribute(name,new T.Float32BufferAttribute(data,size))
    const m=new T.Mesh(g,material)
    m.receiveShadow=true
    return m
  }
  return {front,gable,finish}
}

export function createKivitalo(data?:unknown,plaster?:T.Material,replacements?:ReadonlySet<string>,sky?:SkyUniforms&{grains:{value:T.Texture}}){
  const builder=buildingKit({},replacements),plan=survey<KivitaloBuilding>(builder),shops=displays(sky)
  const fronts=record(data)?data:undefined
  const cache=new WeakMap<Tile,SurveyTile>()
  const cube=new T.BoxGeometry()
  const material=sky?steady(Object.assign(new LitMaterial(light=>masonryLight(light,sky,normalWorldGeometry)),{dry:true},carved(sky.grains.value,SOAKS.concrete)),sky.grains.value):new T.MeshLambertMaterial()
  function makeTile(tile:Tile,level:number){
    if(level>1)return null
    let measured=cache.get(tile)
    if(!measured){
      measured={x:tile.x,z:tile.z,key:tile.key,buildings:tile.buildings.filter(surveyed)}
      cache.set(tile,measured)
    }
    const houses=plan(measured)
    if(!houses.length)return null
    const cases:DisplayCase[]=[],draws=batch(cube,material),glass=plaster&&bayGlass(plaster)
    for(const {b,bays} of houses){
      const rows=fronts&&(fronts[b.id]?streetRows(fronts[b.id]):generatedRows(tile,b))
      for(const bay of bays)elevation(bay,b,rows,level===0,draws,glass,cases)
    }
    const mesh=draws.finish()
    if(!mesh)return null
    const root=new T.Group(),windows=glass?.finish(),casesMesh=shops.make(cases)
    root.name='Kivitalot '+tile.key
    root.add(mesh)
    if(windows)root.add(windows)
    if(casesMesh)root.add(casesMesh)
    root.userData.dispose=()=>{mesh.dispose();windows?.geometry.dispose();casesMesh?.dispose()}
    return root
  }
  function dispose(){cube.dispose();material.dispose();builder.plaster.dispose();shops.dispose()}
  return {makeTile,update(){},dispose}
}
