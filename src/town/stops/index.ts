import {
  Group, Matrix4, Mesh, BufferGeometry, Float32BufferAttribute, Color, DoubleSide,
  MeshBasicMaterial, CanvasTexture, SRGBColorSpace, type ColorRepresentation
} from 'three'
import {contactShade} from '../../render/dress.js'
import {Batch,footprint} from '../../render/mesh.js'
import {drawnPicture} from '../../render/drawn.js'
import {stopPostInset} from '../ground/spatial.js'
import {advertCase,stopPosters} from './adverts.js'
import {displayPost,flagWidth,isIsland,shelterBack,shelterFront,sheltered,signAlong,signDepth} from './footprint.js'
import type {Point} from '../../core/route.js'
import {modelled} from '../../render/models.js'
import {furnish,type Stand} from '../streets/furniture.js'
import {shopGlazing} from '../../render/rainlight/shaders.js'
import {trueMirror} from '../../render/rainlight/trace.js'
import {cameraPosition,max,modelWorldMatrixInverse,select,vec4,normalWorldGeometry,positionWorld,reflect,abs,diffuseColor,dot,float,normalView,positionGeometry,positionViewDirection,pow,smoothstep,varying,vec3} from 'three/tsl'
import {ink as tintOf} from '../../render/dress.js'
import {SheenMaterial,seen,type Light} from '../../render/gpu/lit.js'
import {fitting} from '../../render/lamplight.js'
import {ownNumber} from '../../render/gpu/nodes.js'

type Rect=readonly [x:number,y:number,width:number,height:number]
type Part='shade'|'body'|'post'|'print'|'leds'|'glass'|'lamps'
type Parts=Record<'shade'|'body'|'print'|'leds',BufferGeometry> & Partial<Record<'glass'|'lamps'|'post',BufferGeometry>> & {refs:number;stands:Stand[]}
type Material=ReturnType<typeof contactShade>|SheenMaterial|MeshBasicMaterial
type Caption=string|number
type DisplayRow=readonly [line:Caption,destination:string,swedish:string,minutes:Caption]
type Departure={line?:Caption|null,destination?:string|null,destinationSV?:string|null,minutes?:Caption|null}
export type SignRow={lines:string[];destination:string;destinationSV:string}
export interface StopOptions {
  rows?:readonly SignRow[]
  name?:string;nameSV?:string;code?:string;platform?:Caption;line?:Caption;
  destination?:string;destinationSV?:string;zone?:string;width?:number;side?:number;compact?:boolean;scale?:number
}
export interface StopDisplay {
  time?:number;night?:number;departures?:readonly Departure[]|((time:number)=>readonly Departure[]);clock?:Caption
}
function departureArray(value:StopDisplay['departures']):value is readonly Departure[]{return Array.isArray(value)}

// Local wash from the ceiling strips without a scene light per stop.
class BodyMaterial extends SheenMaterial {
  readonly wash={value:0}
  constructor(readonly end:number){super(underLamps)}
}
const wash=ownNumber<BodyMaterial>(m=>m.wash.value),end=ownNumber<BodyMaterial>(m=>m.end),place=varying(positionGeometry)
const ceiling=seen(sum=>{
  const lit=float(1).sub(smoothstep(end.sub(.68),end,abs(place.z))).mul(float(1).sub(smoothstep(2.64,2.71,place.y)))
  sum.addAssign(diffuseColor.rgb.mul(vec3(.59,.48,.36)).mul(wash.mul(lit)))
})
const underLamps=(light:Light)=>{
  fitting(light)
  ceiling(light)
}
class ShelterGlass extends SheenMaterial {
  constructor(readonly front:number,readonly back:number,readonly island:boolean){super(skyRim)}
}
const frontStrip=ownNumber<ShelterGlass>(m=>m.front+(m.island?.23:.28))
const backStrip=ownNumber<ShelterGlass>(m=>m.back-(m.island?.28:.32))
const stripEnd=ownNumber<ShelterGlass>(m=>m.island?6.6:3.9)
// The safety dots and the route boards have their own opaque surfaces.
const skyRim=seen(sum=>{
  const edge=pow(float(1).sub(abs(dot(normalView,positionViewDirection))),3).toVar()
  const n=normalWorldGeometry,ray=reflect(positionWorld.sub(cameraPosition).normalize(),n).toVar()
  const image=trueMirror(positionWorld.distance(cameraPosition).lessThan(90),positionWorld.add(n.mul(.2)),ray,()=>shopGlazing(ray,positionWorld,n))
  // Intersect the ray in shelter coordinates with the two strips.
  // On the island each strip rises to the fold, then falls away.
  const local=modelWorldMatrixInverse.mul(vec4(ray,0)).xyz.toVar()
  const folded=stripEnd.greaterThan(4)
  for(const x of [frontStrip,backStrip]){
    const distance=x.sub(place.x).mul(local.x).div(max(.0001,local.x.mul(local.x))).toVar()
    const hit=place.add(local.mul(distance)).toVar(),along=abs(hit.z).toVar()
    const height=select(folded,float(3).sub(abs(along.sub(3.3)).mul(.39/3.3)),2.601)
    const miss=abs(hit.y.sub(height)).toVar()
    const band=smoothstep(.008,.045,miss).oneMinus().add(smoothstep(0,.27,miss).oneMinus().mul(.14))
    const inside=smoothstep(0,.1,distance).mul(smoothstep(stripEnd.sub(.12),stripEnd,along).oneMinus())
    image.addAssign(vec3(2.7,2.1,1.35).mul(band).mul(inside))
  }
  diffuseColor.a.addAssign(edge.mul(.56))
  sum.mulAssign(edge.mul(-.53).add(.78))
  sum.addAssign(image.mul(edge.mul(.68).add(.32)))
})

// All dimensions in metres. Model the right-hand platform, then turn the
// complete assembly (including text) around for the opposite platform.
const stock = new Map<string,Parts>()
const steel = 0x344852, silver = 0xb7c5c6, rubber = 0x192c35, enamel = 0xe7eeeb
const wood = [0xbc7741,0xda985b,0xcd864b,0xe3aa6b,0xc58249]

function batch() {
  const pos:number[]=[], colors:number[]=[], uv:number[]=[], indices:number[]=[], tint=new Color()
  const bends:{start:number;side:number;step:number}[]=[]
  function bend(side:number,step:number){
    bends.push({start:pos.length/3,side,step})
  }
  function quad(a:Point,b:Point,c:Point,d:Point,color:ColorRepresentation,rect:Rect=[0,0,1,1]) {
    const i=pos.length/3, [x,y,w,h]=rect
    pos.push(...a,...b,...c,...d)
    uv.push(x,y,x+w,y,x+w,y+h,x,y+h)
    tint.set(color)
    for(let n=0;n<4;n++) colors.push(tint.r,tint.g,tint.b)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function finish() {
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setAttribute('color',new Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    // The glazing turns continuously, even though its supporting rail has flat facets.
    const normal=g.getAttribute('normal')
    for(const {start,side,step} of bends)for(const i of [0,1,2,3]){
      const angle=(step+(i===1||i===2?1:0))*Math.PI/20
      normal.setXYZ(start+i,-side*Math.cos(angle),0,-Math.sin(angle))
    }
    return g
  }
  return {quad,finish,bend}
}

type Shelter='post'|'standard'|'korkeasaari'
function build(width:number,shelter:Shelter,side:number):Parts {
  const full=shelter!=='post', island=shelter==='korkeasaari'
  const shade=new Batch(),at=new Matrix4()
  const shadow=(x:number,z:number,w=.59,l=w,centre=.17)=>footprint(shade,at.makeTranslation(x,0,z),w,l,centre)
  const body=batch(), glass=batch(), lamps=batch(), print=batch(), leds=batch()
  // On the finest step a model takes the place of the post, its flag, the display and the bin.
  const post=modelled()?batch():body,stands:Stand[]=[]
  let into=body
  const stand=(part:string,x:number,y:number,z:number,turn=0,wide=1)=>stands.push({part,at:new Matrix4().makeRotationY(turn).setPosition(x,y,z).multiply(new Matrix4().makeScale(wide,1,1))})
  function box(x:number,y:number,z:number,w:number,h:number,l:number,color:ColorRepresentation,target=into,open?:'front'|'ends',rise=0) {
    const a=x-w/2,b=x+w/2,c=y-h/2,d=y+h/2,e=z-l/2,f=z+l/2
    const A:Point=[a,c,e],B:Point=[b,c,e],C:Point=[b,c+rise,f],D:Point=[a,c+rise,f]
    const E:Point=[a,d,e],F:Point=[b,d,e],G:Point=[b,d+rise,f],H:Point=[a,d+rise,f]
    // Open either the track-facing side or both ends for printed faces.
    if(open!=='front') target.quad(A,D,H,E,color)
    target.quad(C,B,F,G,color)
    if(open!=='ends') {
      target.quad(D,C,G,H,color)
      target.quad(B,A,E,F,color)
    }
    target.quad(E,H,G,F,color)
    target.quad(A,B,C,D,color)
  }
  function round(x:number,y:number,z:number,r:number,h:number,color:ColorRepresentation,n=16,top=r) {
    const point=(i:number,t:number):Point=>{
      const radius=t>0?top:r
      return [x+radius*Math.cos(i*2*Math.PI/n),y+t*h/2,z+radius*Math.sin(i*2*Math.PI/n)]
    }
    for(let i=0;i<n;i++)into.quad(point(i+1,-1),point(i,-1),point(i,1),point(i+1,1),color)
    // Each cap quad spans a pair of facets.
    for(let i=0;i<n;i+=2)into.quad([x,y+h/2,z],point(i+2,1),point(i+1,1),point(i,1),color)
  }
  function socket(x:number,z:number){
    const rim=(y:number,w:number,d:number):Point[]=>[[x-w,y,z-d],[x-w,y,z+d],[x+w,y,z+d],[x+w,y,z-d]]
    const foot=rim(-.06,.116,.103),lip=rim(.055,.116,.103),neck=rim(.157,.063,.056)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      body.quad(foot[i],foot[j],lip[j],lip[i],rubber)
      body.quad(lip[i],lip[j],neck[j],neck[i],0x758890)
    }
    body.quad(neck[0],neck[1],neck[2],neck[3],silver)
  }
  // Facing the track or facing down the platform in either direction.
  function panel(target:ReturnType<typeof batch>,x:number,y:number,z:number,w:number,h:number,dir=0,rect?:Rect) {
    const pt=(u:number,v:number):Point=>[x+dir*u*w,y+v*h,z+(dir?0:u*w)]
    target.quad(pt(-.5,-.5),pt(.5,-.5),pt(.5,.5),pt(-.5,.5),0xffffff,rect)
  }
  // The print fills the opening exactly. No backing polygon competes for
  // the same depth sample when the plate is only a few pixels across.
  function plate(x:number,y:number,z:number,w:number,h:number,outerW:number,outerH:number,dir:number,rect:Rect) {
    const corners=(a:number,b:number)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]):Point=>
      [x+dir*u*a/2,y+v*b/2,z+(dir?0:u*a/2)])
    const outer=corners(outerW,outerH),inner=corners(w,h)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      into.quad(outer[i],outer[j],inner[j],inner[i],rail)
    }
    panel(print,x,y,z,w,h,dir,rect)
  }
  const back=shelterBack(width), front=shelterFront(width,island), depth=back-front
  const narrow=width<2
  const flag=narrow?.60:flagWidth(width)
  const p=narrow?width-stopPostInset:signDepth(width), zPole=full?-signAlong(island)*side:0
  const lift=full?0:.36, py=2.86+lift
  shadow(p,zPole)
  into=post
  stand(full?'stop-post':'stop-post-tall',p,0,zPole)
  stand('flag-rail',p,py,zPole,0,flag)
  stand('flag-clamp',p,py,zPole)
  for(const s of [-1,1])stand('flag-end',p+s*(flag/2-.014),py,zPole)
  round(p,(py-.45)/2,zPole,.047,py-.45,steel)
  round(p,0,zPole,.156,.116,rubber)
  round(p,.111,zPole,.137,.106,0x758890,16,.086)
  round(p,.3,zPole,.081,.48,steel)
  for(const y of [.53,1.04,1.10,2.24]) round(p,y,zPole,.058,.033,silver)
  // Stacked double-sided plates in a slim tubular carrier.
  box(p,py,zPole,flag,.94,.07,rail,into,'ends')
  for(const s of [-1,1]) {
    plate(p,py,zPole+s*.035,flag-.042,.89,flag,.94,s,[0,.25,.375,.75])
    round(p+s*(flag/2-.014),py,zPole,.014,.96,rail,8)
  }
  // Folded cap over the two faces, with clamps on the pole below it.
  box(p,py+.483,zPole,flag+.036,.027,.118,silver)
  for(const x of [-1,1])box(p+x*flag*.31,py-.484,zPole,flag*.38,.026,.057,steel)
  if(post!==body){
    // The first column of the timetable, turned towards those who wait.
    const way=full?side:-1
    stand('timetable',p,1.46,zPole,way>0?0:Math.PI)
    panel(print,p,1.46,zPole+way*.0548,.228,.3,way,[.386,0,.194,.5])
  }
  const dx=full?front+.12:narrow?p-.16:p, dz=full?1.14:narrow?0:.59
  stand('display',dx,2.34,dz,-Math.PI/2)
  box(dx,2.34,dz,.146,.602,1.086,rubber)
  box(dx,2.34,dz,.151,.575,1.058,rail)
  box(dx,2.34,dz,.155,.53,.968,0x101a22)
  box(dx,2.64,dz,.19,.026,1.106,steel)
  // The rain hood and its turned ends stay clear of the active display.
  box(dx-.098,2.638,dz,.168,.026,1.116,rail)
  for(const s of [-1,1]){
    box(dx-.099,2.358,dz+s*.525,.066,.542,.034,rail)
    for(const y of [2.148,2.526])box(dx+.076,y,dz+s*.448,.016,.083,.061,silver)
  }
  panel(leds,dx-.079,2.34,dz,.922,.514)
  into=body
  if(!full) {
    if(narrow){
      // Centre the display on the shaft so it cannot hide one face of the flag.
      for(const y of [2.13,2.55])box(p-.056,y,0,.12,.046,.065,steel)
    }else{
      box(p,2.65,dz,.075,.075,1.18,steel)
      shadow(p,displayPost)
      round(p,1.34,displayPost,.04,2.68,steel)
      round(p,.041,displayPost,.112,.156,rubber,16,.061)
    }
  } else if(island) {
    const frame=0x252b30, mid=(front+back)/2
    // Two folded green roofs share a valley. Keep the rear open at the centre.
    for(const s of [-1,1]){
      for(const i of [0,1]){
        const z=s*(1.65+i*3.3), rise=s*(i?-.39:.39)
        const y=2.91-rise/2
        box(mid,y,z,depth+.22,.19,3.3,frame,body,undefined,rise)
        box(mid,y+.11,z,depth+.08,.06,3.24,0x718044,body,undefined,rise)
        for(const x of [front+.23,back-.28])
          box(x,y-.105,z,.055,.022,3.24,0xffe6b3,lamps,undefined,rise)
      }
      for(const [u,h] of [[3.3,3.02],[6.45,2.65]]){
        for(const x of [front+.12,back]){
          shadow(x,s*u)
          box(x,h/2,s*u,.094,h,.094,frame)
          socket(x,s*u)
        }
        box(mid,h-.06,s*u,depth,.12,.1,frame)
      }
      // Glazed wind screens with a dotted safety pattern.
      for(const [x,z,X,Z] of [[back,1.35,back,3.3],[back,3.3,back,6.45],[back,6.45,front+.12,6.45]]){
        const w=Math.hypot(X-x,Z-z), n=Math.ceil(w/.12)
        glass.quad([x,.17,s*z],[X,.17,s*Z],[X,2.5,s*Z],[x,2.5,s*z],0x86afb9)
        for(const y of [.15,2.5])box((x+X)/2,y,s*(z+Z)/2,Math.abs(X-x)+.05,.055,Math.abs(Z-z)+.05,frame)
        for(const y of [.95,1.5])for(let i=0;i<n;i++){
          const t=(i+.5)/n
          box(x+(X-x)*t,y,s*(z+(Z-z)*t),.035,.035,.035,enamel)
        }
      }
      for(const z of [1.35,4.88])box(back,1.33,s*z,.052,2.37,.052,frame)
      shadow(back-.34,s*4.8,.72,1.76,.66)
      for(const z of [3.65,5.95]){
        shadow(back-.32,s*z,.43,.32)
        box(back-.32,.19,s*z,.42,.55,.09,frame)
        box(back-.08,.68,s*z,.08,.54,.09,frame)
      }
      for(let i=0;i<5;i++)box(back-.15-i*.095,.49,s*4.8,.086,.055,2.74,wood[i])
      box(back-.13,.93,s*4.8,.15,.105,2.74,wood[2])
    }
    for(const z of [.82,1.46])box(dx,2.76,z,.06,.36,.065,frame)
    box(back-.07,1.44,-2.32,.1,1.25,1.57,frame)
    panel(print,back-.125,1.44,-2.32,1.45,1.124,0,[.375,0,.625,.75])
    box(back-.17,2.08,-2.32,.3,.04,1.59,frame)
    box(back-.23,2.05,-2.32,.08,.02,1.46,0xfff6df,lamps)
    box(back-.12,.94,2.32,.18,.12,1.94,wood[1])
  } else {
    const mid=(front+back)/2,ad=advertCase(width)
    // Folded aluminium edge, recessed sedum tray, timber soffit and lighting.
    box(mid,2.725,0,depth+.18,.115,8.52,steel)
    box(mid-.02,2.813,0,depth+.20,.095,8.56,enamel)
    box(mid,2.87,0,depth+.09,.035,8.44,0x596c39)
    // The gutter drains down the end mullion away from the flag.
    box(back+.071,2.676,0,.088,.092,8.48,rail)
    round(back+.079,1.389,side*3.84,.041,2.54,rail,10)
    for(const y of [.23,1.44,2.53])round(back+.079,y,side*3.84,.049,.043,silver,10)
    for(const z of [-3.84,-1.92,0,1.92,3.84]){
      box(front-.087,2.734,z,.029,.149,.061,rail)
      box(front-.052,2.653,z,.096,.026,.061,silver)
    }
    for(let i=0;i<42;i++) {
      const t=Math.sin(i*72.41)
      box(mid,2.894+.008*t,-4.1+.2*i,depth,.028+.014*t,.2,
        [0x788842,0x87964e,0x778c48,0x98a357,0x879348][i%5])
    }
    for(let i=0;i<Math.floor(depth/.09);i++)
      box(front+.05+i*.09,2.654,0,.077,.034,8.34,wood[i%5])
    for(const x of [front+.28,back-.32]) {
      box(x,2.622,0,.084,.035,7.86,rubber)
      box(x,2.601,0,.058,.011,7.8,0xfff0cc,lamps)
    }
    for(const z of [-3.84,-1.92,0,1.92,3.84]) {
      shadow(back,z)
      box(back,1.33,z,.105,2.66,.08,steel)
      socket(back,z)
      box(mid,2.61,z,depth+.07,.093,.069,steel)
      for(const y of [.31,2.32]) box(back-.055,y,z,.023,.052,.17,silver)
    }
    for(const z of [.82,1.46]) box(dx,2.65,z,.06,.10,.064,steel)
    // The shelter flag uses the same plates side by side above the fascia.
    const sx=front+.012
    for(const z of [-2.46,-1.46,-.46]) box(sx,3.21,z,.052,.75,.035,rail)
    for(const y of [2.94,3.59]) box(sx,y,-1.46,.052,.035,2.035,rail)
    for(const z of [-1.96,-.96]) box(sx,3.265,z,.034,.58,.97,rail,body,'front')
    plate(sx-.017,3.265,-1.96,.965,.57,.97,.58,0,[0,.53125,.375,.46875])
    plate(sx-.017,3.265,-.96,.965,.57,.97,.58,0,[0,.25,.375,.28125])

    // Rear glazing flows around the ends in quarter-circle returns.
    // Rails and the safety pattern stand 4 mm off the glass, on the side they face.
    // In one plane with it they would flicker.
    function pane(x:number,z:number,X:number,Z:number) {
      const length=Math.hypot(X-x,Z-z)
      // A poster case can fill the whole end of a narrow shelter.
      if(length<.001)return
      const u=(z-Z)/length*.004,w=(X-x)/length*.004
      function band(target:ReturnType<typeof batch>,a:number,b:number,c:ColorRepresentation) {
        target.quad([x,a,z],[X,a,Z],[X,b,Z],[x,b,z],c)
      }
      band(glass,.185,2.565,0x75baca)
      x+=u;X+=u;z+=w;Z+=w
      band(body,.145,.186,steel)
      band(body,2.555,2.59,silver)
      for(const y of [.91,1.51]) {
        band(body,y,y+.014,enamel)
        const n=Math.ceil(length/.105)
        for(let i=0;i<n;i++) {
          const at=(u:number,v:number):Point=>[x+(X-x)*u/n,y+v,z+(Z-z)*u/n]
          body.quad(at(i+.25,.041),at(i+.75,.041),at(i+.75,.074),at(i+.25,.074),enamel)
        }
      }
    }
    for(let j=0;j<4;j++) pane(back,-3.84+j*1.92,back,-1.92+j*1.92)
    for(const s of [-1,1]) {
      const pt=(i:number):[number,number]=>[back-.31+.31*Math.cos(i*Math.PI/20),s*(3.84+.31*Math.sin(i*Math.PI/20))]
      for(let i=0;i<10;i++){
        glass.bend(s,i)
        pane(...pt(i),...pt(i+1))
      }
      // The far end is a lit case with a poster on each side, and glass on either side of it.
      if(ad&&s*side<0)for(const [x,X] of [[back-.31,ad.x+ad.w/2],[ad.x-ad.w/2,front+.14]] as const)pane(x,s*4.15,X,s*4.15)
      else pane(...pt(10),front+.14,s*4.15)
      round(front+.14,1.33,s*4.15,.034,2.66,steel)
      round(front+.14,.05,s*4.15,.098,.208,silver,16,.05)
    }
    if(ad){
      const z=-side*4.15
      box(ad.x,1.29,z,ad.w,2.2,.13,rubber)
      box(ad.x,.13,z,ad.w-.1,.14,.1,steel)
      for(const e of [-1,1])box(ad.x+e*(ad.w/2-.012),1.29,z,.03,2.22,.145,silver)
      for(const y of [.2,2.38])box(ad.x,y,z,ad.w,.03,.145,silver)
    }
    // Two seat heights, raised arms and supports bolted through the slats.
    for(const [z,y] of [[-.83,.46],[1.08,.54]]) {
      shadow(back-.39,z,.72,1.23,.6)
      for(let i=0;i<6;i++) box(back-.205-i*.08,y,z,.07,.046,1.77,wood[i%5])
      for(let i=0;i<4;i++) box(back-.154+i*.009,y+.19+i*.085,z,.045,.074,1.77,wood[(i+2)%5])
      for(const off of [-.79,.79]) {
        shadow(back-.39,z+off,.47,.3)
        box(back-.39,y/2,z+off,.105,y-.04,.065,steel)
        box(back-.39,.025,z+off,.36,.05,.106,rubber)
        for(const x of [back-.52,back-.26]) round(x,.058,z+off,.017,.016,silver,6)
        for(let i=0;i<4;i++) box(back-.178+i*.009,y+.19+i*.085,z+off,.004,.014,.014,silver)
        box(back-.38,y-.049,z+off,.55,.055,.06,steel)
        box(back-.092,y+.19,z+off,.052,.54,.055,steel)
        for(const x of [back-.22,back-.54]) round(x,y+.12,z+off,.018,.24,steel,8)
        box(back-.38,y+.24,z+off,.406,.045,.05,steel)
        box(back-.38,y+.267,z+off,.34,.015,.045,wood[1])
        for(const x of [back-.55,back-.21])round(x,y+.267,z+off,.0225,.015,wood[1],10)
        for(let i=0;i<6;i++)round(back-.205-i*.08,y+.024,z+off,.007,.003,silver,6)
      }
    }
    for(const y of [1.01,1.84]) box(back,y,-2.88,.07,.05,1.92,steel)
    box(back-.088,1.42,-2.86,.109,1.23,1.55,steel)
    box(back-.15,1.42,-2.86,.02,1.182,1.507,silver)
    panel(print,back-.162,1.42,-2.86,1.45,1.124,0,[.375,0,.625,.75])
    box(back-.21,2.044,-2.86,.22,.036,1.59,steel)
    box(back-.25,2.022,-2.86,.066,.01,1.46,0xfff6df,lamps)
    // Leaning rail and ribbed litter basket.
    box(back-.22,.924,2.72,.1,.093,1.32,wood[1])
    for(const z of [2.14,3.3]) box(back-.14,.865,z,.25,.055,.056,steel)
    const bx=back-.37
    shadow(bx,3.73,.55)
    into=post
    stand('bin',bx,0,3.73)
    round(bx,.397,3.73,.201,.61,rubber,24)
    for(let i=0;i<24;i++) round(bx+.20*Math.cos(i*Math.PI/12),.47,3.73+.20*Math.sin(i*Math.PI/12),.017,.69,steel,6)
    round(bx,.115,3.73,.226,.047,steel,24)
    // Revolve the rolled lip, recessed liner and rain cap about the basket.
    function band(r:number,y:number,r2:number,y2:number,color:ColorRepresentation){
      const edge=(i:number,radius:number,height:number):Point=>
        [bx+radius*Math.cos(i*Math.PI/12),height,3.73+radius*Math.sin(i*Math.PI/12)]
      for(let i=0;i<24;i++)into.quad(edge(i+1,r,y),edge(i,r,y),edge(i,r2,y2),edge(i+1,r2,y2),color)
    }
    band(.201,.7,.201,.81,rubber)
    band(.226,.8,.226,.843,steel)
    band(.226,.843,.208,.856,steel)
    band(.208,.856,.165,.856,silver)
    band(.165,.856,.165,.701,rubber)
    band(.001,.99,.226,.99,rubber)
    band(.226,.99,.226,1.015,steel)
    band(.226,1.015,.19,1.04,steel)
    band(.19,1.04,.001,1.06,steel)
    for(const z of [3.54,3.92]) round(bx,.91,z,.018,.19,steel)
    into=body
  }
  const contact=new BufferGeometry()
  contact.setAttribute('position',new Float32BufferAttribute(shade.p,3))
  contact.setAttribute('color',new Float32BufferAttribute(shade.c,3))
  contact.setIndex(shade.i)
  return {shade:contact,body:body.finish(),stands,...(post===body?{}:{post:post.finish()}),print:print.finish(),leds:leds.finish(),
    ...(full?{glass:glass.finish(),lamps:lamps.finish()}:{}),refs:0}
}

const rail=0x1e433f, blue='#0075bc', ink='#102f47', white='#ffffff'
function pen(ctx:CanvasRenderingContext2D) {
  function rect(x:number,y:number,width:number,height:number,color:string|CanvasGradient) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,width,height)
  }
  function text(value:Caption,x:number,y:number,size:number,color:string,max:number,align:CanvasTextAlign='left',weight=700) {
    ctx.font=weight+' '+size+'px Arial, sans-serif'
    ctx.textAlign=align
    ctx.fillStyle=color
    ctx.fillText(String(value),x,y,max)
  }
  return {ctx,rect,text}
}
function legible(map:CanvasTexture) {
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

// Departures change, so the display keeps its canvas.
function displayPanel(w:number,h:number,scale:number) {
  const c=document.createElement('canvas')
  c.width=w*scale
  c.height=h*scale
  const context=c.getContext('2d')
  if(!context)throw new Error('Stop display requires a 2D canvas context')
  context.scale(scale,scale)
  return {map:legible(new CanvasTexture(c)),...pen(context)}
}

function drawSigns(context:CanvasRenderingContext2D,name:string,nameSV:string,code:string,platform:Caption,rows:readonly SignRow[],zone:string,scale:number) {
  context.scale(scale,scale)
  const {ctx,rect,text}=pen(context)
  const black='#191b22'
  rect(0,0,2048,1024,white)
  rect(0,0,768,352,'#ffbe13')
  function disc(x:number,y:number,r:number,color:string) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,2*Math.PI)
    ctx.fill()
  }
  // Draw the profile, glazing, bogies and diamond pantograph from primitives.
  ctx.strokeStyle=black
  ctx.lineWidth=10
  ctx.beginPath()
  ctx.moveTo(462,91)
  ctx.lineTo(402,55)
  ctx.lineTo(462,17)
  ctx.lineTo(522,55)
  ctx.closePath()
  ctx.stroke()
  ctx.fillStyle=black
  ctx.beginPath()
  ctx.moveTo(144,206)
  ctx.lineTo(144,150)
  ctx.lineTo(168,89)
  ctx.lineTo(600,89)
  ctx.lineTo(624,150)
  ctx.lineTo(624,206)
  ctx.fill()
  for(let i=0;i<6;i++) rect(178+i*70,100,61,51,'#ffbe13')
  for(const x of [214,262,506,554]) disc(x,201,18,black)
  text(name,28,283,56,black,455)
  text(nameSV,28,335,53,black,455,'left',400)
  text(code,739,322,83,black,240,'right')
  text('Laituri / Plattform',29,431,36,blue,263)
  text(platform,316,446,77,blue,95)
  if(zone) {
    text('Vyöhyke',616,411,32,blue,180,'right')
    text('Zon / Zone',616,448,32,blue,180,'right',400)
    disc(683,416,51,blue)
    text(zone,683,441,68,white,79,'center')
  }
  const entries=rows.length?rows:[{lines:[],destination:'Päätepysäkki',destinationSV:'Ändhållplats'}]
  const height=entries.length===1?156:264/entries.length
  entries.forEach(({lines,destination,destinationSV},i)=>{
    const y=484+i*height
    text(lines.join(' '),36,y+.84*height,.93*height,black,177)
    text(destination,233,y+(destinationSV?.43:.65)*height,.34*height,black,497)
    if(destinationSV)text(destinationSV,233,y+.83*height,.32*height,black,497,'left',400)
  })
  for(const y of [231,352,480,484+height*entries.length]) rect(0,y,768,4,'#59615d')
  for(const x of [14,754]) for(const y of [36,201,293,415,560,706]) {
    disc(x,y,7,'#52595b')
    disc(x-1,y-2,4,'#b2b7bb')
  }
  ctx.save()
  ctx.translate(768,0)
  ctx.scale(1280/1536,1)
  ctx.translate(-512,0)
  rect(512,256,1536,102,ink)
  text(rows.length===1?'Aikataulut  /  Tidtabeller':'Linjat  /  Linjer',550,327,55,white,920)
  text(code,2008,327,52,white,400,'right')
  if(rows.length!==1){
    const step=Math.min(210,650/entries.length)
    entries.forEach(({lines,destination,destinationSV},i)=>{
      const y=358+i*step
      rect(512,y,1536,step,i%2?white:'#e0edf3')
      text(lines.join(' '),550,y+.79*step,.72*step,blue,260)
      text(destination,840,y+.44*step,.38*step,ink,1176)
      text(destinationSV,840,y+.84*step,.34*step,ink,1176,'left',400)
    })
    ctx.restore()
    return
  }
  // An illustrative printed schedule, independent of the live feed.
  const [{lines,destination,destinationSV}]=rows
  text(lines.join(' '),550,480,112,blue,193)
  text(destination,778,destinationSV?425:470,62,ink,1176)
  if(destinationSV)text(destinationSV,778,490,56,ink,1176,'left',400)
  for(const [i,title] of ['Ma–Pe / Må–Fr','La / Lö','Su / Sö'].entries()) {
    const x=551+i*495
    rect(x,517,456,52,blue)
    text(title,x+14,555,32,white,423)
    for(let j=0;j<12;j++) {
      const y=571+j*35
      rect(x,y,456,35,j%2?'#ffffff':'#e0edf3')
      text(j+7,x+12,y+27,25,ink,51)
      text(i===0?'02    12    22    32    42    52':'02      17      32      47',x+78,y+27,24,ink,366,'left',400)
    }
  }
  ctx.restore()
}

const translations:Record<string,string>={Laajasalo:'Degerö',Yliskylä:'Uppby',Rautatientori:'Järnvägstorget',
  Hakaniemi:'Hagnäs',Korkeasaari:'Högholmen'}
function swedish(destination:string) {return translations[destination] ?? ''}

// All stops share these nodes. With nodes of its own each would have its shader written anew.
const cool=tintOf.b.greaterThan(tintOf.r),bright=cool.and(tintOf.g.greaterThan(.4))
const metal=bright.select(.68,cool.select(.32,0)),rough=bright.select(.29,cool.select(.38,.72))

export function createStop({name='Korkeasaari',nameSV='Högholmen',code='H0872',
  platform='1',rows,line='12',destination='Laajasalo',destinationSV=swedish(destination),zone='',width=3.8,side=1,compact=false,scale=1}:StopOptions={}) {
  if(!Number.isFinite(width)||width<1.4) throw new RangeError('Stop needs at least 1.4 m for a clear walking strip')
  const full=!compact && sheltered(width)
  const shelter:Shelter=!full?'post':isIsland(code)?'korkeasaari':'standard'
  const key=[width,shelter,side].join('/')
  let cached=stock.get(key)
  if(!cached){
    cached=build(width,shelter,side)
    stock.set(key,cached)
  }
  const parts=cached
  parts.refs++
  const group=new Group()
  group.name='Pysäkki '+code+' '+name
  if(side<0) group.rotation.y=Math.PI
  const display=displayPanel(1024,576,scale)
  const printedBody=new BodyMaterial(shelter==='korkeasaari'?6.6:4.23)
  // Brushed fittings, powder-coated frames and varnished wood share a draw.
  printedBody.vertexColors=true
  printedBody.metalnessNode=metal
  printedBody.roughnessNode=rough
  const printed=rows??[{lines:[String(line)],destination,destinationSV}]
  const signMap=legible(drawnPicture(2048*scale,1024*scale,c=>drawSigns(c,name,nameSV,code,platform,printed,zone,scale)))
  const printedSigns=new MeshBasicMaterial({map:signMap,toneMapped:false})
  const ledDisplay=new MeshBasicMaterial({map:display.map,toneMapped:false})
  const materials:[id:Part,mat:Material,texture?:CanvasTexture][]=[
    ['shade',contactShade()],['body',printedBody],['print',printedSigns,signMap],['leds',ledDisplay,display.map]
  ]
  if(parts.post)materials.push(['post',printedBody])
  const wash=printedBody.wash
  let lamps:MeshBasicMaterial|undefined
  if(full) {
    const glass=new ShelterGlass(shelterFront(width,isIsland(code)),shelterBack(width),isIsland(code))
    Object.assign(glass,{vertexColors:true,side:DoubleSide,
      transparent:true,opacity:.26,depthWrite:false,roughness:.18,forceSinglePass:true})
    lamps=new MeshBasicMaterial({vertexColors:true,toneMapped:false})
    materials.push(['glass',glass],['lamps',lamps])
  }
  for(const [id,mat] of materials) {
    const geometry=parts[id]
    if(!geometry)throw new Error('Missing stop fixture geometry '+id)
    const mesh=new Mesh(geometry,mat)
    mesh.name=id
    mesh.castShadow=id==='body'||id==='print'||id==='post'
    mesh.receiveShadow=id==='body'||id==='post'
    group.add(mesh)
    if(id==='post')furnish(mesh,parts.stands)
  }
  const posters=shelter==='standard'?stopPosters(group,code,width,side):undefined
  let previous='',disposed=false,table:DisplayRow[]=[],clockLabel:Caption=''
  function update({time=0,night,departures,clock}:StopDisplay={}) {
    if(disposed) return
    if(night!==undefined) {
      const dark=Math.min(1,Math.max(0,night))
      printedSigns.color.setScalar(1-.48*dark)
      if(lamps) {
        wash.value=dark
        lamps.color.setScalar(.78+.75*dark)
      }
    }
    const rows=typeof departures==='function'?departures(time):departures
    if(!departureArray(rows) && clock===undefined) return
    if(departureArray(rows)) table=rows.slice(0,3).map((r):DisplayRow=>{
      const dest=r.destination??destination
      return [r.line??line,dest,r.destinationSV??(dest===destination?destinationSV:swedish(dest)),r.minutes??'–']
    })
    if(clock!==undefined) clockLabel=clock
    const key=JSON.stringify([clockLabel,table])
    if(previous===key) return
    previous=key
    const {rect,text,map,ctx}=display
    const gradient=ctx.createLinearGradient(0,0,0,576)
    gradient.addColorStop(0,'#0060a2')
    gradient.addColorStop(.6,'#007fc4')
    gradient.addColorStop(1,'#006eb1')
    rect(0,0,1024,576,gradient)
    text(name+' / '+nameSV,28,58,44,white,758)
    ctx.beginPath()
    ctx.roundRect(814,12,190,57,10)
    ctx.fillStyle=white
    ctx.fill()
    text(clockLabel||code,909,56,44,ink,172,'center')
    rect(0,81,1024,3,'#a2dbf4')
    if(!table.length) text('Ei lähtöjä / Inga avgångar',28,312,65,white,968)
    table.forEach(([route,dest,sv,min],i)=>{
      if(i===0) {
        text(route,24,222,159,white,334)
        text(min,994,222,157,white,340,'right')
        text('min',992,272,42,white,108,'right',400)
        text(dest,27,321,93,white,845)
        if(sv) text(sv,29,387,61,white,945,'left',400)
      } else {
        const y=405+(i-1)*84
        rect(0,y,1024,2,'#9bceed')
        text(route,27,y+64,60,white,132)
        text(dest,192,y+62,54,white,622)
        text(min,994,y+64,60,white,155,'right')
      }
    })
    map.needsUpdate=true
  }
  update({night:0,departures:rows?[]:[{line,destination,minutes:'–'}]})
  function dispose() {
    if(disposed) return
    disposed=true
    posters?.()
    for(const {userData} of group.children)if(typeof userData.dispose==='function')userData.dispose()
    group.clear()
    for(const [,mat,texture] of materials) {
      texture?.dispose()
      mat.dispose()
    }
    // Relinquish the canvas now. WebKit may otherwise keep it until long after
    // the texture was deleted.
    display.ctx.canvas.width=display.ctx.canvas.height=0
    if(--parts.refs===0) {
      for(const [id] of materials) parts[id]?.dispose()
      stock.delete(key)
    }
  }
  return {group,update,dispose}
}
