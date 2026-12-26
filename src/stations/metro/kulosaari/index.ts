import {platformLight} from '../../parts/platforms/illumination.js'
import {exitBoard,stationName} from '../../parts/platforms/wayfinding.js'
import {contactShadows} from '../kamppi/materials.js'
import {Group} from 'three'
import {Batch,stationFrame,type Station,type Point,type Obstacle} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {canopyAndStone,exitStrip,glazedTiles,information,runningMan} from './panels.js'

const iron=0x293740,steel=0x91a0a5,concrete=0x747476,light=0xfff7dc

export function createKulosaari(station:Station,quality:'light'|'high',nativeA=false){
  const group=new Group(),obstacles:Obstacle[]=[]
  group.name=station.fi
  const {world,length,half,centre}=stationFrame(station)
  const rows=16
  const atlas=typeof document==='undefined'?undefined:batchArtwork(1024,128*rows,function*(c){
    function drawRow(i:number){
      if(!i)return stationName(c,0,128,station.fi,station.sv)
      if(i===1||i===2)return exitBoard(c,i*128,128,['A','Ukko-Pekan porras','Ukko-Pekkas trappstig'],i===1?'↓':'↑')
      if(i===5||i===6)return exitStrip(c,128*i,i===5?1:-1)
      if(i===7)return runningMan(c,128*i)
      if(i===9)return information(c,128*i)
      if(i===8){
        const y=i*128
        c.fillStyle='#be1c24';c.fillRect(0,y,1024,128)
        c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle'
        c.font='bold 56px Arial'
        c.fillText('Hätäpuhelin',512,y+35)
        c.fillText('Nödtelefon',512,y+95)
        return
      }
      c.font='bold 76px Arial'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillStyle='#f5faff'
      c.fillRect(0,i*128,1024,128)
      c.fillStyle='#152e44'
      c.fillText(i===3?'Hissi    Hiss':'Ei kulkua    Ej genomgång',512,i*128+66,960)
    }
    for(let i=0;i<=9;i++){drawRow(i);yield}
    glazedTiles(c,12*128)
  })
  const floor=typeof document==='undefined'?undefined:batchArtwork(1024,3072,canopyAndStone)
  const solid=new Batch(world),glass=new Batch(world),deck=new Batch(world,floor,undefined,([x,y,z])=>
    [x/4,y===0?1-(855+z*256)/3072:(684+z*256)/3072]),letters=new Batch(world,atlas)
  const box=solid.box.bind(solid)
  function label(x:number,y:number,z:number,dx:number,dz:number,w:number,h:number,row:number,n=1){
    const p=(u:number,v:number):Point=>[x+dx*u*w,y+h*v,z+dz*u*w]
    const intensity=row>=9?.83:1.16
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[intensity,intensity,intensity,intensity],
      1,(n-.02)/rows,1-(row+n-.01)/rows)
  }
  // The mapped outer edge stays at deck level. Recess the supporting concrete.
  box(length/2,-1.32,0,length,1.31,6.6,concrete)
  const west=nativeA?-4:-16,east=nativeA?98:92,mid=(east+west)/2,span=east-west
  const shade=contactShadows(world)
  const seats=[24,32,48,56,72,80]
  box(mid,3.54,0,span,.34,4.35,iron)
  deck.quad([west,3.52,-2.16],[east,3.52,-2.16],[east,3.52,2.16],[west,3.52,2.16],0xffffff)
  for(let x=west;x<=east;x+=2)box(x,3.494,0,.03,.028,4.32,steel)
  for(const z of [-2.17,-.96,0,.96,2.17]){
    const edge=Math.abs(z)>2
    box(mid,edge?3.415:3.47,z,span,edge?.46:.048,edge?.085:.03,edge?0x47474a:0x777677)
  }
  for(const s of [-1,1]){
    const shade=(x:number,d:number)=>{
      const column=x<11?0:Math.max(0,1-Math.abs(x%8-4)/.76)
      const seat=d>1?0:seats.some(at=>Math.abs(x-at)<1.36)?.46*(1-d):0
      const sun=s<0?.93+.08*Math.min(2,d):.97
      const light=.13*Math.cos(x*Math.PI)*Math.max(0,1-Math.abs(d-2.52)*1.25)
      const shadow=.19*Math.max(0,1-Math.abs(d-1.6))*Math.max(0,1-Math.abs((x+1)%4-1))
      return sun*(1-.63*column*Math.max(0,1-d)-seat-shadow)*(.94+.064*Math.cos(x*.68)+light)
    }
    const bands=[[0,.5],[.5,1.3],[1.3,1.9],[1.9,2.52],[2.52,half(0)]],steps=Math.round(length*2)
    for(let i=0;i<steps;i++)for(const [a,b] of bands){
      const x=length*i/steps,t=length*(i+1)/steps
      deck.quad([x,0,s*a],[t,0,s*a],[t,0,s*b],[x,0,s*b],0xffffff,
        [shade(x,a),shade(t,a),shade(t,b),shade(x,b)])
    }
    box(length/2,-.18,s*3.23,length,.175,.18,0xc0bdb4)
    // The full-length windbreak stands beyond the conductor. Skylights project over it.
    const z=s*7.85
    box(mid,-3.6,z,span,3.57,.23,0x535154)
    box(mid,-.044,z,span,.058,.255,0x9b9792)
    for(let x=west;x<east;x+=2){
      const cool=x%6===0?0x548984:0x85b8b2,r=z-s*.02
      glass.quad([x,0,z],[x+2,0,z],[x+2,3.8,z],[x,3.8,z],cool,[.32,.56,1.47,1.12])
      glass.quad([x,.07,r],[x+2,.07,r],[x+2,1.32,r],[x,1.19,r],0x40655d,[.21,.22,.74,.57])
      glass.quad([x,.07,r],[x+.12,.07,r],[x+1.67,3.76,r],[x+1.55,3.76,r],0xdde8ec,[.48,.65,1.18,1.3])
      for(const h of [1.25,2.5]){
        glass.quad([x,h-.163,r],[x+2,h-.163,r],[x+2,h,r],[x,h,r],0x779f9d,[.24,.28,1.4,1.6])
        box(x+1,h-.046,z,.019,.074,.065,steel)
      }
      if(x%4){
        box(x,0,z,.075,3.82,.095,iron)
        for(const y of [.09,1.21,2.45,3.65])box(x,y,z,.17,.072,.16,iron)
      }
    }
    const wing=(x:number,d:number):Point=>[x,3.84+(d-2)*.079,s*d]
    glass.quad(wing(west,2),wing(east,2),wing(east,8.6),wing(west,8.6),0xe5f0ec,[1.81,1.81,1.39,1.39])
    for(const h of [1.25,2.5,3.75]){
      box(mid,h,z,span,.023,.045,0x596c69)
      box(mid,h+.025,z,span,.009,.055,0xb7d3cb)
    }
    for(const d of [2.14,3.64,5.1,6.6,8.6])box(mid,wing(0,d)[1]-.062,s*d,span,.103,.071,steel)
    for(let x=west;x<=east;x+=2){
      if(x%4===0||x===east){
        box(x,-.06,z,.13,3.86,.15,iron)
        box(x,3.39,s*5.35,.122,.4,6.45,iron)
        box(x,3.379,s*5.35,.203,.04,6.45,0x41494b)
        box(x,3.77,s*5.35,.19,.04,6.45,0x607172)
        solid.quad([x-.102,3.378,s*2.15],[x+.102,3.378,s*2.15],[x+.102,3.378,s*8.57],
          [x-.102,3.378,s*8.57],0x536363,[.56,.63,1.05,1.14])
      }
      box(x,3.25,s*2.335,.066,.059,.32,steel)
      box(x,3.25,s*2.17,.066,.19,.065,steel)
      box(x,3.08,s*2.48,.235,.316,.242,0xb0aba4)
      if(quality==='high')for(const side of [-1,1]){
        const a=x+.119*side
        solid.quad([a,3.09,s*2.36],[a,3.09,s*2.6],[a,3.39,s*2.6],[a,3.39,s*2.36],
          0xbfb9ad,[.29,.49,1.2,.82])
        box(x+side*.048,3.057,s*2.48,.012,.014,.219,0x393e3d)
      }
      box(x,3.062,s*2.48,.224,.018,.231,iron)
      solid.quad([x-.09,3.059,s*2.39],[x+.09,3.059,s*2.39],
        [x+.09,3.059,s*2.57],[x-.09,3.059,s*2.57],light,[1.35,1.35,1.35,1.35])
      box(x,3.79,s*7.84,.113,.52,.094,steel)
      if(x%4&&x!==east)continue
      solid.quad([x,3.79,s*2],[x,3.79,s*8.57],wing(x,8.57),wing(x,2),steel,[.36,.6,.86,1])
      if(quality==='high'){
        for(let k=1;k<4&&x+k<east;k++){
          const a=x+k-.02,b=x+k+.02
          solid.quad(wing(a,2.1),wing(b,2.1),wing(b,8.58),wing(a,8.58),steel)
        }
        for(const h of [1.25,2.5])box(x,h-.046,z,.28,.093,.23,iron)
      }
    }
    for(let x=0;x<length;x+=2){
      const polygon=(i:number,r:number,h=3.423):Point=>[x+r*Math.cos(i*Math.PI/6),h,s*.61+r*Math.sin(i*Math.PI/6)]
      for(let j=0;j<12;j++){
        solid.quad(polygon(j,.14),polygon(j+1,.14),polygon(j+1,.14,3.52),polygon(j,.14,3.52),0x383435)
        solid.quad(polygon(j,.14),polygon(j+1,.14),polygon(j+1,.089),polygon(j,.089),iron)
        solid.quad(polygon(j,.089),polygon(j+1,.089),polygon(j+1,0),polygon(j,0),x%4?0xffd392:0x655f57,[1,1,1.88,1.88])
      }
    }
  }

  function block(x:number,radius:number){
    const [px,,pz]=world([x,0,0])
    obstacles.push({stationId:station.id,x:px,z:pz,radius})
  }
  function bin(x:number){
    block(x,.25)
    for(let j=0;j<16;j++){
      const rim=(k:number,h:number,r:number):Point=>[x+r*Math.cos(k*Math.PI/8),h,r*Math.sin(k*Math.PI/8)]
      const shade=.68+.25*Math.sin(j*1.41)
      solid.quad(rim(j,.49,.21),rim(j+1,.49,.21),rim(j+1,.97,.23),rim(j,.97,.23),0xc3c5bf,[shade*.61,shade*.72,shade,shade])
      solid.quad(rim(j,.97,.23),rim(j+1,.97,.23),rim(j+1,.98,.179),rim(j,.98,.179),0xe2e1da)
      solid.quad(rim(j,.98,.179),rim(j+1,.98,.179),rim(j+1,.98,0),rim(j,.98,0),0x212526)
    }
  }
  function bench(x:number,side:number){
    for(let i=-2;i<=2;i++)block(x+i*.49,.35)
    for(const k of [-1,1]){
      shade.shadow(x+k*.91,0,.006,.56,.47)
      box(x+k*.91,0,0,.104,.36,.104,steel)
      box(x+k*.91,.01,0,.23,.023,.23,0x6e7478)
      box(x,.34,k*.119,2.38,.064,.05,steel)
    }
    const slats=[[.27,.41,.13,.43],[.122,.43,-.014,.429],[-.022,.429,-.163,.435],
      [-.17,.435,-.215,.46],[-.215,.46,-.232,.52],[-.234,.531,-.253,.642],
      [-.255,.652,-.275,.764],[-.277,.773,-.297,.881],[-.297,.881,-.319,.903]]
    for(let i=-2;i<=2;i++)for(const [a,h,b,t] of slats){
      const depth=.034/Math.hypot(a-b,t-h)
      const point=(k:number,d:number,y:number,r:number):Point=>
        [x+i*.49+k*.233,y+r*(b-a)*depth,side*(d-r*(t-h)*depth)]
      const colour=i%2?0xd4ba92:0xe2c69a
      solid.quad(point(-1,a,h,0),point(1,a,h,0),point(1,b,t,0),point(-1,b,t,0),colour,[.96,1.1,.85,.77])
      solid.quad(point(-1,a,h,1),point(1,a,h,1),point(1,b,t,1),point(-1,b,t,1),colour,[.38,.44,.74,.62])
      for(const k of [-1,1])solid.quad(point(k,a,h,0),point(k,a,h,1),point(k,b,t,1),point(k,b,t,0),0x97795a)
      solid.quad(point(-1,a,h,0),point(-1,a,h,1),point(1,a,h,1),point(1,a,h,0),0xa48b65)
      solid.quad(point(-1,b,t,0),point(-1,b,t,1),point(1,b,t,1),point(1,b,t,0),0xead6ac)
    }
  }
  for(const [i,x] of seats.entries())bench(x,i%2?-1:1)
  for(const x of [20,44,68]){
    box(x+.68,.049,0,1.17,1.119,.476,steel)
    box(x+.68,1.17,0,1.21,.046,.494,iron)
    for(const k of [-1,1]){
      block(x+.68+k*.31,.31)
      box(x+.68,.11,k*.24,.021,1.031,.02,iron)
      for(const j of [-1,1]){
        box(x+.68+j*.52,.14,k*.251,.024,.98,.033,0xbec5c8)
        box(x+.68+j*.056,.47,k*.26,.036,.16,.034,iron)
      }
      label(x+.68,.75,k*.26,k,0,.69,.198,8)
      box(x+.68,2.73,k*1.54,.119,.286,.791,iron)
      box(x+.68,3.016,k*1.54,.06,.51,.064,steel)
      for(const s of [-1,1])label(x+.68+s*.07,2.747,k*1.54,0,-s,.756,.248,7)
    }
  }
  // Paired uprights in the centre of the island, clear of the landing and both door aisles.
  for(let x=12;x<length;x+=8){
    for(const s of [-1,1])box(x,0,s*.14,.12,3.55,.085,iron)
    box(x,.002,0,.25,.034,.45,0x55595a)
    for(const y of [.12,1,2.42,3.3])box(x,y,0,.12,.115,.26,iron)
    block(x,.2)
    if((x-20)%24)bin(x+.29)
    if((x-12)%24===0&&x<84){
      box(x+3,2.49,0,3.64,.77,.145,iron)
      box(x+3,2.51,0,3.677,.716,.119,steel)
      for(const s of [-1,1]){
        label(x+3,2.88,s*.079,s,0,3.575,.346,0)
        label(x+3,2.516,s*.079,s,0,3.575,.36,s>0?5:6)
      }
      for(const d of [1.53,4.47])box(x+d,3.26,0,.05,.26,.05,steel)
      if(x!==36)continue
      box(x+3,.754,0,3.738,1.441,.104,iron)
      box(x+3,.732,0,3.765,.035,.126,steel)
      box(x+3,2.188,0,3.765,.035,.126,steel)
      for(let j=0;j<=8;j++)block(x+1.16+j*.46,.24)
      for(const s of [-1,1]){
        box(x+3+s*1.857,0,0,.07,2.22,.13,steel)
        box(x+3+s*1.857,.004,0,.17,.029,.175,steel)
        label(x+3,.8,s*.059,s,0,3.582,1.338,9,3)
      }
    }
  }
  if(!nativeA){
  // Upper escalator mouths and adjacent lift. The transfer to street level is discrete.
  box(-6,-1.35,0,11.98,.14,6.25,iron)
  box(-6,2.61,0,11.98,.92,6.18,0xb6aea1)
  box(-11.94,-1.21,0,.12,3.82,6.18,0x21343d)
  box(-6,-1.21,2.21,11.98,3.82,1.76,0xb6aea1)
  box(-6,-1.21,-2.93,11.98,3.82,.32,0xb6aea1)
  for(const z of [-2.7,-1.32,.06,1.44,2.84])box(.04,0,z,.12,2.65,.095,steel)
  // Two escalators and a stair disappear behind the rail bed. Stop the visible run
  // above the shared formation and close the sightline with a dark return.
  box(-2.87,-1.21,-.65,.12,3.82,4.14,0x243741)
  for(const z of [-2,-.64,.74]){
    box(-1.51,2.55,z,2.95,.06,.12,light)
    for(let i=0;i<8;i++){
      box(-.17-i*.34,-.16-i*.15,z,.34,.15,1.25,steel)
      box(-.025-i*.34,-.023-i*.15,z,.05,.016,1.25,i?iron:0xfabf2e)
    }
    for(const d of [-.61,.61]){
      const a=z+d
      solid.quad([.12,0,a],[-2.8,-1.2,a],[-2.8,-.25,a],[.12,.95,a],steel,[.5,.2,.4,1])
      solid.quad([.12,.92,a],[-2.8,-.28,a],[-2.8,-.2,a],[.12,1,a],iron)
      box(.12,0,a,.13,.98,.08,steel)
      box(.19,.74,a,.02,.08,.05,0x71edb7)
    }
  }
  box(.015,.01,2.12,.05,2.53,1.45,iron)
  for(const z of [1.82,2.47])box(.056,.02,z,.04,2.2,.62,steel)
  label(.08,2.27,2.13,0,-1,1.25,.31,3)
  box(.03,2.67,0,.19,.76,5.92,iron)
  label(.14,2.72,0,0,-1,5.82,.66,2)
  }
  if(nativeA){
    // The existing b786151 shell continues past the canopy. Keep the stair cladding on its outside faces.
    const door=94.23,store=east-door,end=105.46,stair=end-east,cladding=(end+east)/2
    box(cladding,3.588,0,stair+.11,.066,2.99,steel)
    box(end,-1.23,0,.04,4.82,2.92,0x78898b)
    box((door+length)/2,-1.31,0,door-length,1.306,6.58,concrete)
    box(door+.08,0,0,.18,3.52,2.97,iron)
    for(let i=0;i<2;i++)label(door-.012,1.75*i,0,0,1,2.85,1.75,12,4)
    box(door-.039,0,0,.055,2.59,2.58,0x101515)
    for(const k of [-1,1]){
      box(door-.091,.009,k*.618,.05,2.49,1.221,steel)
      for(let j=0;j<20;j++){
        const a=k*(.018+j*.06),b=a+.061*k
        const shade=(x:number)=>.54+.34*Math.cos(4*x-2.7)+.043*Math.sin(63*x)
        solid.quad([door-.118,.012,a],[door-.118,.012,b],[door-.118,2.49,b],[door-.118,2.49,a],
          0xb7b0a1,[shade(a),shade(b),shade(-b),shade(-a)])
      }
      box(door-.08,0,k*1.41,.2,3.52,.144,iron)
      box(door+store/2,0,k*1.467,store,3.63,.051,iron)
      for(let j=0;j<2;j++)label(door+store/2,1.8*j,k*1.504,k,0,store,1.8,12,4)
      box(cladding,-1.23,k*1.443,stair,4.82,.036,0x78898b)
      box(cladding,1.11,k*1.47,6.41,.97,.04,iron)
      for(let j=-2;j<=2;j++){
        const s=cladding+j*1.26
        glass.quad([s-.6,1.16,k*1.498],[s+.6,1.16,k*1.498],[s+.6,2.03,k*1.498],
          [s-.6,2.03,k*1.498],0xa7cec9,[.42,.5,1.41,.84])
        box(s-.62,2.09,k*1.462,.018,1.50,.021,steel)
      }
      box(door-.07,2.57,k*1.657,.043,.046,.528,steel)
      box(door-.077,2.29,k*1.713,.115,.294,.532,iron)
      label(door-.139,2.312,k*1.713,0,1,.49,.249,7)
      box((length+door)/2,-.048,k*2.56,door-length,.049,.105,0xe7ae4c)
    }
    box(door-.126,1.42,.612,.028,.57,.956,iron)
    box(door-.148,1.45,.612,.021,.51,.891,0x263839)
    box(door-.168,1.56,.74,.012,.29,.221,0xe7e6d1)
    box(door-.21,.84,.127,.046,.437,.044,steel)
    for(const h of [.84,1.25])box(door-.161,h,.127,.104,.032,.039,steel)
  }
  for(const z of [-3.1,-1.32,1.32,3.1])box(length-.1,0,z,.062,1.035,.059,steel)
  for(const h of [.17,.62,1])box(length-.1,h,0,.06,.044,6.2,steel)
  box(length-.1,.63,0,.081,.271,1.46,iron)
  label(length-.146,.648,0,0,1,1.415,.233,4)

  const release=[shade.finish(group),solid.finish(group),deck.finish(group),letters.finish(group),glass.finish(group,.26)]
  const lamplight=platformLight(group,{world,length},floor,'open')
  if(lamplight)release.push(lamplight)
  return {group,centre,obstacles,dispose(){
    group.removeFromParent()
    for(const free of release)free()
    group.clear()
    floor?.dispose()
    atlas?.dispose()
  }}
}
