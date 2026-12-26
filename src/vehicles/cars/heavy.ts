import {Press,type Lights,type P,type Wheels} from './coachwork.js'

// Round bodies of vans, buses and lorries, for when they are close. The wheels are apart, so that they can turn.
// White surfaces take the paint of the vehicle. The front faces -z.
const white=0xffffff,glass=0x1c262d,tinted=0x1b2228,rubber=0x15171b,dark=0x202328,steel=0x8d9498,chassis=0x2b2f34
const lamp=0xe9eff2,red=0x86121a,amber=0xd98a1f,plate=0xe9ebe5

/** One height of a body: half its width, and where its nose and its tail are. */
type Ring=readonly [y:number,half:number,nose:number,tail:number]
interface Shell {
  /** From the roof down. */
  rings:readonly Ring[]
  /** Radius of the corners at the nose and at the tail, seen from above. */
  corners:readonly [number,number]
  /** Places along the side where a colour may change. */
  marks?:readonly number[]
  axles?:readonly number[];r?:number
  /** Metres between a tyre and its arch. */
  gap?:number
  look:Look
}
/** What a square of a shell shows. `z` is its middle on the side, and it is on the nose, the side or the tail. */
type Look=(ring:number,where:'nose'|'pillar'|'side'|'tail',z:number)=>number

const steps=4
/** A tall body of one skin: flat sides, round corners and open wheel arches. Its windows are holes, and the panes are drawn apart. */
function shell(m:Press,{rings,corners:[a,b],marks=[],axles=[],r=0,gap=.07,look}:Shell,panes=false){
  const R=r+gap,side=[...marks]
  for(const z of axles)for(let i=0;i<=8;i++)side.push(z-R*Math.cos(i*Math.PI/8))
  side.sort((p,q)=>p-q)
  const arch=(z:number)=>axles.reduce((y,c)=>Math.abs(z-c)<R-1e-6?Math.max(y,r+Math.sqrt(R*R-(z-c)**2)):y,0)
  const rows=rings.map(([y,w,nose,tail]):P[]=>{
    const row:P[]=[[0,y,nose-.05],[(w-a)*.6,y,nose-.03]]
    for(let i=0;i<=steps;i++){const t=i/steps*Math.PI/2;row.push([w-a+a*Math.sin(t),y,nose+a-a*Math.cos(t)])}
    for(const z of side){const q=Math.min(tail-b,Math.max(nose+a,z));row.push([w,Math.max(y,arch(q)),q])}
    for(let i=0;i<=steps;i++){const t=i/steps*Math.PI/2;row.push([w-b+b*Math.cos(t),y,tail-b+b*Math.sin(t)])}
    row.push([(w-b)*.6,y,tail+.01],[0,y,tail+.015])
    return row
  })
  const first=2+steps,last=first+side.length+1
  const color=(k:number,ring:number)=>k<first-2?look(ring,'nose',0):k<first?look(ring,'pillar',0):
    k<last?look(ring,'side',((side[k-first-1]??-Infinity)+(side[k-first]??Infinity))/2):look(ring,'tail',0)
  const shades=new Set<number>()
  for(let ring=1;ring<rings.length;ring++)for(let k=1;k<rows[0].length;k++)shades.add(color(k-1,ring-1))
  for(const shade of shades)if((shade===glass)===panes)m.pair(rows,panes?white:shade,(k,ring)=>color(k,ring)===shade)
  if(panes)return
  m.face([...rows[0],...rows[0].slice(1,-1).reverse().map(([x,y,z]):P=>[-x,y,z])].reverse(),white)
}
/** The dark inside of the wheel arches. */
function under(m:Press,w:number,r:number,axles:readonly number[],from:number,to:number,low:number){
  m.box(0,low+.09,(from+to)/2,2*w-.3,.14,to-from-.4,rubber)
  for(const z of axles)m.box(0,r+.16,z,2*w-.5,2*r-.1,2*r+.5,rubber)
}
const each=(f:(s:number)=>void)=>{f(-1);f(1)}
/** A driver on the left, with the seat, the wheel and the dashboard. `y` is the height of the seat. */
function driver(m:Press,x:number,y:number,z:number,w:number,front:number){
  m.box(-x,y+.02,z,.5,.12,.5,0x34353a)
  m.box(-x,y+.4,z+.24,.48,.8,.1,0x34353a)
  m.box(-x,y+.34,z+.06,.4,.52,.24,0x344452)
  m.ball(-x,y+.78,z+.03,.1,.14,.11,0xaa836b)
  m.ball(-x,y+.86,z+.05,.107,.085,.12,0x37302e)
  each(s=>m.box(-x+s*.17,y+.34,z-.2,.09,.09,.42,0x344452))
  m.box(-x,y+.4,z-.42,.4,.05,.05,dark)
  m.box(0,y+.2,(front+z-.45)/2,w,.26,z-.45-front,dark)
}
function wiper(m:Press,s:number,from:number,to:number,y:number,z:number){
  const blade:P[]=[[from,y,z],[from,y+.035,z],[to,y+.2,z+.02],[to,y+.165,z+.02]]
  m.face(s>0?blade:blade.map(([x,h,q]):P=>[-x,h,q]).reverse(),dark)
}
function mirror(m:Press,x:number,y:number,z:number,h:number){
  each(s=>{
    m.box(s*(x+.05),y+h*.3,z-.03,.2,.035,.05,dark)
    m.box(s*(x+.14),y,z,.13,h,.1,dark,s*.12)
    m.box(s*(x+.14),y,z+.052,.1,h-.06,.01,0x9fb1ba,s*.12)
  })
}

export const VAN:Wheels={axles:[-1.65,1.6],x:.985,r:.35,steel:false}
const vanSkin:Shell={corners:[.26,.09],axles:VAN.axles,r:VAN.r,marks:[-1.62,-.62,-.56,2.3],rings:[
    [2.13,.74,-.98,2.46],[2.11,.82,-1.1,2.54],[2.04,.875,-1.24,2.6],[1.9,.905,-1.4,2.62],
    [1.24,.965,-2.02,2.64],[1.16,.98,-2.12,2.645],[1.1,.985,-2.38,2.65],[.98,.995,-2.55,2.655],[.76,1.005,-2.64,2.66],[.6,1.01,-2.66,2.66],[.34,1,-2.63,2.65],[.25,.97,-2.58,2.61]],
  look:(ring,where,z)=>ring===3&&(where==='nose'||where==='side'&&z>-1.7&&z<-.6)?glass:ring===3&&where==='tail'?tinted:ring>=9?dark:white}
export function van(){
  const m=new Press(),{axles,r}=VAN
  shell(m,vanSkin)
  driver(m,.46,.92,-1.12,1.7,-1.98)
  m.box(.46,.94,-1.12,.5,.12,.5,0x34353a);m.box(.46,1.32,-.88,.48,.8,.1,0x34353a)
  m.box(0,1.24,-.6,1.76,1.36,.04,0x3a3f44)
  under(m,.99,r,axles,-2.6,2.62,.2)
  mirror(m,.93,1.36,-1.62,.26)
  // Seams of the doors, and the rail that the side door runs on.
  each(s=>{
    for(const z of [-.59,.72])m.box(s*1.004,.95,z,.012,1.1,.014,dark)
    m.box(s*.995,1.12,1.5,.02,.03,1.7,dark)
    for(const z of [-.76,.88])m.box(s*1.01,1.02,z,.03,.035,.19,dark)
    m.box(s*.72,.83,-2.52,.36,.17,.16,dark,-s*.42)
    m.box(s*.72,.85,-2.545,.31,.08,.16,lamp,-s*.42)
    m.box(s*.93,1.2,2.64,.09,.5,.05,red)
  })
  m.box(0,.8,-2.7,.86,.16,.05,dark)
  m.box(0,.45,-2.7,1.3,.15,.04,rubber)
  m.box(0,.62,-2.715,.46,.105,.02,plate)
  m.box(0,1.16,2.675,.014,1.62,.012,dark)
  m.box(0,.86,2.685,.46,.105,.02,plate)
  m.box(0,.42,2.66,1.7,.14,.09,dark)
  return m.geometry()
}

export const BUS:Wheels={axles:[-3.28,2.95],x:1.23,r:.54,steel:true}
const busGap=.035
const busSkin:Shell={gap:busGap,corners:[.3,.16],axles:BUS.axles,r:BUS.r,marks:[-5.45,5.6],rings:[
    [3.05,1,-5.5,5.66],[3.03,1.1,-5.64,5.76],[2.95,1.19,-5.76,5.84],[2.78,1.225,-5.84,5.88],[2.44,1.235,-5.89,5.9],
    [1.12,1.255,-5.96,5.93],[1.02,1.26,-5.965,5.935],[.55,1.26,-5.95,5.94],[.34,1.25,-5.92,5.92],[.27,1.22,-5.87,5.88]],
  look(ring,where,z){
    if(ring===3&&(where==='nose'||where==='pillar'))return dark
    if(ring===4)return where==='tail'?glass:where==='side'&&z>5.5?white:glass
    return ring>=8?dark:white
  }}
export function bus(){
  const m=new Press(),{axles,r}=BUS
  // Thin strips bonded to the glass and ventilation slots have no visible back.
  function strip(s:number,x:number,y:number,z:number,h:number,w:number,colour:number){
    const l=z+s*w/2,r=z-s*w/2,b=y-h/2,t=y+h/2
    m.face([[s*x,b,l],[s*x,b,r],[s*x,t,r],[s*x,t,l]],colour)
  }
  const posts=[-4.34,-2.4,-.96,.36,1.8,3.69,5.01]
  shell(m,busSkin)
  driver(m,.62,.95,-4.95,2.2,-5.8)
  under(m,1.24,r,axles,-5.9,5.9,.22)
  for(const z of axles)m.box(0,2*r+busGap+.035,z,2.46,.05,2*(r+busGap)+.1,rubber)
  // The destination in amber light, on a dark band over the windscreen.
  m.box(0,2.62,-5.93,1.5,.2,.03,0x0d0f11)
  for(const [x,w] of [[-.55,.2],[-.22,.24],[.08,.18],[.33,.2],[.58,.16]] as const)m.box(x,2.62,-5.95,w,.11,.012,0xffb52e)
  each(s=>{
    for(const z of posts)m.box(s*1.249,1.78,z,.024,1.3,.078,dark)
    m.box(s*1.239,2.452,0,.026,.072,11.02,dark)
    m.box(s*1.254,1.153,0,.021,.068,11.13,dark)
    // Top-hung ventilation lights between the posts.
    for(const [a,b] of [[-4.34,-2.4],[.36,1.8],[1.8,3.69]]){
      strip(s,1.258,2.073,(a+b)/2,.047,b-a,dark)
      strip(s,1.261,2.113,(a+b)/2,.022,b-a-.06,steel)
    }
    // A dark and a light band under the windows, which leave the wheel arches open.
    for(const [y,h,x,color] of [[1.07,.05,1.262,dark],[.93,.09,1.264,0xe4edf0]] as const){
      const half=Math.sqrt(Math.max(0,(r+busGap)**2-(y-h/2-r)**2))
      let from=-5.45
      for(const to of [...axles.map(a=>a-half),5.45]){m.box(s*x,y,(from+to)/2,.01,h,to-from,color);from=to+2*half}
    }
    m.box(s*.86,.78,-5.9,.42,.18,.16,dark,-s*.3)
    m.box(s*.86,.8,-5.925,.36,.09,.16,lamp,-s*.3)
    m.box(s*1.05,1.32,5.9,.13,.62,.08,red)
    m.box(s*1.05,.86,5.92,.13,.14,.06,amber)
    wiper(m,s,.1,.72,1.18,-6.03)
  })
  // Hanging mirrors have separate wide-angle glass below the main pane.
  each(s=>{
    m.box(s*1.305,2.52,-5.74,.32,.059,.084,dark)
    m.box(s*1.438,2.42,-5.74,.053,.18,.067,rubber)
    m.box(s*1.438,2.174,-5.74,.197,.47,.108,dark,s*.15)
    for(const [y,h] of [[2.248,.274],[2.028,.116]])
      m.box(s*1.438,y,-5.682,.169,h,.013,0x9fb1ba,s*.15)
  })
  // The upper doors share the transparent side glazing. Keep the
  // lower kick panels on the outside of the opaque wheel-height shell.
  for(const z of [-5,-.3,4.35]){
    m.box(1.263,.72,z,.024,.8,1.26,dark)
    m.box(1.258,1.774,z,.04,1.34,.068,rubber)
    m.box(1.266,.343,z,.037,.048,1.24,steel)
    m.box(1.251,2.492,z,.039,.096,1.32,rubber)
    for(const d of [-1,1]){
      const centre=z+d*.316
      strip(1,1.284,.798,centre,.569,.505,glass)
      m.box(1.257,1.77,z+d*.597,.038,1.36,.071,rubber)
      strip(1,1.282,1.169,centre,.104,.57,rubber)
      // Recessed grab rails return to the stile behind the glass.
      const rail=z+d*.133
      m.box(1.16,1.648,rail,.036,1.006,.039,0xf6b62f)
      for(const y of [1.164,2.132])m.box(1.197,y,rail,.102,.042,.049,steel)
      for(const y of [.57,2.32])strip(1,1.288,y,z+d*.597,.157,.089,chassis)
      strip(1,1.294,.795,z+d*.024,.842,.032,rubber)
      strip(1,1.29,2.426,centre,.052,.556,dark)
      strip(1,1.289,.419,centre,.078,.515,chassis)
      strip(1,1.29,1.176,z+d*.52,.079,.084,amber)
    }
  }
  m.box(0,.44,-5.99,1.5,.13,.03,rubber)
  m.box(0,.62,-6.01,.46,.105,.02,plate)
  // The engine behind its grille, and a rear window.
  m.box(0,.82,5.945,1.62,.46,.02,dark)
  for(let i=0;i<4;i++)m.box(0,.68+i*.1,5.96,1.5,.022,.012,chassis)
  m.box(0,.46,5.95,.46,.105,.02,plate)
  // Batteries and air conditioning on the roof.
  for(const [z,l,h] of [[-3.1,2.3,.24],[.5,3.1,.2],[3.9,1.9,.26]] as const){
    m.box(0,3.03,z,1.66,h,l,0xdfe4e5)
    m.box(0,3.03+h/2+.012,z,1.3,.02,l-.3,0xc6cdcf)
    each(s=>{
      strip(s,.835,3.058,z,.126,l-.29,dark)
      for(const y of [3.018,3.058,3.098])strip(s,.842,y,z,.017,l-.25,steel)
    })
  }
  return m.geometry()
}

/** The colours of a room with its own light: brightest from above. */
function gleaming(m:Press){
  const g=m.geometry(),{color:c,normal:n}=g.attributes
  for(let i=0;i<c.count;i++){
    const k=n.getY(i)>.5?1:n.getY(i)<-.5?.95:.7+.12*Math.abs(n.getX(i))
    c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k)
  }
  return g
}
const benches=[-3.7,-2.9,-2.1,-1.3,1,1.8,2.6,3.4]
/** Seats over a wheel stand on its box. */
const raised=(z:number)=>BUS.axles.some(a=>Math.abs(z-a)<.8)?.32:0
/** The saloon of a bus: a floor, a pale ceiling with two rows of lamps, pairs of seats and yellow poles. */
export function saloon(){
  const m=new Press()
  m.box(0,.36,0,2.3,.06,11.2,0x4a4f55)
  m.box(0,2.66,.2,2.2,.04,10.8,0xcfd4d4)
  for(const z of benches)each(s=>{
    m.box(s*.74,.86+raised(z),z,.86,.1,.44,0x2f5583)
    m.box(s*.74,1.2+raised(z),z+.23,.84,.66,.08,0x2f5583)
  })
  each(s=>m.box(s*.62,2.63,.1,.12,.03,9.6,white))
  for(const z of [-4.2,-.95,.35,3.75])each(s=>m.box(s*.3,1.5,z,.035,2.3,.035,0xe8a839))
  return gleaming(m)
}
interface PassengerLook {
  height:number;girth:number;topInk:number;skin:number;hat:string;hairInk:number;hatInk:number
}
/** Passengers on some of the seats, and one who stands when there are many. */
export function riders(many:number,lookOf:(id:number)=>PassengerLook){
  const m=new Press()
  function person(id:number,x:number,y:number,z:number,standing=false){
    const look=lookOf(id),h=look.height,w=.148*look.girth
    // Rings around the shoulders, jaw and crown. The head leans towards
    // the aisle or the window. Keep each shoulder within its own seat.
    function rings(ink:number,rows:number[][],sides=6){
      m.sheet(rows.map(([up,width,depth,along,across=0])=>Array.from({length:sides+1},(_,i):P=>{
        const angle=i*2*Math.PI/sides
        return [x+across+width*Math.sin(angle),y+h*up,z+along+depth*Math.cos(angle)]
      })),ink)
    }
    const lean=standing?0:-.045,turn=.027*(id%3-1)
    rings(look.topInk,[[.01,w*.8,.105,0],[.32,w,.122,lean],[.46,w+.038,.102,lean],[.52,.083,.073,lean]])
    for(const side of [-1,1])rings(look.topInk,[[.11,.041,.045,lean-.112,side*w],[.23,.049,.048,lean,side*(w+.025)],[.44,.048,.062,lean,side*w]],5)
    const face=lean-.035
    rings(look.skin,[[.48,.052,.054,lean],[.56,.055,.088,face-.02,turn],[.66,.092,.112,face,turn],[.749,.077,.089,face,turn]])
    rings(look.hat==='none'?look.hairInk:look.hatInk,[[.59,.074,.061,face+.058,turn],[.69,.097,.12,face,turn],[.78,.081,.099,face,turn],[.81,0,0,face,turn]])
  }
  for(let k=0;k<many;k++){
    // Steps of 11 through 32 places reach each of them once.
    const place=(k*11+3)%32,side=place&1?1:-1,z=benches[place>>2]
    person(k*3+17,side*(place&2?.95:.53),.92+raised(z),z+.06)
  }
  if(many>9)person(73,-.17,1.26,.2,true)
  return gleaming(m)
}
/** The lit windows of a bus too far away to look into. Seen from inside, they are the bright far side of a near one. */
export function litWindows(){
  const m=new Press(),y=1.14,Y=2.56,x=1.285,X=1.255,shine=0xffe6bd
  m.face([[x,y,5.6],[x,y,-5.75],[X,Y,-5.7],[X,Y,5.6]],shine)
  m.face([[-x,y,-5.75],[-x,y,5.6],[-X,Y,5.6],[-X,Y,-5.7]],shine)
  // The driver keeps it darker behind the windscreen, and the destination stays free above it.
  m.face([[1.1,y,-6.02],[-1.1,y,-6.02],[-1.1,2.42,-5.94],[1.1,2.42,-5.94]],0xb39c78)
  return m.geometry()
}

function cabSkin(z:number,roof:number,axle:number):Shell{
  const tail=z+2.06
  return {corners:[.24,.07],axles:[axle],r:.5,marks:[z+.42,z+1.42,z+1.5],rings:[
    [roof+.02,.98,z+.62,tail-.12],[roof,1.08,z+.46,tail-.05],[roof-.1,1.16,z+.33,tail-.01],[roof-.45,1.19,z+.2,tail],
    [1.62,1.23,z+.04,tail],[1.5,1.235,z+.015,tail],[1.3,1.24,z,tail],[.82,1.245,z-.01,tail],[.5,1.24,z+.03,tail],[.4,1.2,z+.08,tail]],
  look:(ring,where,at)=>ring===3&&(where==='nose'||where==='side'&&at>z+.4&&at<z+1.45)?glass:ring>=7&&where!=='side'||ring>=8?dark:white}
}
/** The cab of a lorry over its front axle, from its nose at `z` with a roof at `roof`. */
function cab(m:Press,z:number,roof:number,axle:number,tall=false){
  const tail=z+2.06
  shell(m,cabSkin(z,roof,axle))
  driver(m,.58,1.22,z+1.15,2.1,z+.3)
  m.box(0,1.95,tail-.08,2.2,1.3,.03,0x4a4f55)
  m.box(0,.75,z+1.05,1.9,.7,1.7,rubber)
  // Grille, lamps, a step, wipers and a sun visor.
  m.box(0,1.14,z-.045,1.66,.42,.05,dark)
  for(let i=0;i<4;i++)m.box(0,1.0+i*.095,z-.075,1.56,.022,.02,steel)
  m.box(0,.6,z-.03,1.3,.16,.05,rubber)
  m.box(0,.63,z-.06,.46,.105,.02,plate)
  each(s=>{
    m.box(s*.93,.74,z+.03,.44,.2,.16,chassis,-s*.25)
    m.box(s*.93,.77,z+.005,.38,.11,.16,lamp,-s*.25)
    wiper(m,s,.08,.8,1.63,z-.03)
    m.box(s*1.24,1.42,z+1.3,.03,.045,.2,dark)
    for(const q of [z+.42,z+1.5])m.box(s*1.247,1.28,q,.01,.5,.014,dark)
    m.box(s*1.2,.52,z+1.75,.1,.05,.4,steel)
  })
  mirror(m,1.22,2.02,z+.3,.52)
  m.box(0,roof-.34,z+.13,1.9,.05,.26,dark)
  // The roof leads the wind over the load.
  if(tall){
    const rise=(w:number,h:number)=>Array.from({length:6},(_,i):P=>[w,roof+h*Math.sin(i/5*Math.PI/2),z+.55+(tail-z-.68)*i/5])
    m.pair([rise(0,.52),rise(.8,.5),rise(.96,.42),rise(1.02,0)],white)
    m.box(0,roof+.24,tail-.14,1.9,.42,.02,dark)
  }
}
/** A closed load space: rails along its edges, a stripe, and two doors at the back. */
function load(m:Press,from:number,to:number,low:number,high:number){
  const w=1.275
  shell(m,{corners:[.06,.05],rings:[[high,w-.07,from+.07,to-.05],[high-.02,w-.02,from+.02,to-.01],[high-.07,w,from,to],[high-.17,w,from,to],[low+.15,w,from,to],[low,w,from,to]],
    look:ring=>ring===2||ring===4?steel:white})
  each(s=>{
    m.box(s*(w+.004),low+(high-low)*.36,(from+to)/2,.006,.5,to-from-1.1,0xdfe2e2)
    // Hinges and locking bars.
    for(const x of [.38,.72])m.box(s*x,(low+high)/2,to+.03,.035,high-low-.2,.035,steel)
    for(let i=0;i<4;i++)m.box(s*(w-.05),low+.3+i*(high-low-.6)/3,to+.025,.12,.07,.03,chassis)
    m.box(s*.55,low+.62,to+.05,.28,.04,.03,steel)
    m.box(s*(w-.02),high-.1,to+.012,.06,.09,.02,red)
  })
  m.box(0,(low+high)/2,to+.02,.02,high-low-.12,.012,dark)
  // Lamps and the bar that keeps a car from sliding under.
  m.box(0,low-.24,to-.1,2.36,.17,.07,chassis)
  each(s=>{
    m.box(s*.95,low-.24,to-.05,.36,.13,.05,red)
    m.box(s*.71,low-.24,to-.05,.1,.13,.05,amber)
  })
  m.box(0,low-.24,to-.05,.46,.105,.03,plate)
}
/** Rails that keep people from the wheels, and flaps over them. */
function guards(m:Press,from:number,to:number,axles:readonly number[]){
  each(s=>{
    for(const y of [.62,.88])m.box(s*1.2,y,(from+to)/2,.04,.1,to-from,steel)
    for(const z of [from+.2,(from+to)/2,to-.2])m.box(s*1.17,.78,z,.04,.42,.06,chassis)
    for(const z of axles)m.box(s*1.06,1.06,z,.34,.03,1.04,rubber)
  })
}

export const LORRY:Wheels={axles:[-3.4,2.1,3.35],x:1.22,r:.5,steel:true}
export function lorry(){
  const m=new Press()
  cab(m,-4.7,2.95,-3.4)
  load(m,-2.5,4.68,1.08,3.55)
  m.box(0,.86,1,1,.34,7.2,chassis)
  guards(m,-1.9,1.3,[2.1,3.35])
  m.box(-.95,.75,-2.15,.5,.5,.6,steel)
  return m.geometry()
}
export const TRAILER:Wheels={axles:[3.9,5.2,6.5],x:1.22,r:.5,steel:true}
export function trailer(){
  const m=new Press()
  load(m,-5.35,8.18,1.12,3.95)
  m.box(0,.93,2,1,.32,12,chassis)
  guards(m,-1.7,3,[3.9,5.2,6.5])
  // The legs it stands on alone.
  each(s=>{m.box(s*.72,.72,-2.6,.12,.72,.12,steel);m.box(s*.72,.37,-2.6,.26,.04,.26,steel)})
  return m.geometry()
}
/** `pin` is how far the pin lies ahead of the middle of the whole lorry. The tractor turns about it. */
export const tractorWheels=(pin:number):Wheels=>({axles:[pin-6.9,pin-4],x:1.22,r:.5,steel:true})
export function tractor(pin:number){
  const m=new Press(),nose=pin-8.2
  cab(m,nose,3.35,pin-6.9,true)
  m.box(0,.8,(nose+2+1.15)/2,.95,.32,1.15-nose-2,chassis)
  m.box(0,1.02,0,.95,.08,1,rubber)
  each(s=>{
    m.box(s*.92,.72,(pin-5.5),.5,.52,.9,steel)
    m.box(s*1.06,1.03,pin-4,.34,.03,1.06,rubber)
    m.box(s*.8,.75,1.18,.3,.13,.05,red)
  })
  return m.geometry()
}

/** The road that lies dark under a body: half its width, and from where to where. */
export type Shade=readonly [w:number,from:number,to:number]
export const shades:Readonly<Record<'van'|'bus'|'lorry'|'artic',Shade>>={van:[.99,-2.6,2.62],bus:[1.24,-5.9,5.86],lorry:[1.24,-4.7,4.7],artic:[1.24,-5.35,8.18]}
export const tractorShade=(pin:number):Shade=>[1.24,pin-8.2,1.2]

export const lamps:Readonly<Record<'van'|'bus'|'lorry'|'artic',Lights>>={
  van:{front:[.85,.72,2.65,.42,1,.5],back:[1.2,.93,2.67,0,.3,2.9]},
  bus:{front:[.8,.86,6.02,.3,1.15,.55],back:[1.32,1.05,5.95,0,.42,3.6]},
  lorry:{front:[.77,.93,4.79,.25,1.2,.65],back:[.84,.95,4.665,0,1.15,.8]},
  artic:{front:[.77,.93,8.29,.25,1.2,.65],back:[.88,.95,8.165,0,1.15,.8]}}

/** One wheel about its own middle, with its outside to the right. */
export function wheel(r:number,heavy:boolean){
  const m=new Press()
  if(!heavy)m.wheel(0,0,r,1)
  else{
    const ring=(q:number,x:number,n=20):P[]=>Array.from({length:n},(_,i)=>[x,r+q*Math.sin(i*Math.PI*2/n),-q*Math.cos(i*Math.PI*2/n)])
    const closed=(row:P[])=>[...row,row[0]]
    m.sheet([closed(ring(r,-.3)),closed(ring(r,-.03)),closed(ring(r*.95,0))],rubber)
    m.sheet([closed(ring(r*.95,0)),closed(ring(r*.6,.004))],rubber)
    m.sheet([closed(ring(r*.6,.004)),closed(ring(r*.5,-.05))],steel)
    m.face(ring(r*.5,-.05),0xa9b0b4)
    // The bolts show that it turns.
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,y=r+r*.36*Math.sin(a),z=-r*.36*Math.cos(a)
      m.box(-.04,y,z,.03,.045,.045,i%4?steel:dark)
    }
    m.face(ring(r*.22,.03,10),steel)
    m.sheet([closed(ring(r*.26,-.05,10)),closed(ring(r*.22,.03,10))],chassis)
  }
  return m.geometry().translate(0,-r,0)
}

/** The windows of a body, to see through. */
const panes=(skin:Shell)=>{const m=new Press();shell(m,skin,true);return m.geometry()}
export const vanGlass=()=>panes(vanSkin),busGlass=()=>panes(busSkin),lorryGlass=()=>panes(cabSkin(-4.7,2.95,-3.4)),
  tractorGlass=(pin:number)=>panes(cabSkin(pin-8.2,3.35,pin-6.9))
