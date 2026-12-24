import {Texture,type Group} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import {planTriangles} from '../../parts/hall/deck.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {mitredSections} from './layout.js'
import {galleryEdge} from './gallery.js'
import {galleryCells} from './cells.js'
import {publicPlan,publicProfile} from './public-plan.js'

const retail=(id:string)=>id==='F'||id==='I'||id==='I lift'||id==='E'||id==='east link'
const {rooms}=publicPlan()
const shops=galleryCells(rooms.filter(r=>retail(r.id)))
const bus=galleryCells(rooms.filter(r=>r.id==='bus south'))
const level=shops.cells[0].polygon[0][1]

// Keep the compiled slope and all marked streets. Only the unclassified
// apron at the west stairs gets granite flags and darker transverse courses.
export function plazaTile(tile:Tile):Tile{
  if(tile.key!=='-42_-3')return tile
  const {dim,factor}=tile,ground=tile.ground.slice(),blocked=tile.blocked.slice()
  for(let z=-549;z< -490;z++)for(let x=-7994;x< -7930;x++){
    const u=x-tile.x,v=z-tile.z
    if(x>=-7972&&shops.walkable([x,level,z])){
      const cell=v*193+u
      blocked[cell>>3]|=1<<(cell&7)
    }
    if(x< -7987-(z+520)*.6||z> -495-(x+7960)*.32)continue
    for(let i=0;i<factor;i++)for(let j=0;j<factor;j++){
      const index=(v*factor+i+1)*dim+u*factor+j+1
      if(!ground[index])ground[index]=(z+516)%9===0?6:10
    }
  }
  return {...tile,ground,blocked}
}

// A continuous shop window reflected in dark glass. The top strip is
// reserved for the lettering on the south face above the display bays.
function windows(){
  return typeof document==='undefined'?new Texture():batchArtwork(1024,512,c=>{
    c.fillStyle='#192e36'
    c.fillRect(0,0,1024,512)
    c.fillStyle='#f8fbef'
    c.font='112px Arial'
    c.textAlign='center'
    c.fillText('A I N O A',512,109)
    const pane=c.createLinearGradient(0,128,0,512)
    pane.addColorStop(0,'#1e2d32');pane.addColorStop(.24,'#927250')
    pane.addColorStop(.6,'#46392d');pane.addColorStop(1,'#162a31')
    c.fillStyle=pane;c.fillRect(0,128,1024,384)
    for(let i=0;i<8;i++){
      const x=128*i
      c.fillStyle=i%3?'#332f29':'#c49860';c.fillRect(x+6,211,113,207)
      if(i===2||i===5){
        c.fillStyle=i===2?'#deab6d':'#7a9893';c.fillRect(x+6,211,113,207)
        c.fillStyle='#efe5cf';c.beginPath();c.arc(x+63,287,42,0,Math.PI*2);c.fill()
        c.fillStyle='#232b2e';c.font='bold 22px Arial';c.fillText(i===2?'KIRJA':'KOTI',x+63,295)
        c.fillRect(x+21,380,82,5)
      }else for(let j=0;j<4;j++){
        const y=248+j*42
        for(let k=0;k<8;k++){
          c.fillStyle=['#a45e40','#dfb67a','#453f38','#ead9b9','#71817e'][(k*k+j+3*i)%5]
          c.fillRect(x+9+k*13,y-12-(k+j)%4*4,11,26)
        }
        c.fillStyle='#241e1b';c.fillRect(x+4,y+11,118,7)
        c.fillStyle='#f4c989';c.fillRect(x+5,y+18,116,2)
      }
      const glow=c.createRadialGradient(x+64,178,4,x+64,178,65)
      glow.addColorStop(0,'#ffdea2');glow.addColorStop(1,'#e9913000')
      c.fillStyle=glow;c.fillRect(x,128,128,123)
      c.fillStyle='#fff4c9';c.fillRect(x+52,175,24,5)
      c.fillStyle='#15303e66';c.fillRect(x,128,128,384)
      c.fillStyle='#a7c7d52b';c.fillRect(x+7,128,38,384)
      c.fillStyle='#b9e8f01f';c.beginPath();c.moveTo(x,373);c.lineTo(x+128,276)
      c.lineTo(x+128,352);c.lineTo(x,449);c.fill()
    }
  })
}

export function plazaFront(group:Group,plain:Batch,screen:Batch,boundary:typeof shops.boundary){
  mallRoof(plain,screen)
  // The bus ceiling reaches past the I shop windows. Return its stone
  // plinth around the corner and seat the timber bench on that ledge.
  const ledge=publicProfile.terminal+3.68
  const {p:seat}=galleryEdge([-7952,ledge,-513.1],[-7947,ledge,-514.74])
  for(const s of [.45,2.52,4.59]){
    const [x,y,z]=seat(s,0)
    plain.box(x,y-.04,z,.23,.39,.45,0x41494b)
  }
  for(let i=0;i<6;i++){
    const d=i*.117-.34
    plain.quad(seat(0,.35,d),seat(5,.35,d),seat(5,.43,d),seat(0,.43,d),0x6e4932)
    plain.quad(seat(0,.43,d),seat(5,.43,d),seat(5,.43,d+.102),seat(0,.43,d+.102),0xc6935e)
  }
  const map=windows(),display=new Batch(p=>p,map)
  for(const {a,b,room} of boundary){
    if(!retail(room.id)||a[1]!==level||Math.min(a[0],b[0])> -7940)continue
    const {p,length}=galleryEdge(a,b)
    if(length<.01)continue
    const count=Math.ceil(length/1.49)
    const doorEnd=Math.abs(a[0]-b[0])<.01&&a[0]< -7957
    const band=(l:number,r:number,h:number,t:number,d:number,tint:number)=>
      plain.quad(p(l,h,d),p(r,h,d),p(r,t,d),p(l,t,d),tint,[.64,.64,1,1])
    // Leave the bus gallery clear below its roof and close the skirt
    // against the higher terrain on the north side.
    const terminal=publicProfile.terminal
    const baseCount=Math.ceil(length/.25)
    for(let i=0;i<baseCount;i++){
      const l=i*length/baseCount,r=(i+1)*length/baseCount
      const aboveBus=[l,(l+r)/2,r].some(s=>bus.walkable([p(s,0)[0],terminal,p(s,0)[2]]))
      band(l,r,aboveBus?terminal+3.68-level:-5.2,-3.11,0,0x44484a)
    }
    band(0,length,-.69,-.32,0,0x2a3438)
    for(let i=0;i<count;i++){
      const l=i*length/count,r=(i+1)*length/count
      display.quad(p(l,-3.11),p(r,-3.11),p(r,-.69),p(l,-.69),0xffffff,
        [.56,.63,1,.89],(i%4)*.25,.735,.01,(i%4+1)*.25)
      band(l,l+.068,-3.12,-.66,-.045,0x293336)
      band(l,r,-1.23,-1.185,-.036,0x242a2d)
      if(length<1.3||doorEnd)continue
      band(l,l+.058,.08,2.7,-.097,0xa6a7a1)
      band(l,r,1.08,1.124,-.086,0x35464b)
      band(l,r,2.54,2.63,-.089,0x39464a)
      band(l,r,.12,.19,-.091,0x29383f)
      plain.quad(p(l,.19,-.067),p(r,.19,-.067),p(r,2.54,-.067),p(l,2.54,-.067),
        [0x29414a,0x344951,0x91afb8,0x819ca4],[.88,.84,.93,.95])
      if(r-l>.6){
        plain.quad(p(l+.08,.19,-.073),p(l+.24,.19,-.073),p(r-.06,2.54,-.073),p(r-.22,2.54,-.073),
          [0x304852,0x374f58,0x9ab8bd,0x8fadb4])
      }
      screen.quad(p(l,2.68,-.12),p(r,2.68,-.12),p(r,3.54,-.12),p(l,3.54,-.12),
        0xfffcf6,undefined,Math.round((r-l)/.17),5)
    }
    if(length<1.3||doorEnd)continue
    const lip=room.id==='I'&&a[2]===-516.2&&b[2]===a[2]?.75:.22
    plain.quad(p(0,-.66),p(length,-.66),p(length,-.66,-lip),p(0,-.66,-lip),0xa27b54)
    band(0,length,-.66,-.46,-lip,0xe6e1d7)
    plain.quad(p(0,-.46),p(length,-.46),p(length,-.46,-lip),p(0,-.46,-lip),0x6a7373)
  }
  const sign=(x:number,y:number):Point=>[x,level+y,-516.02]
  display.quad(sign(-7955.7,2.66),sign(-7950.3,2.66),sign(-7950.3,3.56),sign(-7955.7,3.56),
    0xffffff,undefined,.99,.236,.755,.01)
  const dispose=display.finish(group)
  return ()=>{dispose();map.dispose()}
}

// The mall bridges Merituulentie above the level 1 ceilings. The west
// setbacks follow the fitted stair heads. Stop short of the level 2 B link.
function mallRoof(plain:Batch,screen:Batch){
  const outline:Point[]=[
    [-7958.4,0,-514.85],[-7958.4,0,-528.4],[-7955.6,0,-531],
    [-7955.6,0,-545.5],[-7972.4,0,-545.5],[-7972.4,0,-552.5],
    [-7961.6,0,-555],[-7961.6,0,-579.6],[-7944,0,-579.6],
    [-7934,0,-571],[-7926,0,-528],[-7944,0,-521],[-7944,0,-517],[-7946,0,-514.85],
  ]
  const base=level+3.63,top=level+8.64
  const rim=mitredSections([outline.at(-1)!,...outline,outline[0]],.19).slice(1,-1)
  const at=([x,,z]:Point,y:number):Point=>[x,y,z]
  for(const [i,j,k] of planTriangles(outline.map(([x,,z])=>[x,z]))){
    for(const y of [base,top]){
      const c=at(outline[k],y)
      plain.quad(at(outline[i],y),at(outline[j],y),c,c,y===base?0x65594b:0x9c9b90)
    }
  }
  for(const [i,a] of outline.entries()){
    const j=(i+1)%outline.length,b=outline[j]
    const {p,length}=galleryEdge(a,b)
    const bays=Math.ceil(length/1.48)
    const span=length/bays
    const band=(l:number,r:number,y:number,h:number,c:number)=>
      plain.quad(p(l,y),p(r,y),p(r,h),p(l,h),c,[.72,.75,1,1])
    band(0,length,base,base+.24,0x353d40)
    band(0,length,base+.24,base+.48,0xe5e2d9)
    for(let n=0;n<bays;n++){
      const l=n*span,r=l+span
      if(bays>=5&&n>=1&&n<bays-1){
        const low=base+1.04,high=top-.94
        band(l,r,low,low+.15,0x28363d)
        plain.quad(p(l,low+.15),p(r-.09,low+.15),p(r-.09,high),p(l,high),
          [0x273b45,0x324855,0x8097a0,0x6a848f])
        band(r-.09,r,low+.15,high,0x273138)
        screen.quad(p(l,base+.48),p(r,base+.48),p(r,low),p(l,low),0xfffdf5,undefined,8,3)
        screen.quad(p(l,high),p(r,high),p(r,top),p(l,top),0xfffdf5,undefined,8,5)
      }else screen.quad(p(l,base+.48),p(r,base+.48),p(r,top),p(l,top),0xfffdf5,undefined,8,22)
    }
    const [u,v]=rim[i],[w,q]=rim[j]
    plain.quad(at(v,top),at(q,top),at(q,top+.4),at(v,top+.4),0xd6d5cd)
    plain.quad(at(u,top),at(w,top),at(w,top+.4),at(u,top+.4),0x52595a)
    plain.quad(at(v,top+.4),at(q,top+.4),at(w,top+.4),at(u,top+.4),0xf6f5ee)
    plain.quad(at(v,top),at(q,top),at(b,top),at(a,top),0x525858)
  }

  // Recessed mechanical penthouse behind the south glazing.
  plain.box(-7939,top-.06,-542,8,2.28,18,0x677278)
  plain.box(-7939,top+2.2,-542,8.35,.2,18.35,0xd1d2cb)
  plain.box(-7939,top+2.38,-542,7.8,.12,17.8,0x545e62)
  for(let i=0;i<9;i++){
    plain.box(-7939,top+.23+i*.2,-532.96,7.6,.083,.15,0x333d40)
    plain.box(-7943.04,top+.23+i*.2,-542,.15,.083,17.6,0x333d40)
  }
  // Raised strip lights and planted beds on the setback terrace.
  for(const [x,z,bays] of [[-7952,-521,6],[-7951,-539,5],[-7957,-565,7]]){
    const depth=bays*1.35
    plain.box(x,top-.05,z,3.54,.48,depth+.36,0x626765)
    for(let i=0;i<bays;i++){
      const start=z-depth/2+i*1.35
      for(const side of [-1,1]){
        const edge=x+side*1.65
        plain.quad([edge,top+.43,start],[edge,top+.43,start+1.26],
          [x,top+1.06,start+1.26],[x,top+1.06,start],
          side===1?0x597786:0x91abb3,[.73,.79,1,1])
        plain.quad([edge,top+.43,start+1.26],[edge,top+.43,start+1.35],
          [x,top+1.06,start+1.35],[x,top+1.06,start+1.26],0xd0d5cf)
      }
    }
    for(const end of [z-depth/2,z+depth/2]){
      const peak:Point=[x,top+1.06,end]
      plain.quad([x-1.65,top+.43,end],[x+1.65,top+.43,end],peak,peak,0x465b63)
    }
  }
  for(const [x,z,w,d] of [[-7947,-523,3.4,10],[-7946,-539,4,16],[-7966,-549,9,3],[-7951,-564,5,21]]){
    plain.box(x,top-.04,z,w,.36,d,0x77796e)
    plain.box(x,top+.29,z,w-.3,.14,d-.3,0x647447)
    for(let i=0;i<Math.floor(d);i++){
      const offset=Math.sin(i*1.72)
      plain.box(x+offset*.32,top+.41,z-d/2+.56+i,w-1.13,.14+.09*offset,.92,
        [0x6f7942,0x75814e,0x657140,0x617343][i%4])
    }
  }
}
