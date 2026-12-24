import {hameentieWindow,pavilion,streetSigns,wellLength} from './pavilion.js'
import type {Tile} from '../../../town/ground/spatial.js'
import type {Group} from 'three'
import {bandRed} from '../../parts/platforms/symbols.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import type {StreetThreshold,DepartureScreen} from '../../parts/access/street-portal.js'
import {add,dist,dot,mix,normal,point,sample,unit,type Plan,type Passage,type Section} from '../../parts/access/passage.js'
import {contactShadows,validator} from '../kamppi/materials.js'
import {clockHands} from './kurvi-bank.js'
import {Batch} from '../../parts/platforms/frame.js'
import {signBlue,signSymbol} from '../../parts/platforms/symbols.js'
import {exitBoard} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,finishes,polished} from '../../parts/platforms/finishes.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {bankHalf,lobbyWidth,bankPosts,stationBins,warningStuds} from './north-apron.js'
import {kurviStreets,stairPartition,type kurviPassages} from './kurvi.js'

function bankSignals(group:Group,art:Batch,signs:ReturnType<typeof concourseSigns>,s:Passage){
  const map=typeof document==='undefined'?undefined:batchArtwork(1024,128,c=>exitBoard(c,0,128,['A-E','',''],'↑',0,1024,128,true))
  const exits=new Batch(p=>p,map)
  const n=normal(s.axis),offset=(bankHalf+lobbyWidth)/2
  const at=(u:number,h:number,d:number)=>point(add(add(s.start,s.axis,u),n,d),s.y+s.rise*u/s.len+h)
  const bays=Math.round(s.len/2.82),w=bankHalf
  for(let j=0;j<bays;j++){
    const a=j*s.len/bays,b=(j+1)*s.len/bays,m=(a+b)/2
    const base=(u:number,v:number,h:number,l:number,r:number,c:number,lit?:number[])=>
      art.quad(at(u,h,l),at(u,h,r),at(v,h,r),at(v,h,l),c,lit)
    for(const d of [-w+.065,w-.065,-.81,.81]){
      base(a,b,2.857,d-.036,d+.036,0x67625e,[.36,.71,.65,.31])
      art.quad(at(a,2.857,d),at(b,2.857,d),at(b,2.96,d),at(a,2.96,d),0x212327)
    }
    for(const u of [a+.24,a+.79,b-.79,b-.24]){
      base(u,u+.045,2.92,-w,w,0x4a4645)
      art.quad(at(u,2.92,-w),at(u,2.92,w),at(u,2.97,w),at(u,2.97,-w),0x232326)
    }
    for(const u of [m-.115,m+.115]){
      art.quad(at(u,2.76,-w),at(u,2.76,w),at(u,2.97,w),at(u,2.97,-w),0x79746e,[.89,.81,.19,.25])
    }
    base(m-.115,m+.115,2.76,-w,w,0x4d4642)
    for(const v of [-1,0,1]){
      const d=v*s.laneWidth
      base(m-.052,m+.052,2.757,d-.778,d+.778,light,[1.45,1.94,1.64,1.37])
    }
    for(const k of [-1,1]){
      const d=k*(w-.027)
      art.quad(at(a,2.52,d),at(b,2.52,d),at(b,2.63,d),at(a,2.63,d),0x716d66,[.4,.51,1.33,1.24])
      art.quad(at(a,2.63,d),at(b,2.63,d),at(b,2.97,d),at(a,2.97,d),0x37343a,[.73,.66,.41,.26])
    }
  }
  for(const k of [1,-1]){
    const axis:Plan=[s.axis[0]*k,s.axis[1]*k],t=k===1?0:1,h=s.y+t*s.rise
    const centre=sample(s,t,.5)
    const p=(x:number,y:number,d:number)=>point(add(add(centre,n,d),axis,x),h+y)
    for(const d of [-offset,offset]){
      const q=add(add(centre,n,d),axis,-.119)
      const door=(v:number,h:number)=>p(-.124,h,d-v)
      art.quad(door(-1.01,2.764),door(1.01,2.764),door(1.01,2.97),door(-1.01,2.97),0x363232,[1,.91,.41,.42])
      if(k>0)signs.face(q,axis,h+2.337,2.02,.22,'lift')
      else{
        exits.quad(door(-1.01,2.31),door(1.01,2.31),door(1.01,2.561),door(-1.01,2.561),0xffffff)
        art.quad(door(-1.01,2.561),door(1.01,2.561),door(1.01,2.764),door(-1.01,2.764),bandRed)
        const hood=(v:number,y:number,x=0)=>p(-.158-x-(y-2.765)*.86,y,d+Math.sign(d)*v)
        art.quad(hood(-1.01,2.765),hood(1.01,2.765),hood(1.01,3.43),hood(-1.01,3.43),0x212125)
        for(let j=0;j<7;j++){
          const h=2.775+j*.096
          art.quad(hood(-.994,h,.013),hood(.993,h,.013),hood(.993,h+.032,.006),hood(-.994,h+.032,.006),0x454441,[.1,.19,1.41,1.22])
        }
        for(const v of [-1,-.38,.31,.96]){
          const rib=(u:number,h:number)=>hood(u,h,.032)
          art.quad(rib(v,2.765),rib(v+.038,2.765),rib(v+.038,3.43),rib(v,3.43),0x53514e)
        }
      }
      for(const dir of [-1,1]){
        const v=d+dir*.94
        art.quad(p(-.085,0,v-.062),p(-.085,0,v+.062),p(-.085,2.335,v+.062),p(-.085,2.335,v-.062),
          k>0?0x473b37:0xecaa23,[.47,.72,.95,.79])
      }
    }
    for(const [i,lane] of s.lanes.entries()){
      const d=(i-1)*s.laneWidth,go=lane===k
      const panel=(a:number,b:number,x:number,height:number,colour:number)=>
        art.quad(p(x,height,d+a),p(x,height,d+b),p(x,2.61,d+b),p(x,2.61,d+a),colour)
      for(const v of [-.211,.211])panel(v-.014,v+.014,-.36,2.96,ink)
      panel(-.269,.269,-.36,2.37,ink)
      panel(-.244,.244,-.363,2.392,0x3e403f)
      panel(-.235,.235,-.365,2.401,0x171b1e)
      if(go){
        const beacon=(u:number,v:number,y:number,z:number,c:number,x=-.375)=>
          art.quad(p(x,y,d+u),p(x,y,d+v),p(x,z,d+v),p(x,z,d+u),c)
        beacon(-.174,.174,2.619,2.826,0x02816d)
        beacon(-.015,.015,2.643,2.787,light,-.378)
        for(const dir of [-1,1])art.quad(p(-.379,2.798,d),p(-.379,2.728,d+dir*.079),
          p(-.379,2.704,d+dir*.061),p(-.379,2.77,d),light)
      }
      for(const v of [-.132,.132]){
        const ray=(j:number,t:number,r:number)=>p(-.36-t,2.49+Math.sin(j*Math.PI/6)*r,d+v+Math.cos(j*Math.PI/6)*r)
        for(let j=0;j<12;j++){
          art.quad(ray(j,.007,.085),ray(j+1,.007,.085),ray(j+1,.009,.041),ray(j,.009,.041),go?0x098575:0x8c3424)
          art.quad(ray(j,.009,.041),ray(j+1,.009,.041),ray(j,.009,0),ray(j,.009,0),go?0xb8ffee:0xffcbad,[2.8,2.8,2.8,2.8])
        }
      }
    }
  }
  const dispose=exits.finish(group)
  return ()=>{dispose();map?.dispose()}
}

const ink=0x202633,steel=0xa7acaa,glass=0x849b98,light=0xfffef5
const stairVoid=2.14
function gateFixtures(group:Group,art:Batch,gate:Passage,bins:Passage){
  const n=normal(gate.axis),y=gate.y
  const row=new Batch(([d,h,v])=>point(add(add(gate.start,gate.axis,d),n,v),y+h)),shade=contactShadows(p=>p)
  const readers=[.029,.34,.66,.971].map(w=>sample(gate,.28,w))
  for(const [x,z] of readers){
    const d=gate.len*.28,v=(x-gate.start[0])*n[0]+(z-gate.start[1])*n[1]
    validator(row,d,v,.013)
    shade.shadow(x,z,y+.016,.48)
    row.box(d-.25,.012,v,.26,.002,.274,0x267dba)
  }
  for(const d of [.10,2.25,4.47]){
    row.box(d,2.753,0,.24,.215,2*lobbyWidth,0xada99f)
    const w=lobbyWidth-.05
    row.quad([d-.04,2.748,-w],[d+.04,2.748,-w],[d+.04,2.748,w],[d-.04,2.748,w],light)
  }
  for(const v of [-bankHalf,bankHalf])row.box(3.30,.015,v,3.8,.002,.018,0xd1c99e)
  const atPost=bankPosts(art,sample(gate,1,.5),[-gate.axis[0],-gate.axis[1]],y)
  const recycling=stationBins(group,y,bins.poly[0],bins.poly[3],.285)
  const clean=[shade.finish(group),row.finish(group),recycling.dispose]
  const blocked=(p:Plan)=>readers.some(r=>dist(r,p)<.36)||atPost(p)||recycling.blocked(p)
  return {blocked,dispose(){for(const f of clean)f()}}
}

function maps(group:Group,art:Batch,floor:number,sections:Section[]){
  if(typeof document==='undefined')return ()=>{}
  const paper=batchArtwork(1536,512,c=>{
    c.fillStyle='#007aba'
    c.fillRect(0,0,1536,512)
    for(const [i,title] of ['Lähialue   Närområde','Metro','Ulos   Ut   Exit'].entries()){
      c.fillStyle='#f8fcff'
      c.font='bold 31px Arial'
      c.fillText(title,512*i+26,49)
      c.fillRect(512*i+12,68,488,431)
    }
    c.save()
    c.beginPath()
    c.rect(18,73,474,420)
    c.clip()
    c.translate(251,268)
    c.rotate(-.43)
    for(let j=-5;j<6;j++)for(let k=-5;k<6;k++){
      c.fillStyle=(j*3+k*7)%7?'#d7ded9':'#bbdfb7'
      c.fillRect(72*j,52*k,59,39)
    }
    c.fillStyle='#fffef9'
    c.fillRect(-308,-17,626,34)
    c.fillRect(-19,-326,32,326)
    c.fillStyle='#51686b'
    c.font='18px Arial'
    c.fillText('Hämeentie',40,8)
    c.rotate(-Math.PI/2)
    c.fillText('Helsinginkatu',34,3)
    c.restore()
    c.fillStyle='#da331b'
    c.fillRect(228,245,46,46)
    c.fillStyle='#fff'
    c.font='bold 36px Arial'
    c.fillText('M',236,281)
    c.fillStyle='#d83d21'
    c.fillRect(558,97,10,366)
    const stops=[['Rautatientori','Järnvägstorget'],['Helsingin yliopisto','Helsingfors universitet'],
      ['Hakaniemi','Hagnäs'],['Sörnäinen','Sörnäs'],['Kalasatama','Fiskehamnen'],['Kulosaari','Brändö']]
    const pair=(x:number,y:number,fi:string,sv:string,here=false)=>{
      c.fillStyle=here?'#d02d1e':'#143454'
      c.font='bold 27px Arial'
      c.fillText(fi,x,y)
      c.font='22px Arial'
      c.fillText(sv,x,y+23)
    }
    for(const [i,[fi,sv]] of stops.entries()){
      const y=111+i*68,here=fi==='Sörnäinen'
      c.strokeStyle='#c42821'
      c.lineWidth=5
      c.beginPath()
      c.arc(563,y+4,here?15:10,0,Math.PI*2)
      c.fillStyle=here?'#e24523':'#fff'
      c.fill()
      c.stroke()
      pair(593,y,fi,sv,here)
    }
    for(const [i,[id,[fi,sv]]] of Object.entries(kurviStreets).entries()){
      const y=121+i*82
      c.fillStyle='#0077bb'
      c.fillRect(1057,y-28,72,65)
      c.fillStyle='#fff'
      c.font='bold 36px Arial'
      c.fillText(id==='B'?'B ↕':id,1077,y+16,47)
      pair(1149,y,fi,sv)
    }
  })
  const displays=new Batch(p=>p,paper)
  for(const [a,b] of sections){
    const u=unit(a,b),n=normal(u),p=mix(a,b,.5)
    const at=(d:number,h:number,v:number)=>point(add(add(p,u,d),n,v),floor+h)
    art.quad(at(-1.79,.815,.027),at(1.79,.815,.027),at(1.79,2.074,.027),at(-1.79,2.074,.027),steel)
    displays.quad(at(-1.75,.86,.036),at(1.75,.86,.036),at(1.75,2.03,.036),at(-1.75,2.03,.036),0xffffff)
    for(const x of [-1.79,1.79])
      art.quad(at(x,.815,0),at(x,.815,.036),at(x,2.074,.036),at(x,2.074,0),ink)
  }
  const done=displays.finish(group)
  return ()=>{done();paper.dispose()}
}

function glazing(group:Group,art:Batch,shops:Passage[]){
  if(typeof document==='undefined')return ()=>{}
  const map=batchArtwork(768,512,c=>{
    const tint=c.createLinearGradient(0,60,348,475)
    tint.addColorStop(0,'#1c2b2e')
    tint.addColorStop(.24,'#526568')
    tint.addColorStop(.54,'#314441')
    tint.addColorStop(.82,'#1f333c')
    tint.addColorStop(1,'#577171')
    c.fillStyle=tint
    c.fillRect(0,0,768,512)
    for(let i=0;i<5;i++){
      const left=87+i*167
      c.fillStyle='#101e2699'
      c.fillRect(left,106,160,358)
      for(let j=0;j<4;j++){
        for(let k=0;k<8;k++){
          c.fillStyle=['#a38c6661','#a18e6960','#397081a3','#90593e61'][(k*j+i)%4]
          c.fillRect(left+7+k*18,134+63*j,14,39)
        }
        c.fillStyle='#86958a50'
        c.fillRect(left,175+j*63,160,6)
      }
    }
    c.fillStyle='#b8d5d449'
    for(let i=0;i<4;i++)c.fillRect(26+i*216,23+i*14,183,5)
    c.fillStyle='#bfdddd2e'
    c.fillRect(0,97,768,7)
    c.fillStyle='#a5b8aeeb'
    c.fillRect(0,302,768,210)
    c.fillStyle='#892f2c'
    c.fillRect(0,285,768,15)
    for(const x of [0,256,512]){
      c.fillStyle='#cbdcde25'
      c.fillRect(x+5,0,36,512)
      c.fillStyle='#101a1d'
      c.fillRect(x,0,5,512)
      c.fillStyle='#cbd7d3'
      c.fillRect(x+5,0,2,512)
    }
  })
  const windows=new Batch(p=>p,map)
  for(const s of shops){
    const a=s.poly[0],b=s.poly[3],u=unit(a,b),n=normal(u),p=(t:number,d:number,h:number)=>point(add(mix(a,b,t),n,-d),s.y+h)
    const count=Math.max(1,Math.round(dist(a,b)/4))
    windows.quad(p(1,.018,.14),p(0,.018,.14),p(0,.018,2.87),p(1,.018,2.87),0xe2e4de,[.64,.55,.95,1.08],count)
    for(let j=0;j<=count;j++){
      const t=j/count
      art.quad(p(t,.018,.14),p(t,.078,.14),p(t,.078,2.87),p(t,.018,2.87),steel)
    }
    const v=.027/dist(a,b)
    for(const t of [.5-v*3,.5+v*3]){
      art.quad(p(t,.063,.825),p(t+v,.063,.825),p(t+v,.063,1.58),p(t,.063,1.58),steel)
      for(const h of [.84,1.56])art.quad(p(t,.018,h),p(t+v,.018,h),p(t+v,.063,h),p(t,.063,h),ink)
    }
  }
  const done=windows.finish(group)
  return ()=>{done();map.dispose()}
}

function polishedRail(art:Batch,s:Passage,d:number,l:number,r:number){
  const strip=(u:number,v:number,h:number)=>point(add(add(s.start,s.axis,u),normal(s.axis),d+v),
    s.y+s.rise+escalatorHeight(s.len-u,s.len,-s.rise)+h)
  const count=Math.ceil(s.len/.32),bays=Math.round(s.len/2.82)
  const shine=(t:number)=>.37+1.12*Math.cos((t-.5)*Math.PI)**8+.23*Math.sin(3.2*t)
  for(let i=0;i<count;i++){
    const a=.219+i*(s.len-.438)/count,b=.219+(i+1)*(s.len-.438)/count
    const x=shine(i*bays/count),y=shine((i+1)*bays/count)
    art.quad(strip(a,l,.928),strip(a,r,.928),strip(b,r,.928),strip(b,l,.928),0xeae6dc,[x,.74*x,.74*y,y])
    if(s.lanes.length===2)
      art.quad(strip(a,r,.928),strip(b,r,.928),strip(b,r,.04),strip(a,r,.04),0xc3bfb9,[x,y,.18,.24])
  }
}

function stairSkirts(art:Batch,s:Passage){
  const n=s.lanes.length
  if(s.skirt==='metal'){
    if(n===2)polishedRail(art,s,0,-.12,.154)
    else for(const d of [-bankHalf,-bankHalf/3,bankHalf/3,bankHalf])
      polishedRail(art,s,d,d===-bankHalf?.012:-.12,d===bankHalf?-.012:.12)
  }
  for(let i=1;i<n;i++){
    if(s.lanes[i]&&s.lanes[i-1])continue
    const edge=(t:number,belt:boolean)=>{
      const h=belt?s.y+s.rise+escalatorHeight((1-t)*s.len,s.len,-s.rise)+.208:s.y+s.rise*t-.23
      return point(sample(s,t,i/n),h)
    }
    for(let j=0;j<s.n;j++){
      const a=j/s.n,b=(j+1)/s.n
      art.quad(edge(a,false),edge(a,true),edge(b,true),edge(b,false),0x6b706e,[.36,1.02,1.1,.42])
    }
  }
  const p=(t:number,v:number)=>point(sample(s,t,v),s.y+s.rise*t-.86)
  art.quad(p(0,0),p(0,1),p(1,1),p(1,0),0x373a3c)
  for(const t of [0,1]){
    const y=s.y+s.rise*t
    art.quad(p(t,0),p(t,1),point(sample(s,t,1),y),point(sample(s,t,0),y),0x535553)
  }
}

function hameentieStair(art:Batch,screens:Batch,lining:ReturnType<typeof hallPanels>,s:Passage,head:number){
  const [a,b]=hameentieWindow.edge,[sill,lintel]=hameentieWindow.cut.y
  const outer=(t:number,h:number,offset=0)=>point(add(mix(a,b,t),[0,1],offset),h)
  const fraction=(t:number)=>(mix(a,b,t)[0]-s.poly[1][0])/(s.poly[2][0]-s.poly[1][0])
  const floor=(t:number)=>s.y+s.rise*fraction(t)
  const inner=(t:number,h:number)=>point(sample(s,fraction(t),1),h)
  const top=(t:number)=>inner(t,floor(t)+head-.11)
  lining.stairWall(s,0,1,0)
  lining.stairWall(s,0,fraction(0),1)
  lining.stairWall(s,fraction(1),1,1)
  const rail=(t:number,v:number,h:number)=>point(sample(s,t,v),s.y+s.rise*t+h)
  for(let i=0;i<10;i++){
    const t=(i+.5)/10,u=.016/s.len
    art.quad(rail(t-u,0,.864),rail(t+u,0,.864),rail(t+u,.041,.938),rail(t-u,.041,.938),steel)
    art.quad(rail(t-u,0,.868),rail(t-u,.041,.938),rail(t-u,.041,.912),rail(t-u,0,.842),ink)
  }
  for(const t of [.09,.39,.69]){
    const [x,z]=sample(s,t,.5),h=s.y+s.rise*t+head
    art.box(x,h-.087,z,.145,.084,.144,steel)
    art.box(x,h-.103,z,.095,.016,.097,0x3e3332)
  }
  art.quad(inner(0,floor(0)-.28),inner(1,floor(1)-.28),inner(1,sill),inner(0,sill),0xbab5a9,[.29,.34,.79,.96])
  art.quad(top(0),top(1),inner(1,floor(1)+head),inner(0,floor(0)+head),ink)
  art.quad(inner(0,sill),inner(1,sill),outer(1,sill),outer(0,sill),steel)
  art.quad(top(0),top(1),outer(1,lintel),outer(0,lintel),0xbab8af,[.61,.62,1.14,1.09])
  for(const t of [0,1])art.quad(inner(t,sill),top(t),outer(t,lintel),outer(t,sill),steel)
  screens.quad(outer(0,sill),outer(1,sill),outer(1,lintel),outer(0,lintel),0xa3c7d7,[.52,.62,1.29,1.07])
  for(const t of [0,.5,1]){
    const p=(v:number,h:number)=>outer(t+v,h,.024)
    art.quad(outer(t-.013,sill,-.053),outer(t+.013,sill,-.053),outer(t+.013,lintel,-.053),outer(t-.013,lintel,-.053),steel)
    art.quad(p(-.015,sill),p(.015,sill),p(.015,lintel),p(-.015,lintel),ink)
    art.quad(p(-.013,sill),p(-.013,lintel),outer(t-.013,lintel,-.046),outer(t-.013,sill,-.046),steel)
  }
  for(const h of [sill,lintel-.072])
    art.quad(outer(0,h,.031),outer(1,h,.031),outer(1,h+.072,.031),outer(0,h+.072,.031),steel)
}

function stairWindow(art:Batch,screens:Batch,finish:ReturnType<typeof passageFinish>,stair:Passage,hall:Passage,head:number){
  const upper=sample(stair,wellLength/stair.len,1),y=hall.y
  const inward=normal(stair.axis)
  const glassEdge=add(hall.poly[2],inward,stairPartition)
  const top=(dist(stair.poly[2],glassEdge)/stair.len)*-stair.rise
  finish.wall(upper,glassEdge,stair.y+stair.rise*wellLength/stair.len,y+top,'light')
  const p=(u:number,d:number,h:number)=>point(add(mix(stair.poly[2],glassEdge,u),inward,-d),y+h)
  const end=(head-.11-1.07)/top
  for(const d of [0,stairPartition]){
    art.quad(p(0,d,-.22),p(end,d,-.22),p(end,d,head-.11),p(0,d,1.07),0xaba99f,[.47,.58,1.07,.83])
    art.quad(p(end,d,-.22),p(1,d,-.22),p(1,d,head-.11),p(end,d,head-.11),0xaba99f,[.58,.53,.9,1.07])
  }
  const pane=(u:number,v:number,d:number,batch:Batch,c:number)=>
    batch.quad(p(u,d,1.07+top*u),p(v,d,1.07+top*v),p(v,d,head-.11),p(u,d,head-.11),c,[.84,1.26,1.15,.88])
  art.quad(p(0,stairPartition,head-.11),p(1,stairPartition,head-.11),p(1,stairPartition,head),p(0,stairPartition,head),ink)
  pane(0,end,.12,screens,0x81bec2)
  for(const u of [0,end/2,end-.011])pane(u,u+.011,.115,art,steel)
  art.quad(p(0,0,1.07),p(end,0,head-.11),p(end,stairPartition,head-.11),p(0,stairPartition,1.07),steel)
  art.quad(p(0,0,head-.11),p(1,0,head-.11),p(1,stairPartition,head-.11),p(0,stairPartition,head-.11),ink)
  art.quad(p(0,0,head-.11),p(1,0,head-.11),p(1,0,top+head),p(0,0,head),0xb6b8af)
}

function lighting(group:Group,main:Passage[],east:Passage[],head:number){
  if(typeof document==='undefined')return ()=>{}
  const bloom=batchArtwork(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'#fff')
    radial.addColorStop(.24,'#ffffff8e')
    radial.addColorStop(.65,'#ffffff28')
    radial.addColorStop(1,'#ffffff00')
    c.fillStyle=radial
    c.fillRect(0,0,128,128)
  })
  const pools=new Batch(p=>p,bloom)
  for(const s of [...main,...east]){
    if(s.kind==='street'||s.kind==='landing')continue
    const t=s===main[1]?1:Math.max(s.open??0,s===main[2]?wellLength:0)/s.len
    if(t>=1)continue
    const count=Math.max(1,Math.round((1-t)*s.len/2.82))
    const p=(u:number,v:number,h:number)=>point(sample(s,u,v),s.y+s.rise*u+h)
    // The ceiling climbs over the stair and stays high over the rooms above it.
    const raised=(u:number)=>s===main[2]?stairVoid*(u-t)/(1-t):s===main[3]||s===main[4]||s===main[5]?stairVoid:0
    for(let i=0;i<count;i++){
      const m=t+(1-t)*(i+.5)/count,bay=(1-t)/count/2
      const pool=(a:number,b:number,l:number,r:number,h:number,c:number)=>
        pools.quad(p(a,l,h),p(a,r,h),p(b,r,h),p(b,l,h),c)
      const shaft=s.skirt==='metal'&&s.lanes.length===3
      const reach=Math.min(.74/s.len,bay)
      const a=m-reach,b=m+reach,under=head-(shaft?.218:.036),y=under+raised(a),z=under+raised(b)
      pools.quad(p(a,.01,y),p(a,.99,y),p(b,.99,z),p(b,.01,z),0xfff9df)
      if(!s.step){
        const floor=s===main[11]?.015:.008
        pool(m-bay,m+bay,.016,.984,floor,0xfffcf4)
        for(const v of [.15,.78])pool(m-bay,m+bay,v-.075,v+.075,floor,0xfffcf4)
      }
      for(const v of [0,1] as const)if(s.walls[v]){
        const d=v===0?.008:.992
        pools.quad(p(m-reach,d,head-1.42),p(m+reach,d,head-1.42),p(m+reach,d,head+.97),p(m-reach,d,head+.97),0xf5ebca)
      }
      if(shaft){
        for(const v of [.003,.997]){
          pools.quad(p(m-reach,v,1.67),p(m+reach,v,1.67),p(m+reach,v,2.4),p(m-reach,v,2.4),0xffeed9,[2,2,2,2])
          pools.quad(p(m-reach,v,.32),p(m-.34*reach,v,.32),p(m+reach,v,2.61),p(m+.34*reach,v,2.61),0xc7e4f2,[.58,.72,1.52,1.38])
        }
      }
    }
  }
  for(const [part,t,tint] of [[main[9],.8,0xaccdff],[main[10],.72,0x397dff],[main[10],.935,0xe6a28e]] as const){
    const a=sample(part,t,0),b=sample(part,1,0),axis=unit(a,b)
    const p=(u:number,v:number,y:number)=>point(add(add(a,axis,u),normal(axis),-v),part.y+y)
    pools.quad(p(-1.6,.02,.014),p(1.6,.02,.014),p(1.6,3,.014),p(-1.6,3,.014),tint)
    pools.quad(p(-1.85,.012,1),p(1.85,.012,1),p(1.85,.012,2.91),p(-1.85,.012,2.91),tint)
  }
  const bank=main[12],n=normal(bank.axis)
  const glow=(x:number,y:number,d:number)=>point(add(add(bank.start,bank.axis,x),n,d),bank.y+y)
  for(const [i,lane] of bank.lanes.entries()){
    const tint=lane===1?0x4dffcf:0xff483a,d=(i-1)*bank.laneWidth
    const light=(v:number,h:number)=>glow(-.393,h,d+v)
    pools.quad(light(-.53,1.97),light(.53,1.97),light(.53,3.01),light(-.53,3.01),tint)
    for(const x of [-.132,.132])
      pools.quad(light(x-.23,2.26),light(x+.23,2.26),light(x+.23,2.72),light(x-.23,2.72),tint,[3,3,3,3])
    const floor=(x:number,v:number)=>glow(x,.017,d+v)
    pools.quad(floor(-.1,-.38),floor(-.1,.38),floor(-3.48,.38),floor(-3.48,-.38),tint)
  }
  const done=pools.finish(group,.175)
  return ()=>{done();bloom.dispose()}
}

function ticketHall(group:Group,art:Batch,main:Passage[]){
  const floor=main[8].y
  const centre=sample(main[7],.78,.759)
  const rose=(i:number,r:number)=>point(add(centre,[Math.sin(i*Math.PI/8),-Math.cos(i*Math.PI/8)],r),floor+.005)
  for(let i=0;i<16;i+=2){
    const base=rose(i,0),tip=rose(i,i%4?.56:1.04)
    art.quad(base,rose(i-1,.24),tip,rose(i+1,.24),0x433f43,[.88,.75,1,.96])
  }
  const brushed=typeof document==='undefined'?undefined:batchArtwork(256,512,c=>{
    const sheen=c.createLinearGradient(0,0,17,512)
    for(const [i,tint] of ['#333431','#514a46','#897677','#463e3d','#2d2726','#554f49','#a09b91','#89847f','#716a62'].entries())
      sheen.addColorStop(i/8,tint)
    c.fillStyle=sheen
    c.fillRect(0,0,256,512)
    for(let j=0;j<512;j++){
      c.fillStyle=j%3?'#1e1e230a':'#ffffff09'
      c.fillRect((j*373)%72,j,235,1)
    }
    c.fillStyle='#fffbdf91'
    c.fillRect(0,228,256,3)
    c.fillStyle='#ec42243d'
    c.fillRect(0,77,256,13)
  })
  const doors=new Batch(p=>p,brushed)
  const edge=(s:Passage,t:number,v:0|1)=>{
    const a=sample(s,v,v),b=sample(s,1-v,v),axis=unit(a,b)
    const q=sample(s,t,v),outward=normal(axis)
    return (u:number,h:number,d:number)=>point(add(add(q,axis,u),outward,-d),floor+h)
  }
  const symbols=typeof document==='undefined'?undefined:batchArtwork(256,128,c=>{
    signSymbol(c,'access',0,0,128)
    c.fillStyle=signBlue
    c.fillRect(128,0,128,128)
    c.fillStyle='#fff'
    c.font='bold 77px Arial'
    c.textAlign='center'
    c.fillText('WC',192,94,115)
  })
  const badges=new Batch(p=>p,symbols)
  for(const [part,t,v,w,sign] of [
    [main[9],.48,1,.98],[main[8],.63,0,1.05],[main[9],.23,0,1.02],
    [main[8],.112,0,1.12,'access'],[main[7],.953,0,.96,'wc'],[main[7],.77,0,.96,'wc'],
  ] as const){
    const p=edge(part,t,v),half=w/2
    const panel=(l:number,r:number,a:number,b:number,d:number,c:number)=>
      art.quad(p(l,a,d),p(r,a,d),p(r,b,d),p(l,b,d),c)
    panel(-half-.023,half+.023,.005,2.20,.014,ink)
    doors.quad(p(-half,.026,.022),p(half,.026,.022),p(half,2.17,.022),p(-half,2.17,.022),0xffffff)
    for(const x of [-half,half])panel(x-.011,x+.011,.024,2.195,.03,steel)
    if(sign){
      badges.quad(p(.119,1.565,.026),p(-.119,1.565,.026),p(-.119,1.803,.026),p(.119,1.803,.026),
        0xffffff,undefined,sign==='access'?.5:1,1,0,sign==='access'?0:.5)
      panel(.09,.26,.88,1.24,.037,ink)
      for(const x of [.114,.232])panel(x,x+.016,.914,1.20,.082,steel)
      for(const h of [.914,1.188])panel(.112,.25,h,h+.016,.083,light)
      for(const h of [.18,1.22,1.91])panel(-half,-half+.034,h,h+.09,.035,steel)
      if(sign==='access'){
        panel(half+.037,half+.247,.025,2.18,.029,steel)
        panel(half+.071,half+.213,1.59,1.912,.035,ink)
        panel(half+.102,half+.182,1.643,1.718,.042,0x8df5ac)
      }
    }else{
      panel(half-.16,half-.088,.832,1.12,.037,ink)
      panel(half-.14,half-.109,.952,1.08,.04,steel)
      panel(half-.24,half-.108,.967,.997,.067,0xdedbcf)
    }
    panel(-half,half,.013,.028,.027,steel)
  }
  const trim=doors.finish(group),plates=badges.finish(group)
  return ()=>{trim();plates();symbols?.dispose();brushed?.dispose()}
}

function stationClock(group:Group,art:Batch,gate:Passage){
  const base=sample(gate,.15,.514),axis=gate.axis,n=normal(axis),h=gate.y
  const p=(a:number,size:number,m:number)=>point(add(add(base,n,Math.sin(a)*size),axis,m),h+2.552+Math.cos(a)*size)
  const clocks=[-1,1].map(k=>{
    const [x,z]=add(base,axis,.088*k)
    const clock=clockHands({x,y:h-.328,z,bearing:Math.atan2(-k*axis[0],k*axis[1])})
    group.add(clock.hands)
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30,b=a+Math.PI/30
      art.quad(p(a,.333,0),p(b,.333,0),p(b,.333,.067*k),p(a,.333,.067*k),steel,[.41,.84,.91,.66])
      art.quad(p(a,.333,.067*k),p(b,.333,.067*k),p(b,.309,.074*k),p(a,.309,.074*k),ink)
      art.quad(p(a,0,.074*k),p(a,.309,.074*k),p(b,.309,.074*k),p(a,0,.074*k),light)
      const w=i%5?.016:.068,r=i%5?.268:.215
      art.quad(p(a,.292,.077*k),p(a+w,.292,.077*k),p(a+w,r,.077*k),p(a,r,.077*k),ink)
    }
    return clock
  })
  art.box(base[0],h+2.87,base[1],.037,.14,.037,steel)
  return {update(time:number){for(const c of clocks)c.update(time)},dispose(){for(const c of clocks)c.dispose()}}
}

function hallPanels(group:Group,art:Batch,head:number,tileAxis:Plan){
  const panel=typeof document==='undefined'?undefined:batchArtwork(256,512,c=>{
    const wash=c.createLinearGradient(0,0,0,512)
    for(const [stop,colour] of [[0,'#86827f'],[.11,'#e1e0df'],[.46,'#fffdfa'],[.89,'#dfdedf'],[1,'#73706d']] as const)
      wash.addColorStop(stop,colour)
    c.fillStyle=wash
    c.fillRect(0,0,256,512)
    for(let i=0;i<3200;i++){
      c.fillStyle=i%2?'#ffffff05':'#392f3005'
      c.fillRect(i*131%256,(i*i*73+Math.floor(i/17)*83)%512,3,7)
    }
    c.fillStyle='#2421239e'
    c.fillRect(0,0,2,512)
    c.fillRect(0,126,256,2)
    c.fillStyle='#faf9e527'
    c.fillRect(2,0,1,512)
    c.fillRect(0,128,256,1)
  })
  const fins=typeof document==='undefined'?undefined:batchArtwork(256,512,c=>{
    const tint=c.createLinearGradient(0,0,0,512)
    for(const [stop,colour] of [[0,'#615e5d'],[.47,'#898783'],[.5,'#fffdef'],[.53,'#898783'],[1,'#615e5d']] as const)
      tint.addColorStop(stop,colour)
    c.fillStyle=tint
    c.fillRect(0,0,256,512)
    c.fillStyle='#25272a68'
    for(let i=0;i<512;i+=16)c.fillRect(0,i,256,5)
    c.fillRect(0,0,1,512)
    c.fillStyle='#424144'
    c.fillRect(0,248,256,16)
    c.fillStyle='#fffefc'
    c.fillRect(0,250,256,12)
  })
  const walls=new Batch(p=>p,panel)
  const tile=typeof document==='undefined'?undefined:finishes(),cross=normal(tileAxis)
  const ceilings=new Map<Plan,Batch>()
  const floor=new Batch(p=>p,tile?.floor,undefined,([x,,z])=>[dot(tileAxis,[x,z])/4.8,dot(cross,[x,z])/4.8])
  function surfaces(s:Passage,axis:Plan,start=0,extra=0){
    const from=start/s.len,across=normal(axis)
    const roof=ceilings.get(axis)??new Batch(p=>p,fins,undefined,([x,,z])=>[dot(across,[x,z])/1.34,dot(axis,[x,z])/2.56])
    ceilings.set(axis,roof)
    const [a,b,c,d]=[sample(s,from,0),sample(s,from,1),s.poly[2],s.poly[3]]
    const quad=(u:number,v:number,t:number,w:number)=>{
      const x=mix(a,b,t),y=mix(a,b,w),z=mix(d,c,w),r=mix(d,c,t)
      roof.quad(point(x,u),point(y,u),point(z,v),point(r,v),0xffffff,[t===0?.73:1,w===1?.73:1,w===1?.73:1,t===0?.73:1])
    }
    if(!s.step){
      const foot=(t:number,v:number)=>point(sample(s,t,v),s.y)
      for(const [l,r,g,k] of [[0,.16,.47,.89],[.16,.84,.89,.92],[.84,1,.92,.46]]){
        floor.quad(foot(0,l),foot(0,r),foot(1,r),foot(1,l),0xd6cfc2,[g,k,k,g])
      }
    }
    const low=s.y+head+s.rise*from,high=s.y+head+s.rise
    const u=low+(s.step?0:extra),v=high+extra
    for(const [t,w] of [[0,.09],[.09,.91],[.91,1]])quad(u,v,t,w)
    if(extra){
      for(const side of [0,1] as const)if(s.step||s.walls[side]){
        const x=sample(s,from,side),z=sample(s,1,side)
        art.quad(point(x,low),point(z,high),point(z,v),point(x,u),0xc7c3b9,[.84,.85,.58,.63])
      }
    }
  }
  function stairWall(s:Passage,start:number,end:number,side:0|1){
    const panels=Math.max(1,Math.round((end-start)*s.len/1.03))
    const p=(t:number,h:number)=>point(sample(s,t,side),s.y+t*s.rise+h)
    const light=(t:number)=>{
      const x=t*s.len,sideLight=Math.max(0,1-Math.abs(x-3.1)/3.45)
      return .31+.36*Math.cos((dot(tileAxis,sample(s,t,side))-1.28)*Math.PI/2.56)**4+1.01*sideLight
    }
    for(let i=0;i<panels;i++){
      const a=start+(end-start)*i/panels,b=start+(end-start)*(i+1)/panels,l=light(a),r=light(b)
      walls.quad(p(a,-.28),p(b,-.28),p(b,head),p(a,head),0xaaa79d,[.44*l,.44*r,1.44*r,1.44*l])
    }
  }
  function draw(s:Passage,pale:boolean,paid:boolean){
    for(const side of [0,1] as const){
      if(!s.walls[side])continue
      const a=sample(s,0,side),b=sample(s,1,side),length=dist(a,b)
      const n=normal(unit(a,b)),sign=side?1:-1
      const pt=(t:number,h:number,d=0)=>point(add(mix(a,b,t),n,d*sign),s.y+h)
      const colour=pale?0xbab5a8:paid?0x372d2b:0x423838
      const bays=Math.max(1,Math.round(length/1.16))
      for(let j=0;j<bays;j++){
        const u=j/bays,v=(j+1)/bays
        const l=(t:number)=>.76+.18*Math.cos(length*t*2.35)+.035*Math.sin(j*4.2)
        walls.quad(pt(u,.064),pt(v,.064),pt(v,head),pt(u,head),colour,[l(u)*.75,l(v)*.75,l(v)*1.3,l(u)*1.3])
      }
      art.quad(pt(0,-.045),pt(1,-.045),pt(1,.064),pt(0,.064),0x726f69)
      art.quad(pt(0,.003),pt(1,.003),pt(1,.003,.048),pt(0,.003,.048),0x201c1c,[.56,.54,.79,.78])
    }
  }
  return {draw,surfaces,stairWall,finish(){
    const release=[walls.finish(group),...[...ceilings.values()].map(roof=>roof.finish(group))]
    release.push(polished(floor,group,[...tileAxis],`
      vec2 p = vMapUv*4.8;
      float grain = texture2D(map,vMapUv).g;
      vec2 ray = eyeRay.xz/max(-eyeRay.y,.14);
      float lamp = p.x+ray.x*(2.97+.54*(grain-.85));
      float dist = abs(mod(lamp,2.56)-1.28);
      float grazing = 1.-abs(normalize(eyeRay).y);
      float strip = 1.-smoothstep(.0,.44+.1*abs(ray.x),dist);
      outgoingLight *= .885+.035*cos((p.x-1.28)*2.454);
      outgoingLight += vec3(.089,.094,.092)*grain*strip*(.17+.83*grazing*grazing);
    `))
    return ()=>{
      for(const drop of release)drop()
      panel?.dispose();fins?.dispose()
      if(tile)for(const map of [tile.floor,tile.stone,tile.tactile])map.dispose()
    }
  }}
}

function floorGuides(group:Group,art:Batch,main:Passage[],s:Passage[]){
  const gate=main[11],h=gate.y
  function strip(a:Plan,b:Plan,l:number,r:number,y:number,tint:number){
    const n=normal(unit(a,b)),p=(u:Plan,t:number)=>point(add(u,n,t),h+y)
    art.quad(p(a,l),p(a,r),p(b,r),p(b,l),tint)
  }
  function guide(...path:Plan[]){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],u=unit(a,b)
      strip(add(a,u,-.042),add(b,u,.042),-.107,.107,.005,0xb7b6ac)
      strip(add(a,u,-.048),add(b,u,.048),-.095,.095,.006,0x444145)
    }
  }
  const [a,b]=gate.poly
  const tactile=warningStuds(group,h+.013)
  tactile.lay(a,b,.09,3)
  for(const [start,end,c] of [[0,.264,0x46454a],[.264,.278,0xe3b83c],[.278,1,0x625e60]]){
    const p=(u:number,v:number)=>point(sample(gate,u,v),h+.011)
    art.quad(p(start,0),p(start,1),p(end,1),p(end,0),c,[.57,.82,1,.87])
  }
  const atA:Plan=[835.76,-1997.54],turn:Plan=[835.18,-2004.78],cross:Plan=[851.69,-2000.37],south:Plan=[870.15,-1973.28]
  guide(mix(a,b,.5),[810.83,-2002.54],turn,[846.66,-2005.07],cross,south,[884.5,-1971],[889.83,-1965.12],[891.18,-1964.11],sample(s[18],1,.5))
  guide(main[3].start,atA,add(sample(s[4],0,.63),normal(unit(s[4].poly[0],s[4].poly[1])),.86))
  guide(atA,turn)
  guide(cross,sample(s[6],1,.5))
  guide(south,[868.6,-1970.49],sample(s[12],1,.5))
  strip(s[4].poly[0],s[4].poly[1],0,.86,.009,0x535052)
  for(const part of [main[2],s[6],s[12],s[18]]){
    const [a,b]=[part.poly[3],part.poly[2]]
    strip(a,b,0,.51,.009,0x535052)
    strip(a,b,.51,.52,.01,0xbeb9ac)
    tactile.lay(a,b,.28,3)
  }
  return tactile.finish()
}

export function kurviHall(group:Group,main:Passage[],east:ReturnType<typeof kurviPassages>,head:number,threshold:StreetThreshold,tile:Tile){
  const art=new Batch(p=>p),screens=new Batch(p=>p),signs=concourseSigns(art,'Sörnäinen','Sörnäs')
  const s=east.sections
  const facade=passageFinish(art,{stone:0xd3cfc1,way:0x413f41,walls:0x50443e,ceiling:0x9c988e},head)
  const vault=passageFinish(art,{stone:0x67615a,way:0x424248,walls:0x302938,ceiling:0x342f30},head)
  const shops=[main[6],s[22]]
  const lining=hallPanels(group,art,head,main[2].axis)
  stairWindow(art,screens,facade,main[2],main[6],head)
  const street=streetSigns(group,art,signs,tile),frames=[street.entrance(threshold,'A',main[0])]
  for(const part of [...main,...s]){
    if(part.kind==='landing'){
      facade.finish({...part,walls:[false,false]})
      for(const v of [0,1]){
        if(!part.open)facade.wall(sample(part,0,v),sample(part,1,v),part.y,part.y,'bank')
        const rail=(t:number,h:number,d=0)=>point(sample(part,t,v===0?.043+d:.957-d),part.y+h)
        art.quad(rail(0,.91),rail(1,.91),rail(1,.957),rail(0,.957),steel)
        art.quad(rail(0,.957,-.011),rail(1,.957,-.011),rail(1,.957,.011),rail(0,.957,.011),light)
      }
      continue
    }
    if(part.lanes.length>1)stairSkirts(art,part)
    if(part===main[12]){vault.finish(part);continue}
    if(part.kind==='hall'){
      const lobby=part===main[1],gate=part===main[11]
      if(lobby){
        facade.finish({...part,kind:'landing',walls:[false,false]},undefined,part.len)
        continue
      }
      const axis=gate||part===main[10]?main[12].axis:s.indexOf(part)>=22?s[22].axis:main[2].axis
      const high=part===main[3]||part===main[4]||part===main[5]
      lining.surfaces(part,axis,0,high?stairVoid:0)
      if(part===main[5]){
        const [a,,,b]=part.poly,y=part.y+head
        art.quad(point(a,y),point(b,y),point(b,y+stairVoid),point(a,y+stairVoid),0xc7c3b9)
        const c=part.poly[2]
        art.quad(point(b,y),point(c,y),point(c,y+stairVoid),point(b,y+stairVoid),0xbab9b2)
      }
      lining.draw(part,high||part===s[4]||part===s[5],gate)
      continue
    }
    if(part===main[2]||part===s[6]){
      const start=part===main[2]?wellLength:0
      facade.finish(part,undefined,part.len)
      lining.surfaces(part,main[2].axis,start,part===main[2]?stairVoid:0)
      if(part===s[6])hameentieStair(art,screens,lining,part,head)
      else facade.wall(sample(part,start/part.len,0),part.poly[3],part.y+part.rise*start/part.len,part.y+part.rise,'light')
      continue
    }
    facade.finish(part)
  }
  for(const {a,b,y} of east.caps)facade.wall(a,b,y,y,'light')
  for(const {door,at,rim,y,axis,street:approach} of east.entrances){
    const open=door.label==='D'||door.label==='E'
    frames.push(street.entrance(door.threshold,door.label,approach))
    if(door.label==='C'){
      const p=(v:number,h:number,d:number)=>point(add(at(3.80-d),normal(axis),v),y+h)
      art.quad(p(-.68,1.31,.04),p(.68,1.31,.04),p(.68,1.97,.04),p(-.68,1.97,.04),ink)
      art.quad(p(-.64,1.35,.043),p(-.05,1.35,.043),p(-.05,1.93,.043),p(-.64,1.93,.043),0x007ac9)
      art.quad(p(-.52,1.61,.045),p(-.14,1.61,.045),p(-.14,1.67,.045),p(-.52,1.67,.045),light)
      for(const k of [-1,1])art.quad(p(-.577,1.64,.046),p(-.39,1.64+k*.19,.046),
        p(-.342,1.64+k*.146,.046),p(-.481,1.64,.046),light)
      signs.face(add(at(3.75),normal(axis),.309),axis,y+1.35,.59,.58,'metro')
    }
    if(!open)continue
    for(const i of [0,1] as const){
      const a=rim(0)[i],b=rim(8.05)[i],n=normal(axis),dir=i===0?1:-1
      const outer=add(a,n,dir*.137),end=add(b,n,dir*.137)
      const band=(l:Plan,r:Plan,lo:number,hi:number,c:number)=>
        art.quad(point(l,y+lo),point(r,y+lo),point(r,y+hi),point(l,y+hi),c,[.58,.65,.99,.96])
      band(a,b,-4.32,.37,0x93918e)
      band(outer,end,-.29,.37,0x696963)
      band(a,outer,-.085,.37,steel)
      art.quad(point(a,y+.37),point(b,y+.37),point(end,y+.37),point(outer,y+.37),0xb7b4ab)
      band(a,b,.37,.45,steel)
      band(a,b,1.04,1.105,steel)
      band(outer,end,1.04,1.105,steel)
      art.quad(point(a,y+1.105),point(b,y+1.105),point(end,y+1.105),point(outer,y+1.105),0xc7c8bf)
      const [x,z]=mix(a,outer,.5)
      art.box(x,y-.23,z,.212,.779,.212,0x44484a)
      art.box(x,y+.549,z,.221,.038,.221,steel)
      art.box(x,y+.587,z,.168,.52,.168,0x7f8583)
      art.box(x,y+1.107,z,.183,.034,.183,light)
      band(add(a,n,-.009*dir),add(b,n,-.009*dir),.075,.288,ink)
      band(add(a,n,-.012*dir),add(b,n,-.012*dir),.106,.266,light)
      for(let j=0;j<=7;j++){
        const v=mix(a,b,j/7),[x,z]=v
        art.box(x,y+.34,z,.052,.77,.052,steel)
        if(j===7)break
        const u=mix(a,b,(j+1)/7),l=add(v,n,-dir*.016)
        if(door.label==='D'){
          screens.quad(point(v,y+.45),point(u,y+.45),point(u,y+1.04),point(v,y+1.04),
            glass,[.65,.88,1.67,1.5])
        }else{
          band(v,u,.45,1.04,0xc0c0b9)
          const front=mix(outer,end,j/7),back=mix(outer,end,(j+1)/7)
          band(front,back,.37,1.04,0xb5b7b2)
          band(add(front,n,dir*.007),add(add(front,n,dir*.007),axis,.026),.37,1.04,0x536163)
        }
        band(l,add(l,axis,.016),-3.98,.075,0x535553)
        band(add(l,axis,.02),add(l,axis,.035),-3.98,.075,0xdbd6ca)
      }
    }
    const [a,b]=rim(8.05)
    const end=(l:number,r:number,d:number,c:number)=>{
      const u=add(a,axis,d),v=add(b,axis,d)
      art.quad(point(u,y+l),point(v,y+l),point(v,y+r),point(u,y+r),c,[.66,.73,.96,.93])
    }
    end(-.978,1.105,0,0x7d807e)
    end(-.88,-.43,-.028,ink)
    end(-.806,-.47,-.039,light)
    end(1.026,1.11,-.013,steel)
    end(-.18,1.071,.144,0xa9a8a2)
    end(1.035,1.118,.149,steel)
    end(.397,.436,.148,0x6a6d6c)
    for(const t of [0,1/3,2/3,1]){
      const [x,z]=add(mix(a,b,t),axis,.144)
      art.box(x,y-.22,z,.047,1.339,.047,0x686f72)
    }
    const l=add(a,axis,.158),r=add(b,axis,.158)
    art.quad(point(a,y+1.116),point(b,y+1.116),point(r,y+1.116),point(l,y+1.116),steel)
    for(const [u,v] of [[a,l],[b,r]])art.quad(point(u,y-.27),point(v,y-.27),point(v,y+1.116),point(u,y+1.116),0x6c7070)
    for(const i of [0,1] as const){
      const p=rim(.241)[i],q=rim(7.955)[i]
      const n=normal(axis),d=i===0?-.074:.074
      art.quad(point(p,y+1.104),point(q,y+1.104),point(add(q,n,d),y+1.104),point(add(p,n,d),y+1.104),steel)
    }
  }
  const signals=bankSignals(group,art,signs,main[12])
  const gate=main[11],h=gate.y
  const fixtures=gateFixtures(group,art,gate,main[10])
  const guides=floorGuides(group,art,main,s)
  const board=(part:Passage,t:number,exit:Parameters<typeof signs.hanging>[5],width=2.76,reverse=false)=>{
    const [x,z]=part.axis
    signs.hanging(sample(part,t,.5),reverse?[-x,-z]:part.axis,part.y,width,'platform',exit,head)
  }
  const [fi,sv]=kurviStreets.A
  const streets=kurviStreets.C.map((name,i)=>name+' · '+kurviStreets.D[i])
  board(main[8],.68,['A–E',fi+' · '+streets[0],sv+' · '+streets[1],'↑'],5.31)
  signs.hanging(sample(s[5],.38,.5),s[5].axis,s[5].y,2.18,'name',['C',...kurviStreets.C,'↑'])
  const b=east.entrances[0]
  const wall=unit(main[3].poly[0],main[4].poly[3]),p=mix(main[3].poly[0],main[4].poly[3],.5)
  const face=normal(wall),at=(x:number,y:number)=>point(add(add(p,wall,x),face,-.03),h+y)
  art.quad(at(-1.51,2.31),at(1.51,2.31),at(1.51,2.73),at(-1.51,2.73),ink)
  signs.face(add(p,face,-.041),face,h+2.34,2.96,.36,['A',...kurviStreets.A,'→'])
  const [x,z]=s[4].poly[3]
  art.box(x,h,z,.129,head,.129,steel)
  signs.hanging(b.at(2.31),b.axis,h,3.72,'platform',['B',...kurviStreets.B,'↑'],head)
  board(s[19],.54,['C–E',streets[0],streets[1],'↑'],3.42,true)
  board(s[21],.48,['C',...kurviStreets.C,'↑'],2.8,true)
  board(s[22],.64,['D E',streets[0],streets[1],'↑'],3.42,true)
  board(s[25],.57,['E',...kurviStreets.E,'↑'],2.92,true)
  board(s[27],.36,['E',...kurviStreets.E,'↑'],2.68,true)
  signs.hanging([836.64,-2001.4],[0,1],h,3.54,['A B',fi,sv,'↑'],'platform',head+stairVoid)
  signs.hanging([867.46,-1970.35],[-1,0],h,2.18,['D',...kurviStreets.D,'↑'],'platform')
  const clock=stationClock(group,art,gate)
  const directory=[main[7],s[22],s[19],s[25]].map<Section>(p=>[p.poly[1],p.poly[2]])
  directory.push([main[4].poly[3],main[3].poly[0]],[main[9].poly[3],sample(main[9],.566,0)])
  const release=[signals,guides,lining.finish(),ticketHall(group,art,main),lighting(group,main,s,head),...frames,street.finish(),
    fixtures.dispose,screens.finish(group,.45),pavilion(group,art,main[1],main[2]),
    maps(group,art,h,directory),glazing(group,art,shops),art.finish(group),facade.disposeWith(group),
    vault.disposeWith(group),signs.finish(group),clock.dispose]
  const display=(a:Plan,b:Plan,t:number,width:number,height:number):DepartureScreen=>{
    const [dx,dz]=unit(a,b)
    return {wall:true,at:point(mix(a,b,t),h+height),width,bearing:Math.atan2(dz,dx)}
  }
  const departureScreens=[display(main[10].poly[3],main[10].poly[0],.28,1.26,2.14),
    display(s[4].poly[0],east.doorB[0],.5,1.05,1.53)]
  return {blocked:fixtures.blocked,departureScreens,update:clock.update,dispose(){for(const f of release)f()}}
}
