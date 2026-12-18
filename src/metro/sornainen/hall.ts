import {pavilion,wellLength} from './pavilion.js'
import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {passageFinish} from '../access/passage-finish.js'
import type {StreetThreshold} from '../access/street-portal.js'
import {add,dist,mix,normal,point,sample,unit,type Plan,type Passage} from '../access/passage.js'
import {clockHands} from '../east/kurvi-bank.js'
import {Batch} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {bankHalf,lobbyWidth} from './north-apron.js'
import {kurviStreets,type kurviPassages} from './kurvi.js'

function bankSignals(art:Batch,signs:ReturnType<typeof concourseSigns>,s:Passage){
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
      signs.face(q,axis,h+2.337,2.02,.22,'lift')
      if(k<0)signs.face(add(q,axis,-.004),axis,h+2.553,2.02,.181,'name')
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
          art.quad(ray(j,.009,.041),ray(j+1,.009,.041),ray(j,.009,0),ray(j,.009,0),go?0x7affdd:0xff7c61)
        }
      }
    }
  }
}

const ink=0x202633,steel=0xa7acaa,glass=0x849b98,light=0xfffef5
function gateFixtures(group:Group,gate:Passage,bins:Passage){
  const n=normal(gate.axis),y=gate.y
  const orient=(p:Plan,axis:Plan)=>new Batch(([d,h,v])=>point(add(add(p,axis,d),normal(axis),v),y+h))
  const row=orient(gate.start,gate.axis)
  const readers=[.029,.227,.410,.590,.773,.971].map(w=>sample(gate,.28,w))
  for(const [x,z] of readers){
    const d=gate.len*.28,v=(x-gate.start[0])*n[0]+(z-gate.start[1])*n[1]
    row.box(d,.002,v,.198,.064,.198,steel)
    row.box(d,.066,v,.078,.933,.078,steel)
    row.box(d,.96,v,.149,.27,.198,ink)
    row.box(d,1.204,v,.165,.053,.204,0x039ac8)
    row.box(d-.077,.976,v,.028,.21,.182,0x185c92)
    row.box(d-.097,1.105,v,.017,.068,.126,0x3da9d8)
    row.box(d-.1,1.017,v,.01,.054,.072,0xe5f2ea)
    row.box(d-.108,1.032,v,.008,.021,.063,0x2a5a8b)
    row.box(d+.08,1.055,v,.015,.083,.15,0x266794)
    row.box(d-.216,.015,v,.199,.002,.21,0x417cb0)
  }
  row.box(.105,2.88,0,.235,.085,2*lobbyWidth,0xa69e90)
  row.box(.105,2.866,0,.043,.012,2*lobbyWidth-.17,light)
  row.box(gate.len-.225,2.853,0,.243,.11,2*lobbyWidth,0x88857e)
  row.box(gate.len-.225,2.84,0,.069,.011,2*lobbyWidth-.32,light)
  const edge=unit(bins.poly[0],bins.poly[3]),outward=normal(edge)
  const corner=add(sample(bins,.285,0),outward,-.36),sort=orient(corner,edge)
  const obstacles=[...readers]
  const colours=[0x4b947b,0xcd7f40]
  for(const x of [-.314,.314]){
    const cap=(i:number,v:number)=>[x+.299*Math.cos(i*Math.PI/14),1.01+.275*Math.sin(i*Math.PI/14),v] as [number,number,number]
    sort.box(x,.005,0,.556,.086,.525,ink)
    sort.box(x,.091,0,.598,.92,.544,0xf3f1e7)
    for(let i=0;i<14;i++){
      sort.quad(cap(i,-.272),cap(i+1,-.272),cap(i+1,.272),cap(i,.272),0xd6d4c8)
      for(const v of [-.272,.272])sort.quad(cap(i,v),cap(i+1,v),[x,1.009,v],[x,1.009,v],0xe8e5d8)
    }
    sort.box(x,.95,-.283,.47,.108,.028,ink)
    sort.box(x,.6,-.283,.412,.03,.021,0x4c4946)
    sort.box(x,.548,-.283,.285,.017,.021,0x666560)
    for(const dir of [-1,1]){
      const v=x+dir*.053
      sort.box(v,.33,-.282,.083,.116,.017,colours[dir===1?0:1])
      sort.box(v,.445,-.282,.035,.038,.015,ink)
    }
    for(const k of [-.12,.12])obstacles.push(add(corner,edge,x+k))
  }
  const clean=[row.finish(group),sort.finish(group)]
  return {obstacles,dispose(){for(const f of clean)f()}}
}

function maps(group:Group,art:Batch,sections:Passage[]){
  if(typeof document==='undefined')return ()=>{}
  const paper=paint(1536,512,c=>{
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
  for(const s of sections){
    const u=unit(s.poly[1],s.poly[2]),n=normal(u),p=sample(s,.5,1)
    const at=(d:number,h:number,v:number)=>point(add(add(p,u,d),n,v),s.y+h)
    art.quad(at(-1.79,.815,.027),at(1.79,.815,.027),at(1.79,2.074,.027),at(-1.79,2.074,.027),steel)
    displays.quad(at(-1.75,.86,.036),at(1.75,.86,.036),at(1.75,2.03,.036),at(-1.75,2.03,.036),0xffffff)
    for(const x of [-1.79,1.79])
      art.quad(at(x,.815,0),at(x,.815,.036),at(x,2.074,.036),at(x,2.074,0),ink)
  }
  const done=displays.finish(group)
  return ()=>{done();paper.dispose()}
}

function glazing(group:Group,art:Batch,shops:Passage[],stairs:Passage){
  if(typeof document==='undefined')return ()=>{}
  const map=paint(768,512,c=>{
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
  const p=(t:number,h:number)=>point(add(sample(stairs,t,0),normal(stairs.axis),-.033),stairs.y+stairs.rise*t+h)
  for(let i=0;i<5;i++){
    const a=i*.058,b=a+.056
    art.quad(p(a,2.785),p(a,1.589),p(b,1.589),p(b,2.785),0xb3c6c7,[1.09,.86,.54,.79])
    art.quad(p(a,1.541),p(a,1.589),p(b,1.589),p(b,1.541),steel)
    art.quad(p(a,1.541),p(b,1.541),p(b,1.53),p(a,1.53),ink)
  }
  const done=windows.finish(group)
  return ()=>{done();map.dispose()}
}

export function kurviHall(group:Group,main:Passage[],east:ReturnType<typeof kurviPassages>,head:number,threshold:StreetThreshold){
  const art=new Batch(p=>p),screens=new Batch(p=>p),signs=concourseSigns(art,'Sörnäinen','Sörnäs')
  const s=east.sections
  const facade=passageFinish(art,{stone:0xdbd6c7,way:0x413f41,walls:0x554d49,ceiling:0xb8b5aa},head)
  const vault=passageFinish(art,{stone:0x67615a,way:0x424248,walls:0x302938,ceiling:0x342f30},head)
  const shops=[main[7],main[8],s[22],s[19]]
  for(const part of [...main,...s]){
    if(part===main[12]||part===main[11]){vault.finish(part);continue}
    facade.finish(part,undefined,part===main[1]?part.len:part===main[2]?wellLength:0)
  }
  for(const {a,b,y} of east.caps)facade.wall(a,b,y,y,'light')
  signs.entrance(threshold,'A')
  for(const {door,at,rim,y,axis} of east.entrances){
    const open=door.label==='D'||door.label==='E'
    signs.entrance(door.threshold,door.label,open)
    if(door.label==='B'){
      for(const k of [-1,1]){
        const v=add(at(-.19),normal(axis),1.04*k)
        signs.face(v,axis,y+2.209,1.82,.161,'lift')
      }
      const p=at(-.096)
      art.box(p[0],y,p[1],.21,2.41,.2,ink)
    }
    if(door.label==='C'){
      const left=east.back[0],right=east.back[1]
      const a=add(left,axis,-.037),b=add(right,axis,-.037)
      art.quad(point(a,y+.89),point(b,y+.89),point(b,y+2.18),point(a,y+2.18),0x656861)
      signs.face(add(at(3.76),axis,-.071),axis,y+1.393,2.24,.354,'name')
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
      band(add(a,n,-.009*dir),add(b,n,-.009*dir),.075,.288,ink)
      band(add(a,n,-.012*dir),add(b,n,-.012*dir),.106,.266,light)
      for(let j=0;j<=7;j++){
        const v=mix(a,b,j/7),[x,z]=v
        art.box(x,y+.34,z,.052,.77,.052,steel)
        if(j===7)break
        const u=mix(a,b,(j+1)/7),l=add(v,n,-dir*.016)
        screens.quad(point(v,y+.45),point(u,y+.45),point(u,y+1.04),point(v,y+1.04),
          glass,[.65,.88,1.67,1.5])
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
    end(1.026,1.11,.019,steel)
    end(.911,.998,.017,0x44484c)
    end(.112,.182,.012,ink)
    for(let i=1;i<12;i++){
      const u=add(mix(a,b,i/12),axis,.012),v=add(u,normal(axis),.017)
      art.quad(point(u,y+.187),point(v,y+.187),point(v,y+.909),point(u,y+.909),0x525758)
    }
    signs.face(add(at(8.05),axis,-.04),axis,y+.265,door.threshold.halfWidth*1.94,.399,'platform')
    for(const i of [0,1] as const){
      const p=rim(.241)[i],q=rim(7.955)[i]
      const n=normal(axis),d=i===0?-.074:.074
      art.quad(point(p,y+1.104),point(q,y+1.104),point(add(q,n,d),y+1.104),point(add(p,n,d),y+1.104),steel)
    }
  }
  bankSignals(art,signs,main[12])
  const gate=main[11],h=gate.y
  const fixtures=gateFixtures(group,gate,main[10])
  for(const [start,end,c] of [[0,.26,0x46454a],[.26,.295,0xe3b83c],[.295,1,0x56545a]]){
    const p=(u:number,v:number)=>point(sample(gate,u,v),h+.011)
    art.quad(p(start,0),p(start,1),p(end,1),p(end,0),c,[.63,.69,.97,.85])
  }
  for(const [a,b] of [[s[19].start,sample(main[5],.62,.5)],[sample(s[4],1,.5),sample(main[5],.24,.5)],
                      [s[21].start,sample(s[20],.5,.5)],[sample(s[24],.5,0),sample(s[24],.5,.5)]]){
    const n=normal(unit(a,b)),p=(u:Plan,t:number)=>point(add(u,n,t),h+.009)
    art.quad(p(a,-.087),p(a,.087),p(b,.087),p(b,-.087),0x413f41)
  }
  const board=(part:Passage,t:number,exit:Parameters<typeof signs.hanging>[5],width=2.76,reverse=false)=>{
    const [x,z]=part.axis
    signs.hanging(sample(part,t,.5),reverse?[-x,-z]:part.axis,part.y,width,'platform',exit,head)
  }
  board(main[7],.52,['A–E','Hämeentie','Tavastvägen','↑'],3.32)
  board(main[9],.38,['A–E','Helsinginkatu','Helsingegatan','↑'],3.51)
  board(s[5],.26,['C',...kurviStreets.C,'↑'],2.18)
  board(main[3],.47,['A',...kurviStreets.A,'↑'],2.52)
  board(s[4],.45,['B',...kurviStreets.B,'↑'],2.72)
  board(s[19],.54,['C–E','Hämeentie','Tavastvägen','↑'],3.09,true)
  board(s[21],.48,['C',...kurviStreets.C,'↑'],2.8,true)
  board(s[22],.64,['D E','Hämeentie','Tavastvägen','↑'],3.13,true)
  board(s[25],.57,['E',...kurviStreets.E,'↑'],2.92,true)
  signs.hanging([836.64,-2001.4],[0,1],h,3.54,['A B','Vaasanpuistikko','Vasaskvären','↑'],'platform')
  signs.hanging([867.46,-1970.35],[-1,0],h,2.18,['D',...kurviStreets.D,'↑'],'platform')
  const base=sample(gate,.15,.461),axis=gate.axis,n=normal(axis)
  const [x,z]=add(base,axis,-.022),clock=clockHands({x,y:h-.328,z,bearing:Math.atan2(axis[0],-axis[1])})
  group.add(clock.hands)
  for(let i=0;i<48;i++){
    const r=(a:number,size:number,m:number)=>point(add(add(base,n,Math.sin(a)*size),axis,m),h+2.552+Math.cos(a)*size)
    const a=i*Math.PI/24,b=a+Math.PI/24
    for(const [size,m,c] of [[.335,0,ink],[.305,-.011,light]])
      art.quad(r(a,0,m),r(a,size,m),r(b,size,m),r(a,0,m),c)
    if(!(i%4))art.quad(r(a,.282,-.016),r(a+.057,.282,-.016),r(a+.057,.226,-.016),r(a,.226,-.016),ink)
  }
  art.box(base[0],h+2.87,base[1],.037,.14,.037,steel)
  const release=[fixtures.dispose,screens.finish(group,.45),pavilion(group,art,main[1],main[2]),
    maps(group,art,[main[7],s[22]]),glazing(group,art,shops,s[6]),art.finish(group),facade.disposeWith(group),
    vault.disposeWith(group),signs.finish(group),clock.dispose]
  return {obstacles:fixtures.obstacles,update:clock.update,dispose(){for(const f of release)f()}}
}
