import {mainsAt} from '../../../render/mains.js'
import {comesBack} from '../after-dark.js'
import * as T from 'three'
import type {Node} from 'three/webgpu'
import {attribute,float,floor,fract,materialEmissive,mod,normalWorldGeometry,output,normalGeometry,positionGeometry,positionWorld,select,smoothstep,varying,vec4} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {packPiece} from '../../../render/packed.js'
import {withPane,withSwap} from '../../../render/gpu/marks.js'
import {shareShaders} from '../../../render/gpu/forget.js'
import {LitMaterial,SheenMaterial} from '../../../render/gpu/lit.js'
import {blankDrawing,ownTexture,steady} from '../../../render/gpu/nodes.js'
import {tradeOf,TRADES} from './room.js'
import {NEXT,TAPED,shopPane} from './pane.js'
import {SIGNS,buildsOf,looksOf,type Awning,type Sign} from './looks.js'
import {scrawlOf,makeAtlas,tileLabels,type AtlasUV,type Note} from './atlas.js'
import {addressOf,awningOf,AWNING,displayPanels,eatery,frontLights,shopDoor,shopsOf,streetSign,type StreetRow} from './model.js'
import {classifyDistrict,DISTRICT_PROFILES} from '../residential/districts.js'
import {finite,record} from '../../../core/rc.js'
import type {ShopLight} from '../../../render/optics/lamps.js'
import {PLANS,createHours,guarded,lampAt} from '../../../render/shop-hours.js'
import type {SkyUniforms} from '../../../render/weather.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {createFitter,quarry,shifting,type Fitter,type createUnits} from '../residential/units.js'
import {ageOf,type Age} from '../residential/sashes.js'
import {HEAD,fitOut,freeSpot,houseDoor,type Cut,type Place,type Taken} from './fitout.js'
import {masonryLight} from '../facade.js'
import {evening} from '../masonry.js'
import {addLamplight} from '../../../render/lamplight.js'
import {dress} from '../../../render/dress.js'
import {ROLL,billow,furled} from './cloth.js'

type Point=[number,number,number]
type Batch=ReturnType<typeof batch>
type Atlas=Pick<ReturnType<typeof makeAtlas>,'panes'|'notes'> & {
  label(name:string,bg:number,face?:number):{uv:AtlasUV;blank:AtlasUV;aspect:number;ink:Batch}
}

const ivory=0xf6f3df, bronze=0xbd9254, iron=0x203138, stone=0x73695d
/** What the models are made of. */
const granite=0x9c9793,zinc=0x868a8d,linen=0xdad1c2

/** Shop windows and signs, each with a sheet of drawings of its own. */
class PrintMaterial extends LitMaterial {
  readonly dry=true
  constructor(readonly sheet:T.Texture){super()}
}
// Its rows are found through the repeat of the sheet, which Three heeds only for a texture that is not told where to look.
const drawing=ownTexture<PrintMaterial>(blankDrawing(),m=>m.sheet) as unknown as Node<'vec4'>
const sheetColour=drawing.rgb.mul(attribute<'vec3'>('color','vec3'))
const lamp=materialEmissive as unknown as Node<'vec3'>
const inkOutput=vec4(output.rgb,2)
const inkGlow=lamp.mul(sheetColour).mul(smoothstep(.35,.76,drawing.g))
/** The part of a shop that a pane looks into. The whole part of `code` is the trade and the rest a seed. `width`
 * also counts the panes of the shop, 64 m apart. */
interface Room {x0:number;x1:number;y0:number;y1:number;width:number;code:number}
const noRoom:Room={x0:0,x1:0,y0:0,y1:0,width:1,code:-1}
/** How much of a point is the middle of a sheet of cloth, and how much its loose edge. */
type Flow=readonly [belly:number,hem:number]
const firm:Flow=[0,0]
/** On High and Ultra awnings are cloth in the wind. */
const flies=()=>initialLevel.detail===2
function batch(moving=false,cloth=false){
  const flows:number[]=[]
  const slides:number[]=[],stands:number[]=[]
  /** What is drawn next comes and goes with the real front of a shop: it moves back by so many metres, or vanishes. */
  let own:{place:Place;back?:number}|undefined
  const pos:number[]=[],rgb:number[]=[],uv:number[]=[],plans:number[]=[],rooms:number[]=[],indices:number[]=[],color=new T.Color()
  /** What is drawn next belongs to an awning. Tells how far a point of it moves when it is rolled up. */
  let rolls:((p:Point)=>Point)|undefined
  function quad(a:Point,b:Point,c:Point,d:Point,paint:number,tex:AtlasUV=[0,0,1,1],plan=1,room?:Room,low=firm,high=firm){
    // Belly and hem share a number, and the rest is how far the point goes when the awning is rolled up.
    if(cloth)for(const [p,[belly,hem]] of [[a,low],[b,low],[c,high],[d,high]] as const)flows.push(Math.floor(hem*255)+belly*.99,...(rolls?.(p)??[0,0,0]))
    const i=pos.length/3
    pos.push(...a,...b,...c,...d)
    color.setHex(paint)
    for(let k=0;k<4;k++)rgb.push(color.r,color.g,color.b)
    uv.push(tex[0],tex[1],tex[2],tex[1],tex[2],tex[3],tex[0],tex[3])
    plans.push(plan,plan,plan,plan)
    if(moving){
      const {x,y,z}=own?.place.middle??{x:0,y:0,z:0},[ux,uz]=[b[0]-a[0],b[2]-a[2]],long=Math.hypot(ux,uz)||1,back=own?.back
      for(const p of [a,b,c,d]){
        stands.push(x,y,z,(own?.place.reach??0)*(back===undefined?1:-1))
        if(back===undefined)slides.push(x-p[0],y-p[1],z-p[2])
        else slides.push(uz/long*back,0,-ux/long*back)
      }
    }
    const {x0,x1,y0,y1,width,code}=room??noRoom
    rooms.push(x0,y0,width,code,x1,y0,width,code,x1,y1,width,code,x0,y1,width,code)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function mesh(material:T.Material,panes=false,names=false){
    if(!pos.length)return null
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(moving){
      g.setAttribute('slide',new T.Float32BufferAttribute(slides,3))
      g.setAttribute('stand',new T.Float32BufferAttribute(stands,4))
    }
    if(cloth)g.setAttribute('cloth',new T.Float32BufferAttribute(flows,4))
    if(panes||names)g.setAttribute('plan',new T.Float32BufferAttribute(plans,1))
    if(panes){
      g.setAttribute('room',new T.Float32BufferAttribute(rooms,4))
    }
    g.setIndex(indices)
    g.computeVertexNormals()
    const m=new T.Mesh(g,material)
    // Put the opaque frame in front of the room shader in the draw
    // order, and both before the building shell at -1.
    m.renderOrder=panes?-2:-3
    m.receiveShadow=true
    return m
  }
  return {quad,mesh,with(next?:{place:Place;back?:number}){own=next;rolls=undefined},roll(next?:typeof rolls){rolls=next}}
}

type Corners=readonly (readonly [x:number,z:number])[]
/** Whether a room with these corners lies in its house and meets no other. If so, it is taken. */
type Free=(room:Corners)=>boolean
function within(ring:Corners,[x,z]:readonly [number,number]){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}
/** Whether a line along one of the sides parts two rooms. */
const apart=(one:Corners,two:Corners)=>[one,two].some(([[x,z],...rest])=>rest.slice(0,2).some(([u,v])=>{
  const span=(room:Corners)=>room.map(([a,b])=>a*(u-x)+b*(v-z)),p=span(one),q=span(two)
  return Math.min(...p)>=Math.max(...q)||Math.min(...q)>=Math.max(...p)
}))
export const claim=(rings:Building['rings'],taken:Corners[]):Free=>room=>{
  if(!room.every(p=>rings.some(polygon=>polygon.filter(ring=>within(ring,p)).length%2===1))||taken.some(other=>!apart(room,other)))return false
  taken.push(room)
  return true
}

function display(kind:string,i:number,seed:number){
  switch(kind){
    case 'fast_food': case 'kiosk': return i%2?4:0
    case 'pub': return i%2?14:2
    case 'restaurant': case 'cafe': return (seed+i)%3
    case 'florist': return 3
    case 'music': return 9
    case 'hairdresser': case 'pet_grooming': case 'beauty': case 'massage': return 10+i%2
    case 'optician': return 12
    case 'pharmacy': return 13
    case 'kitchen': case 'casino': return 15
    default: return 4+(seed+i)%4
  }
}

function furnish(row:StreetRow,address:number,near:boolean,atlas:Atlas,solid:Batch,print:Batch,lights:ShopLight[],fitter?:Fitter,house?:{age:Age;seed:number},free?:Free,blades:Point[]=[]){
  const detailed=near&&!initialLevel.compact
  const [x0,z0,x1,z1]=row.wall
  const length=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/length,dz=(z1-z0)/length
  const districtProfile=DISTRICT_PROFILES[classifyDistrict({x:(x0+x1)/2,z:(z0+z1)/2})]
  const plinthColor=districtProfile.palette.plinth
  const pt=(x:number,y:number,d:number):Point=>[x0+dx*x-dz*d,y,z0+dz*x+dx*d]
  /** How the points of an awning move that rolls up to the height `top` on a wall. */
  const rolling=(wall:number,top:number)=>([x,y,z]:Point):Point=>{
    const back=((z-z0)*dx-(x-x0)*dz-wall)*(1-ROLL.deep)
    return [dz*back,(top-y)*(1-ROLL.high),-dx*back]
  }
  // Local +X reads left to right, +D points out into the street.
  function panel(x:number,y:number,d:number,w:number,h:number,paint:number,texture?:AtlasUV,dest=texture?print:solid,plan?:number,room?:Room){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2
    dest.quad(pt(l,b,d),pt(r,b,d),pt(r,t,d),pt(l,t,d),paint,texture,plan,room)
  }
  /** A stripe of an awning, from the bar at `out` and `high` up to the wall at `d` and `top`, with an edge that hangs down from the bar by `drop`. */
  function stripe(a:number,b:number,[out,high]:Flow,[d,top]:Flow,drop:number,paint:number){
    const rows=flies()?4:1,at=(t:number):Flow=>[out+(d-out)*t,high+(top-high)*t],belly=(t:number):Flow=>[Math.sin(Math.PI*t),0]
    for(let i=0;i<rows;i++){
      const [s,t]=[i/rows,(i+1)/rows],[d0,y0]=at(s),[d1,y1]=at(t)
      solid.quad(pt(a,y0,d0),pt(b,y0,d0),pt(b,y1,d1),pt(a,y1,d1),paint,undefined,undefined,undefined,belly(s),belly(t))
    }
    solid.quad(pt(a,high-drop,out),pt(b,high-drop,out),pt(b,high,out),pt(a,high,out),paint,undefined,undefined,undefined,[0,1],firm)
  }
  function box(x:number,y:number,d:number,w:number,h:number,depth:number,paint:number){
    panel(x,y,d,w,h,paint)
    if(!near)return
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,a=d-depth
    solid.quad(pt(l,b,a),pt(l,b,d),pt(l,t,d),pt(l,t,a),paint)
    solid.quad(pt(r,b,d),pt(r,b,a),pt(r,t,a),pt(r,t,d),paint)
    solid.quad(pt(l,t,d),pt(r,t,d),pt(r,t,a),pt(l,t,a),paint)
    solid.quad(pt(l,b,a),pt(r,b,a),pt(r,b,d),pt(l,b,d),paint)
  }
  /** A bar to pull a door open, held off it by two brackets. `d` is the front of the door. */
  function handle(x:number,y:number,d:number,h:number){
    if(!detailed)return box(x,y,d+.052,.026,h,.026,bronze)
    box(x,y,d+.066,.024,h,.024,bronze)
    for(const s of [-1,1])box(x,y+s*h*.38,d+.046,.018,.03,.046,iron)
  }
  /** The plan of the shop whose name is drawn. Streets and houses have none. */
  let plan=1
  function text(name:string,x:number,y:number,d:number,w:number,h:number,bg:number,face=0,tint=0xffffff){
    const s=atlas.label(name,bg,face)
    // A long name gets smaller letters and not narrower ones.
    const wide=Math.min(w,h*s.aspect)
    panel(x,y,d,wide,wide/s.aspect,tint,s.uv,s.ink,plan)
  }
  /** What stands for a real front from afar: the bars, boards and paint of scripts/models/shops.py without their mouldings. */
  function plainFront({cuts,entry,coat,low}:Cut,{x,y,width:w}:StreetRow['shops'][number],paint:number,timber:boolean,awning:Awning,sort:Sign,band:number){
    const bars=coat.getHex(),foot=timber?.12:low?.055:.255,sill=timber?.47:low?.1:.3,half=timber?.096:.057,last=cuts.length-1
    panel(x,y+(foot-.35)/2,.17,w,foot+.35,granite)
    for(const s of [-1,1])solid.quad(pt(x+s*w/2,y-.35,.08),pt(x+s*w/2,y-.35,.17),pt(x+s*w/2,y+foot,.17),pt(x+s*w/2,y+foot,.08),granite)
    for(let i=0;i<last;i++){
      const from=x+cuts[i],bay=cuts[i+1]-cuts[i],u=from+bay/2
      if(i===entry){
        box(u,y+2.195,.16,bay,.07,.06,bars)
        box(u,y+(timber?.25:.17),.18,bay,timber?.5:.34,.08,bars)
        for(const s of [-1,1])box(u+s*(bay/2-half-(timber?.05:.03)),y+1.1,.15,timber?.1:.06,2.2,.05,bars)
        continue
      }
      box(u,y+sill-.01,.25,bay,.09,.15,bars)
      if(!timber)continue
      panel(u,y+(foot+sill)/2,.18,bay,sill-foot,bars)
      box(u,y+2.14,.19,bay,.07,.09,bars)
      for(let k=1;k<6;k++)panel(from+half+(bay-2*half)*k/6,y+2.4,.12,.026,.46,bars)
    }
    panel(x,y+HEAD-half/2,.195,w,half,bars)
    for(const [i,cut] of cuts.entries()){
      const from=i?cut-half:cut,to=i<last?cut+half:cut
      box(x+(from+to)/2,y+HEAD/2,.2,to-from,HEAD,.1,bars)
    }
    const plate=SIGNS[sort],wall=sort==='board'?.27:.11
    if(sort!=='board')box(x,y+3.03,.1,w,.62,.1,band)
    if(sort!=='stone')box(x,y+plate.y,plate.out,w,plate.high,plate.out-.02,paint)
    if(sort==='board')box(x,y+3.34,.335,w,.06,.335,zinc)
    if(!awning)return
    const [high,out]=[y+HEAD-.42,1+wall],stripes=awning===1?1:11
    solid.roll(rolling(wall,y+HEAD))
    for(let j=0;j<stripes;j++){
      const a=x-w/2+j*w/stripes,b=a+w/stripes,cloth=j%2?linen:paint
      stripe(a,b,[out,high],[wall,y+HEAD],.19,cloth)
    }
    for(const s of [-1,1]){
      const u=x+s*(w/2-.07)
      solid.quad(pt(u,high-.09,.2),pt(u,high-.06,.2),pt(u,high,out),pt(u,high-.03,out),iron)
    }
    solid.roll()
  }
  // Let the sill follow the ground while the head of the glass stays level.
  const datum=row.shops[0]?.store?Math.max(...row.shops.map(s=>s.y)):0
  const looks=looksOf(row.shops),builds=buildsOf(row.shops,house?.age)
  for(const [section,shop] of row.shops.entries()){
    const look=looks[section]
    const {x,y,width:w,kind,name}=shop
    const rise=shop.store?datum-y:0
    const seed=Number(shop.id.slice(1))%5
    // Group departments in pairs of adjoining windows under one fascia.
    const goods=shop.store&&kind==='shop'?['books','clothes','florist'][(seed+Math.floor(section/2))%3]:kind
    const food=eatery(kind),code=tradeOf(goods,seed)+(Number(shop.id.slice(1))*.618+(shop.store?x*.27:0))%1*.98
    const awning=awningOf(row.shops,shop,detailed),build=builds[section]
    const {paint,face}=look
    // Wood mullions divide cafés and bookshops into narrow bays. A
    // dress window needs a wider, uninterrupted view of the display.
    const {timber}=build
    const span=(initialLevel.compact?2.5:timber?2.28:3.26)*(.87+address%7*.045)
    const left=x-w/2
    const panes=Math.max(1,Math.round(w/span)),own=frontLights(row,shop),light=PLANS*look.light
    plan=look.plan
    lights.push(...own)
    const real=fitter&&!shop.store&&w>1.5?fitOut(fitter,{width:w,count:panes,trade:Math.floor(code),kind,seed:address%9973+seed,paint,timber,awning,build,stone:quarry(house?.seed??address%997),look,grille:guarded(kind,Number(shop.id.slice(1))),chance:code%1,
      depth:(from,to)=>free?.([-1,1].flatMap(s=>[from,to].map(d=>{const [px,,pz]=pt(x+s*(w/2-.03),0,-d);return [px,pz] as const})))??false,
      door:shopDoor(row,shop),spot:(u,up=0)=>[...pt(x+u,y+up,0),dx,dz]}):undefined
    const lit=light+(real?.plan??lampAt(look.plan,(seed/4-.5)*w*.6))
    const cuts=real?.cuts.map(u=>x+u)??Array.from({length:panes+1},(_,i)=>left+i*w/panes),count=cuts.length-1
    const frame=timber?0x49332b:iron
    // Letters without a ground need a model behind them. Elsewhere they get a narrow board.
    const sort:Sign=build.sign==='stone'&&!real?'slim':build.sign,plate=SIGNS[sort],cloth=plate.out-.04,band=quarry(house?.seed??address%997).getHex()
    solid.with(real&&{place:real})
    print.with(real&&{place:real})
    if(real)plainFront(real,shop,paint,timber,awning,sort,band)
    else if(sort==='board'||shop.store)panel(x,y+1.49+rise/2,.085,w,3.54+rise,frame)
    else{
      panel(x,y+1.25,.085,w,3.06,frame)
      box(x,y+3.05,.1,w,.58,.1,band)
    }
    // A darker stone foot continues into the paving on a sloping street.
    if(near&&!real){
      const right=left+w
      panel(x,y-.11,.17,w,.42,stone)
      panel(x,y+.195,.17,w,.19,plinthColor)
      solid.quad(pt(left,y+.29,.17),pt(right,y+.29,.17),pt(right,y+.33,.11),pt(left,y+.33,.11),plinthColor)
      for(const u of [left,right])solid.quad(pt(u,y-.32,.08),pt(u,y-.32,.17),pt(u,y+.29,.17),pt(u,y+.29,.08),stone)
    }else if(!real)panel(x,y+.005,.14,w,.65,plinthColor)
    // The opening hours are on the glass of the door, or hang beside a door that nobody models.
    const edge=seed%2?count-1:0,hoursAt=edge===real?.entry?edge+(seed%2?-1:1):edge,hoursSpot=seed%2?cuts[hoursAt+1]-.26:cuts[hoursAt]+.26
    const onDoor=real?.entry!==undefined
    for(let i=0;i<count;i++){
      const bay=cuts[i+1]-cuts[i],u=cuts[i]+bay/2
      const pane=display(goods,i,shop.store?seed+section:seed)
      const [s,t,r,v]=atlas.panes[pane]
      const crop=(seed+i*3)%5*.009
      // The window sheet is twice as wide as it is high. Crop equal pixel distances.
      // Behind a real front with a room of its own there is nothing to paint.
      print.with(real&&(real.back?{place:real,back:real.back}:{place:real}))
      panel(u,y+1.52+rise/2,.10,bay-(real?0:.12),2.38+rise,0xffffff,[s+crop,t,r,v-2*crop],print,lit,
        {x0:cuts[i]-left+.06,x1:cuts[i+1]-left-.06,y0:.33,y1:2.71,width:w+NEXT*i,code})
      // Notices stay on the inside of the glass.
      print.with(real&&{place:real,back:.205+(i===real.entry?real.porch:0)})
      if(near){
        // Notices hang inside the glass, where somebody at the door or passing by reads them.
        const tape=(at:number,h:number,{uv,w,h:tall}:Note,wide=w)=>
          panel(at,y+h,.106,wide,tall*wide/w,0xffffff,uv,print,plan,{...noRoom,code:TAPED})
        const pick=(address*7+seed*13+i*29+section*17)%60,{posters,sale,cards,stickers,line}=atlas.notes,hours=atlas.notes.hours(kind),room=bay-.2
        const entrance=i===real?.entry
        // Paper never hides a figure, nor other paper. The painted figures of a simple shop have no known place.
        const taken:Taken[]=(real?.figures??[]).map(([middle,half])=>[x+middle,half])
        const hang=(at:number,h:number,note:Note)=>{
          const spot=real?freeSpot(at,u-room/2,u+room/2,note.w/2,taken):at
          if(spot===undefined)return
          tape(spot,h,note)
          taken.push([spot,note.w/2])
        }
        // Above the place of the handwritten note.
        if(entrance&&onDoor){
          const side=i?-1:1
          tape(u+side*.2,1.76,hours)
          // The handle is at the right end of every door.
          tape(u+bay/2-.24,1.17,stickers[0])
          for(let k=0,n=1+pick%3;k<n;k++)tape(u-bay/2+.21+k%2*.11,1.19-Math.floor(k/2)*.11,stickers[1+(pick+k)%(stickers.length-1)])
        }
        if(i===hoursAt&&!onDoor){
          tape(hoursSpot,1.62,hours)
          tape(hoursSpot,1.4,cards)
          taken.push([hoursSpot,.12])
        }
        if(room>.8&&pick%5<1&&!food&&!entrance){
          const side=pick%2?1:-1,at=u+side*(room/2-.3),first=posters[pick%posters.length]
          if(i===hoursAt)hang(u,1.5,first)
          else{
            hang(at,1.35+pick%4*.08,first)
            if(room>1.5&&pick%3===0)hang(at-side*.47,1.35+pick%4*.08+pick%7*.006,posters[(pick+2)%posters.length])
          }
        }
        if(kind==='empty'){
          // Brown paper and old newspapers behind the glass, put up in a hurry.
          solid.with(real&&{place:real,back:.19+(i===real.entry?real.porch:0)})
          for(let k=0,n=Math.max(1,Math.round(room/.62));k<n;k++){
            const wide=room/n,sag=(address*3+k*7+i*5)%6*.022
            panel(u-room/2+(k+.5)*wide,y+1.46-sag/2,.102+k%2*.003,wide+.03,2.2-sag,[0xb59f78,0xc4b08a,0xcfcabb,0xa9946f][(address+k+i)%4])
          }
          solid.with(real&&{place:real})
          continue
        }
        if(goods==='clothes'&&pick%4===1&&room>1&&!entrance)hang(u,1.95,sale)
        if(i===Math.floor((count-1)/2)&&room>1&&address%3)tape(u,food?1.02:2.06,line(kind),Math.min(1.7,room-.12))
        if(real)continue
        box(u,y+2.28+rise,.157,bay,.057,.06,frame)
        box(u,y+.32,.185,bay,.085,.10,bronze)
        panel(u,y+2.64+rise,.125,bay,.12,iron)
        panel(u,y+2.43+rise,.17,.044,.31,frame)
      }
    }
    // Neighbouring store sections share a jamb. Extend it down to the
    // lower of the two sills instead of drawing two coincident boxes.
    const first=shop.store&&section?1:0
    const door=near&&!shop.store?shopDoor(row,shop):undefined
    if(door&&(seed+section+address)%3){
      // Somebody wrote it by hand, so it hangs a little askew.
      const {uv,w:wide,h:tall}=atlas.notes.scrawls[scrawlOf(food||kind==='bakery',address+section*2+seed)],u=door.x-door.side*.2,h=y+1.42,lean=(address%5-2)*.012
      print.with(real&&{place:real,back:.205+real.porch})
      print.quad(pt(u-wide/2,h-tall/2-lean,.106),pt(u+wide/2,h-tall/2+lean,.106),pt(u+wide/2,h+tall/2+lean,.106),pt(u-wide/2,h+tall/2-lean,.106),0xffffff,uv,plan,{...noRoom,code:TAPED})
    }
    if(!real)for(let i=first;i<=count;i++){
      const u=cuts[i]
      const next=shop.store&&i===count?row.shops[section+1]:undefined
      const drop=next?Math.max(0,y-next.y):0
      box(u,y+1.51+(rise-drop)/2,.19,.115,2.51+rise+drop,.115,frame)
      if(near)panel(u,y+1.51+(rise-drop)/2,.195,.022,2.47+rise+drop,bronze)
    }
    // Set a glass entrance into one end of an unsurveyed shop. The
    // display and the door look into the same room through the transom.
    if(!real&&detailed&&shop.id.startsWith('v')&&w/count>1.55){
      const side=seed%2?1:-1,u=x+side*(w*.5-.66)
      box(u-side*.55,y+1.14,.24,.093,2.28,.14,frame)
      panel(u,y+2.25,.25,1.1,.11,frame)
      box(u,y+.19,.21,1.13,.38,.12,frame)
      box(u,y+.045,.31,1.14,.09,.22,stone)
      handle(u-side*.39,y+1.13,.17,.64)
    }
    if(shop.store){
      // A single shop follows the grade in short sections, with one
      // fascia, a sheltered pair of sliding doors and nested trolleys.
      box(x,datum+3.06,.27,w,.73,.22,paint)
      panel(x,datum+3.39,.28,w,.045,ivory)
      if(shop.store==='display')continue
      text(name.toLocaleUpperCase('fi'),x,datum+3.06,.29,w-.26,.52,paint)
      box(x,y+2.67,1.32,4.52,.18,1.24,iron)
      panel(x,y+2.69,1.33,4.52,.08,ivory)
      for(const side of [-1,1]){
        box(x+side*1.23,y+1.27,.23,.12,2.54,.18,iron)
        box(x+side*.62,y+.17,.24,1.18,.34,.14,iron)
        panel(x+side*.62,y+1.42,.25,1.17,.085,ivory)
      }
      box(x,y+1.27,.24,.085,2.54,.17,iron)
      if(detailed&&kind==='supermarket')for(let k=0;k<3;k++){
        const u=x+1.57+k*.25,d=.46+k*.21
        for(const h of [.16,.49,.79])box(u,y+h,d,.5,.035,.43,0x899091)
        for(const side of [-1,1]){
          box(u+side*.225,y+.53,d,.032,.8,.034,0x929996)
          box(u+side*.225,y+.095,d,.084,.15,.082,iron)
        }
        box(u,y+.94,d,.55,.062,.07,paint)
      }
      continue
    }
    const sign=look.capitals?name.toLocaleUpperCase('fi'):name
    if(!real){
      box(x,y+plate.y,plate.out,w,plate.high,plate.out-.02,paint)
      if(sort==='board')for(const at of [3.27,2.75])panel(x,y+at,.266,w,.029,bronze)
    }
    // It stays in its place, but loses its ground to the board of the model.
    const {ink}=atlas.label(sign,paint,face)
    ink.with(real&&{place:real,back:0})
    const tall=plate.letters*(look.capitals?1:1.17)
    // On stone the letters stand off the wall, dark at the edges that lie in their own shade.
    if(sort==='stone')for(const [k,d] of [.12,.134].entries())text(sign,x+.008*(2-k),y+plate.at-.008*(2-k),d,w-.5,tall,paint,face,0x15110d)
    text(sign,x,y+plate.at,sort==='stone'?.15:plate.out+.01,w-(sort==='stone'?.5:.28),tall,paint,face,sort==='stone'?build.ink:0xffffff)
    ink.with()
    if(near&&awning&&!real){
      solid.roll(rolling(Math.max(.03,cloth),y+2.74))
      const stripes=awning===1?1:Math.round(w/.45)|1
      for(let j=0;j<stripes;j++){
        const a=left+j*w/stripes,b=a+w/stripes,col=j%2?ivory:paint
        stripe(a,b,[AWNING.out,y+AWNING.high],[Math.max(.03,cloth),y+2.74],.22,col)
      }
      panel(x,y+AWNING.high-.01,1.215,w,.06,iron)
      const hem=y+AWNING.high-.228
      solid.quad(pt(left,hem,1.22),pt(left+w,hem,1.22),pt(left+w,hem+.036,1.22),pt(left,hem+.036,1.22),bronze,undefined,undefined,undefined,[0,1],[0,.86])
      if(detailed)for(const side of [-1,1]){
        const end=x+side*(w*.5-.09)
        solid.quad(pt(end,y+2.12,.2),pt(end,y+2.16,.2),pt(end,y+AWNING.high,1.22),pt(end,y+AWNING.high-.04,1.22),iron)
      }
    }
    solid.with()
    // A double-sided projecting blade, high enough for the pavement below. It hangs beside the board with the name, not in front of it.
    const beside=near&&look.blade&&w>(detailed?2.25:4)?[1,-1].map(side=>x+(address%2?side:-side)*(w/2+.14)).find(u=>u>.2&&u<length-.2&&
      ![...row.shops,...row.doors].some(o=>o!==shop&&Math.abs(o.x-u)<('width' in o?o.width/2:1)+.1)):undefined
    if(beside!==undefined){
      const u=beside,h=y+3.03
      blades.push(pt(u,h,1.2))
      box(u,h+.41,1.24,.055,.056,1.06,iron)
      box(u,h,1.21,.075,.72,.92,paint)
      const s=atlas.label(sign,paint,face)
      for(const side of [-1,1]){
        const v=u+side*.041,a=.75+side*.41,b=.75-side*.41
        const rise=Math.min(.21,.41/s.aspect)
        s.ink.quad(pt(v,h-rise,a),pt(v,h-rise,b),pt(v,h+rise,b),pt(v,h+rise,a),0xffffff,s.uv,plan)
      }
    }
  }
  solid.with()
  print.with()
  plan=1
  for(const {x,y,label} of row.doors){
    // The door of the house itself. Beside a tram it is a model of wood and glass in its stone frame.
    // Where the map has a shop in its place, the plain door stands in front of the glass.
    const real=fitter&&house&&!row.shops.some(s=>Math.abs(s.x-x)<s.width/2+.7)?houseDoor(fitter,house,(u,up=0)=>[...pt(x+u,y+up,0),dx,dz]):undefined
    solid.with(real&&{place:real})
    print.with(real&&{place:real})
    box(x,y+1.22,.092,1.67,2.66,.09,iron)
    panel(x,y+1.28,.103,1.39,2.26,0xffffff,atlas.panes[8])
    if(detailed){
      // A recessed door, with dark returns and a bright stone threshold.
      for(const side of [-1,1])box(x+side*.77,y+1.21,.34,.14,2.48,.26,plinthColor)
      box(x,y+2.44,.37,1.7,.12,.3,plinthColor)
      box(x,y+.045,.37,1.68,.09,.3,stone)
    }
    box(x,y+2.20,.145,1.48,.077,.05,bronze)
    box(x,y+1.11,.145,.072,2.15,.05,iron)
    box(x,y+.145,.145,1.48,.23,.05,stone)
    if(near){
      for(const s of [-1,1]){
        box(x+s*.71,y+1.15,.35,.048,2.27,.26,bronze)
        handle(x+s*.13,y+1.08,.103,.53)
      }
      box(x-.61,y+1.38,.143,.115,.245,.04,iron)
      for(let j=0;j<4;j++)panel(x-.61,y+1.3+j*.046,.148,.066,.015,ivory)
    }
    solid.with()
    print.with()
    box(x,y+(real?2.95:2.37),real?.2:.382,.54,.27,real?.1:.28,ivory)
    text(label,x,y+(real?2.95:2.37),real?.206:.388,.50,.23,ivory)
  }
  const sign=streetSign(row)
  if(row.street&&sign){
    const {x,y,width:w,height,out}=sign,{fi,sv}=row.street,{blank,ink}=atlas.label(fi,ivory),size=height/.55
    box(x,y,out,w+.044,height,out,iron)
    // The board shines like the letters, over its whole width.
    panel(x,y,out+.007,w,height-.043,0xffffff,blank,ink)
    text(fi,x,y+.117*size,out+.017,w-.064*size,.244*size,ivory)
    text(sv,x,y-.115*size,out+.017,w-.064*size,.244*size,ivory)
  }
}

export function createFronts(data:unknown={},sky?:SkyUniforms,units?:ReturnType<typeof createUnits>){
  const atlas=makeAtlas()
  const shift=units&&shifting(units.ready.shops.min(units.ready.fronts),units.eye)
  // The bars of an awning stand, and its cloth moves.
  const rests=shift?.place??positionGeometry,flow=attribute<'vec4'>('cloth','vec4'),out=normalGeometry
  const place=flies()&&sky?rests.add(flow.yzw.mul(furled)).add(billow(sky)(rests.xz,rests.x.mul(out.z).sub(rests.z.mul(out.x)),fract(flow.x),floor(flow.x).div(255),out).mul(furled.oneMinus())):undefined
  // Beside models it takes the light as they do.
  const solid=steady(shift&&sky?Object.assign(new SheenMaterial(light=>{masonryLight(light,sky,normalWorldGeometry);addLamplight(light,positionWorld,normalWorldGeometry)}),
    {side:T.DoubleSide,roughness:.55,dry:true,colorNode:attribute<'vec3'>('color','vec3').mul(evening(sky.night,float(1.5))),positionNode:place??shift.place,maskNode:shift.kept.or(shift.moves)})
    :dress(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),place?{positionNode:place}:{}))
  const signs=new Map<PrintMaterial,T.CanvasTexture>()
  let intensity=.31
  /** Whether a name goes out by the plan of its shop. */
  const switches=!initialLevel.compact,hours=units?.hours??createHours(),pane=shopPane(sheetColour,drawing.a,hours,sky,shift?.real)
  // One node for all sheets, or each tile gets a shader of its own.
  const named=switches?inkGlow.mul(mainsAt(positionWorld.xz)).mul(comesBack(fract(attribute<'float'>('plan','float').mul(.618)),positionWorld.xz)).mul(varying(mod(hours.at(attribute<'float'>('plan','float')).w,2))):inkGlow
  function material(map:T.CanvasTexture,glass:boolean){
    const print=new PrintMaterial(map)
    print.emissive.setHex(0xffe6c1)
    print.emissiveIntensity=intensity
    if(shift)print.positionNode=shift.place
    print.colorNode=glass?pane.colour:sheetColour
    print.emissiveNode=glass?pane.glow:named
    // Like the station signs, mark opaque type above the coverage
    // range in HDR. The windows still take the motion of the street.
    if(glass)print.maskNode=shift?pane.there.and(shift.kept.or(shift.moves)):pane.there
    // Through a pane of the model one still sees this room, at the points that belong to the model.
    if(shift&&glass)print.outputNode=withSwap(select(shift.kept,0,shift.real),withPane(pane.window))
    if(!glass){
      print.outputNode=inkOutput
      // On the board of a shop with a model there are only letters. It shares its paint with the simple one.
      if(shift)print.maskNode=select(shift.moves,drawing.g.greaterThan(.48),shift.kept)
    }
    return steady(print)
  }
  const print=material(atlas.texture,true)
  print.emissiveIntensity=1.86
  function release(sign:PrintMaterial){
    const map=signs.get(sign)
    if(!map)return
    signs.delete(sign)
    map.dispose()
    sign.dispose()
  }
  function makeTile(tile:Tile,level:number){
    if(level>1)return null
    const rooms:Corners[]=[],walls=tile.buildings.flatMap(b=>{
      const address=addressOf(b)
      const age=typeof b.kind==='string'?ageOf(b.kind,finite(b.year)?b.year:null):undefined,house=age&&finite(b.seed)?{age,seed:b.seed}:undefined
      const free=claim(b.rings,rooms)
      return shopsOf(data,tile,b).map(row=>({row,address,house,free}))
    })
    const windows=tile.buildings.flatMap(b=>record(b.sompa)&&finite(b.seed)?[{seed:b.seed,panels:displayPanels(b.sompa.panels)}]:[])
    if(!walls.length&&!windows.length)return null
    const fitter=units&&level===0?createFitter():undefined,a=batch(!!units,!!sky&&flies()),b=batch(!!units),lights:ShopLight[]=[],blades:Point[]=[]
    const labels=tileLabels(atlas.measure),pages:Batch[]=[]
    const tileAtlas:Atlas={panes:atlas.panes,notes:atlas.notes,label(name,bg,face){
      const {page,...place}=labels.label(name,bg,face)
      const ink=pages[page]??=batch(!!units)
      return {...place,ink}
    }}
    for(const {row,address,house,free} of walls)furnish(row,address,level===0,tileAtlas,a,b,lights,fitter,house,free,blades)
    for(const building of windows){
      for(const [i,[x,z,yaw,w,y,,free]] of building.panels.entries()){
        const code=(building.seed+i)%7
        if(!free||w<2.32||![2,3,6].includes(code))continue
        const dx=Math.cos(yaw),dz=Math.sin(yaw)
        const pt=(u:number,h:number):Point=>[x+dx*u-dz*.079,y+h,z+dz*u+dx*.079]
        const half=(w-.6)*.5
        b.quad(pt(-half,.42),pt(half,.42),pt(half,2.63),pt(-half,2.63),
          0xffffff,atlas.panes[code===6?3:code===3?15:10+i%2],1,
          {x0:.3,x1:w-.3,y0:.42,y1:2.63,width:w+NEXT*i,code:TRADES.indexOf(code===6?'flowers':code===3?'food':'salon')+building.seed%49/50})
      }
    }
    const group=new T.Group()
    group.name='Katutasot '+tile.key
    const fronts=a.mesh(solid)
    if(fronts&&initialLevel.compact)packPiece(fronts)
    const meshes=[fronts,b.mesh(print,true)].filter(m=>m!==null)
    const materials=pages.map((page,i)=>{
      const map=labels.draw(i),sign=material(map,false)
      shareShaders(sign,print)
      signs.set(sign,map)
      const mesh=page.mesh(sign,false,switches)
      if(mesh)meshes.push(mesh)
      return sign
    })
    if(meshes.length)group.add(...meshes)
    group.userData.shops=lights
    group.userData.blades=blades
    if(fitter?.units.length)units?.offer('shops '+tile.key,fitter.units)
    group.userData.dispose=()=>{
      if(fitter)units?.drop('shops '+tile.key,fitter.units)
      for(const mesh of meshes)mesh.geometry.dispose()
      for(const sign of materials)release(sign)
    }
    return group
  }
  return {makeTile,
    update({night=0,hour=12}:{night?:number;hour?:number}){
      hours.set(hour,night)
      // Beside the brighter lamps of Ultra letters need more to look lit.
      intensity=(.31+.55*night)*(units?1+.9*night:1)
      for(const sign of signs.keys())sign.emissiveIntensity=intensity
    },
    dispose(){
      for(const sign of signs.keys())release(sign)
      solid.dispose()
      print.dispose()
      atlas.texture.dispose()
    }}
}
