import {elevation,type Tile} from '../../../town/ground/spatial.js'
import type {concourseSigns} from '../../parts/access/concourse-signs.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import {kurviStreets,streetLiftOffset} from './kurvi.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {stationName} from '../../parts/platforms/wayfinding.js'
import {signBlue,signSymbol} from '../../parts/platforms/symbols.js'
import type {Group} from 'three'
import {add,dist,mix,normal,point,sample,type Passage,type Plan,type Quad} from '../../parts/access/passage.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

export const wellLength=6.06
const sill=20.48,lintel=23.23
const silver=0xacb6af,flashing=0x536163
const streetFace=(x:number,offset=0):Plan=>[x,-1999.18+(872.76-x)*2.17/7.24+offset]
const jambs=[streetFace(872.42),streetFace(869.83)] as const
export const hameentieWindow={
  edge:jambs,
  cut:{vertices:[...jambs.map(([x])=>streetFace(x,-.08)),...jambs.map(([x])=>streetFace(x,.08)).reverse()],
    y:[20.36,22.26] as const},
}
export function pavilionWindows(landing:Passage){
  const n=normal(landing.axis)
  const corner=(s:number,side:number)=>add(add(landing.start,landing.axis,s),n,side)
  const vertices:Quad=[corner(-.13,-3.3),corner(-.13,3.3),corner(9.86,3.3),corner(9.86,-3.3)]
  return {vertices,y:[sill,lintel] as const}
}

export function pavilion(group:Group,art:Batch,landing:Passage,stair:Passage){
  const glass=new Batch(p=>p),y=landing.y,end=wellLength/stair.len,cap=y+stair.rise*end
  const lines=[0,1] as const
  const at=(s:number,v:number)=>add(add(landing.start,landing.axis,s),normal(landing.axis),v)
  const pane=(b:Batch,a:Plan,d:Plan,h:number,g:number,c:number,light=[.56,.61,.92,.89])=>
    b.quad(point(a,h),point(d,h),point(d,g),point(a,g),c,light)
  const sheet=(a:Plan,b:Plan,c:Plan,d:Plan,h:number,colour:number)=>
    art.quad(point(a,h),point(b,h),point(c,h),point(d,h),colour)
  for(const k of lines){
    const dir=k===0?1:-1,w=dir*2.88
    const a=sample(landing,0,k),b=sample(stair,0,k),c=sample(stair,end,k)
    const outer=at(.023,dir*2.97),back=at(10.03,w)
    pane(art,a,b,y-.11,sill,0xe6e1d3)
    art.quad(point(b,y-.37),point(c,cap-.32),point(c,sill),point(b,sill),0xbcb9ad,[.66,.35,.76,1.01])
    pane(art,a,outer,y-.13,sill,flashing)
    sheet(a,b,at(landing.len,w),outer,sill,silver)
    sheet(b,c,back,at(landing.len,w),sill,silver)
    pane(art,back,c,sill,lintel,silver)
    sheet(at(0,w),at(9.95,w),at(9.95,dir*3.052),at(0,dir*3.052),sill,flashing)
    for(let i=0;i<7;i++){
      const s=.004+i*1.411,t=s+1.411
      pane(glass,at(s,w),at(t,w),sill,lintel,0x83a5b4,[.38,.69,1.47,1.23])
      pane(glass,at(s+.055,w-dir*.01),at(s+.17,w-dir*.01),sill,lintel,0xb5c7c4)
      pane(art,at(s,w),at(t,w),sill,sill+.062,flashing)
      pane(art,at(s,w),at(t,w),lintel-.08,lintel,flashing)
      const [x,z]=at(s,w)
      art.box(x,sill-.067,z,.091,lintel-sill+.12,.091,silver)
    }
    const u=dir*1.264
    pane(glass,at(-.048,w),at(-.048,u),sill,lintel,0x2f524c,[.28,.68,1.26,.9])
    pane(art,at(-.064,w),at(-.064,u),y-.235,sill,0x626963)
    pane(art,at(-.068,w),at(-.068,u),sill-.041,sill+.016,silver)
    pane(art,at(-.08,w),at(-.08,u),y+2.277,y+2.337,flashing)
    pane(glass,at(-.051,u),at(-.051,0),y+2.33,lintel,0x5c7671)
    pane(glass,at(-.089,dir*1.86),at(-.089,dir*1.96),sill,lintel,0xc0d9d4)
    for(const v of [1.32,1.644,2.638,2.903]){
      const [x,z]=at(-.099,dir*v)
      art.box(x,y-.23,z,.079,lintel-y+.252,.062,v>2.65?graphite:aluminium)
      pane(art,at(-.149,dir*(v-.022)),at(-.149,dir*v),y,lintel,silver)
    }
    const header=at(.05,dir*2.941)
    pane(art,header,at(28.35,dir*2.941),lintel,23.53,graphite)
    pane(art,at(-.147,w),at(9.92,w),lintel+.053,lintel+.107,silver)
    for(const [s,t,c] of [[-.12,.17,graphite],[.17,9.95,flashing],[9.95,18.3,0x9ca5a7],[18.3,23.81,0xa3a5a4],[23.81,28.32,silver]]){
      const p=at(s,dir*3.052),q=at(t,dir*3.052)
      pane(art,p,q,s>9?22.87:lintel,23.5,c)
      pane(art,p,q,19.74,sill,flashing)
      if(s>9)for(let j=s;j<t-.05;j+=.13){
        const l=at(j,dir*3.055),r=at(j+.056,dir*3.108)
        pane(art,l,r,sill,22.91,c)
        pane(art,r,at(j+.07,dir*3.052),sill,22.91,flashing)
      }
    }
    for(const s of [-.09,2.4,4.87,7.36,9.86]){
      const [x,z]=at(s,3.02*dir)
      art.box(x,19.64,z,.136,3.87,.136,silver)
    }
  }
  for(let s=.38;s<10;s+=2.38){
    const l=at(s,-2.88),r=at(s,2.88),u=at(s+.115,-2.88),v=at(s+.115,2.88)
    pane(art,l,r,lintel-.155,lintel,flashing)
    pane(art,u,v,lintel-.155,lintel,flashing)
    sheet(l,r,v,u,lintel-.155,silver)
    sheet(at(s+.022,-2.58),at(s+.022,2.58),at(s+.093,2.58),at(s+.093,-2.58),lintel-.157,0xfffffa)
  }
  const left=sample(stair,end,0),right=sample(stair,end,1)
  pane(art,left,right,cap+2.94,lintel,0xbfbeb6,[.51,.64,1,.92])
  for(const v of [-1.88,0,1.88]){
    const w=v===0?.024:.068
    for(const k of [-1,1])pane(art,at(0,v+k*w),at(9.96,v+k*w),lintel-.193,lintel,silver)
    sheet(at(0,v-w),at(0,v+w),at(9.96,v+w),at(9.96,v-w),lintel-.193,flashing)
  }
  const [x,z]=at(9.46,.17)
  art.box(x,lintel-.222,z,.147,.21,.147,flashing)
  art.box(x,lintel-.263,z,.113,.053,.113,graphite)
  for(const k of [-1,1]){
    const p=(s:number,v:number)=>add(add(stair.start,stair.axis,s),normal(stair.axis),v*k)
    const a=p(wellLength-.031,.055),b=p(wellLength-.031,1.817)
    pane(art,a,b,sill-.067,sill+.016,silver)
    const brace=(v:number,h:number)=>point(p(wellLength-.038,v),sill+h)
    art.quad(brace(.055,0),brace(.115,0),brace(1.835,1.75),brace(1.775,1.75),silver)
    pane(art,p(wellLength-.084,0),p(wellLength-.084,.056),sill,lintel,0xcac9be)
    pane(art,p(wellLength-.038,.056),p(wellLength-.084,.056),sill,lintel,flashing)
  }
  for(const v of [0,.126]){
    const [x,z]=add(add(right,stair.axis,-.068-v),normal(stair.axis),.062)
    art.box(x,cap+1.05,z,.063,lintel-cap-1.05,.057,0xe2e1d8)
  }
  for(let i=0;i<38;i++){
    const a=add(left,stair.axis,-.016),b=add(right,stair.axis,-.016)
    pane(art,a,b,sill+.069*i,sill+.069*i+.036,flashing)
  }
  pane(art,at(-.115,-1.28),at(-.115,1.28),y+2.32,y+2.403,graphite)
  pane(art,at(-.118,-3),at(-.118,3),lintel,23.51,flashing)
  pane(art,at(-.123,-3),at(-.123,3),lintel+.017,lintel+.084,silver)
  pane(art,at(-.122,-3),at(-.122,3),lintel+.114,lintel+.149,graphite)
  pane(art,at(-.145,-3),at(-.145,3),lintel-.033,lintel,graphite)
  for(const s of [.13,.21,.29,.37,.45,.53,.61,.69])sheet(at(s,-1.245),at(s,1.245),at(s+.066,1.245),at(s+.066,-1.245),y+.012,flashing)
  sheet(at(0,-3.05),at(0,3.05),at(10.23,3.05),at(10.23,-3.05),lintel,0xb7b6ac)
  for(let s=0;s<10.12;s+=.095){
    const light=Math.abs(s%2.47-1.22)<.055
    sheet(at(s,-2.88),at(s,2.88),at(s+.032,2.88),at(s+.032,-2.88),lintel-.012,light?0xffffff:0x706f69)
  }
  return glass.finish(group,.43)
}

const graphite=0x29302f,aluminium=0x9ca5a5
type Letter=keyof typeof kurviStreets
export function graniteApron(s:Passage,inset=0):Quad{
  const side=normal(s.axis),[a,b,c,d]=s.poly,w=.115-inset
  return [add(add(a,side,w),s.axis,-w),add(add(b,side,-w),s.axis,-w),add(c,side,-w),add(d,side,w)]
}

function graniteMargins(tile:Tile){
  const stone=typeof document==='undefined'?undefined:batchArtwork(128,192,c=>{
    c.fillStyle='#484a4b'
    c.fillRect(0,0,128,192)
    c.fillStyle='#a5a399'
    c.fillRect(2,2,124,188)
    for(let i=0;i<5200;i++){
      c.fillStyle=i%2?'#ffffff30':'#30281935'
      c.fillRect(i*67%128,(i*i*389+Math.floor(i/17)*157)%192,2,1)
    }
  })
  const blocks=new Batch(p=>p,stone)
  const surface=([x,z]:Plan)=>point([x,z],elevation(tile.h,x-tile.x,z-tile.z)+.012)
  function band(a:Plan,b:Plan,c:Plan,d:Plan,heights?:readonly [number,number]){
    const count=Math.ceil(dist(a,b)/.32)
    const inner=(t:number)=>heights?point(mix(a,b,t),heights[0]+(heights[1]-heights[0])*t):surface(mix(a,b,t))
    for(let i=0;i<count;i++){
      const l=i/count,r=(i+1)/count
      const u=surface(mix(c,d,l)),v=surface(mix(c,d,r))
      blocks.quad(inner(l),inner(r),v,u,0xc7c5bd,[.21,.22,.93,.95])
      if(heights){
        const base=([x,y,z]:Point):Point=>[x,y-.095,z]
        blocks.quad(u,v,base(v),base(u),0x726f67)
      }
    }
  }
  function course(a:Plan,b:Plan,out:Plan,width=.48){
    band(a,b,add(a,out,width),add(b,out,width))
  }
  function threshold(s:Passage){
    const rim=graniteApron(s)
    for(const [a,b] of [[0,1],[0,3],[1,2]])
      band(s.poly[a],s.poly[b],rim[a],rim[b],[s.y,b===1?s.y:s.y+s.rise])
  }
  return {course,threshold,finish(group:Group){
    const dispose=blocks.finish(group)
    return ()=>{dispose();stone?.dispose()}
  }}
}

export function streetSigns(group:Group,art:Batch,signs:ReturnType<typeof concourseSigns>,tile:Tile){
  const margins=graniteMargins(tile)
  const letters=Object.keys(kurviStreets) as Letter[]
  const h=172,w=1536,rows=letters.length
  const label=typeof document==='undefined'?undefined:batchArtwork(w,h*rows,c=>letters.forEach((letter,i)=>{
    const y=h*(rows-1-i),icon=h/2
    c.fillStyle='#fffef9'
    c.fillRect(0,y,w,h)
    signSymbol(c,'M',0,y,icon)
    c.save()
    c.translate(icon,y)
    stationName(c,0,icon,'Sörnäinen','Sörnäs',w-icon)
    c.restore()
    c.fillStyle='#fff'
    c.fillRect(icon,y+6,2,icon-12)
    if(letter==='B'){
      signSymbol(c,'lift',0,y+icon,icon)
      signSymbol(c,'access',icon,y+icon,icon)
      c.font='600 51px Manrope,Arial,sans-serif'
      c.fillStyle='#13222f'
      c.fillText('Hissi   Hiss   Lift',icon*2.35,y+h-24)
    }
    const x=w-3*icon
    c.fillStyle=signBlue
    c.fillRect(x,y+icon,3*icon,icon)
    c.fillStyle='#fff'
    c.save()
    c.translate(x+42,y+129)
    c.rotate(-.43)
    c.fillRect(-28,-20,51,25)
    c.fillRect(-31,-22,58,4)
    c.fillRect(-18,6,6,20)
    c.fillRect(-18,21,28,5)
    c.restore()
    c.fillStyle='#f78127'
    c.beginPath()
    c.arc(x+129,y+129,40,0,2*Math.PI)
    c.fill()
    c.fillStyle=signBlue
    c.beginPath()
    c.moveTo(x+129,y+92)
    c.lineTo(x+98,y+146)
    c.lineTo(x+160,y+146)
    c.fill()
    c.fillStyle='#fff'
    c.font='bold 69px Arial'
    c.textAlign='center'
    c.fillText(letter,w-43,y+h-17)
    c.textAlign='left'
  }))
  const panels=new Batch(p=>p,label),leaves=new Batch(p=>p)
  function entrance(door:StreetThreshold,letter:Letter,street:Passage){
    const {point:[x,y,z],outward,halfWidth}=door
    const axis:Plan=[-Math.sin(outward),Math.cos(outward)],side=normal(axis)
    const p=(u:number,v:number)=>add(add([x,z],axis,u),side,v)
    const frame=new Batch(([u,h,v])=>point(p(u,v),y+h))
    const open=letter==='D'||letter==='E',a=letter==='A',b=letter==='B'
    const half=a?2.71:b?2.31:open?halfWidth-.04:1.75
    const d=open?8.05:-.195,low=open?.26:2.4,height=open?.43:a?.577:b?.51:.46
    const post=p(open?.13:-.13,(a||open?-1:1)*(open?halfWidth+.17:half+(b?.96:.60)))
    const top=a||b?3.77:3.24
    const front=a||b?3.08:half+.05,back:Plan=[-axis[0],-axis[1]]
    margins.threshold(street)
    for(const k of [-1,1]){
      const out:Plan=[side[0]*k,side[1]*k]
      if(a){
        margins.course(p(-.11,k*front),p(28.31,k*front),out)
        if(k<0)for(const d of [.48,.96,1.44])margins.course(p(-.11,-front-d),p(11.04,-front-d),out)
      }
      if(open)margins.course(p(0,k*(halfWidth+.137)),p(8.17,k*(halfWidth+.137)),out)
      else if(letter!=='C')margins.course(p(-.122,k*halfWidth),p(-.122,k*front),back,.58)
    }
    if(letter==='C'){
      const [left,right]=graniteApron(street)
      margins.course(left,right,back,1.13)
      margins.course(p(0,-halfWidth-.115),streetFace(865.52),back,1.98)
      margins.course(p(0,halfWidth+.115),[883.35,-1999.62],back,1.98)
      const band=(l:number,r:number,h:number,g:number,c:number,d=.034)=>{
        const q=(x:number,y:number)=>point(streetFace(x,d),y)
        art.quad(q(l,h),q(r,h),q(r,g),q(l,g),c,[.64,.52,.93,.95])
      }
      const [[near],[far]]=jambs,[base,cap]=hameentieWindow.cut.y
      band(near+.19,far-.55,y-.21,base,flashing)
      band(near+.19,far-.55,cap,y+2.97,flashing)
      band(near+.19,near,base,cap,flashing)
      band(far,far-.55,base,cap,flashing)
      for(let j=0;j<7;j++)band(far-.067*j,far-.067*j-.019,y-.15,y+2.97,aluminium,.054)
    }
    if(open)margins.course(p(8.22,-halfWidth),p(8.22,halfWidth),axis)
    art.box(post[0],y-.15,post[1],.094,top+.18,.094,aluminium)
    art.box(post[0],y+top,post[1],.624,1.105,.624,0xcb1d1b)
    art.box(post[0],y+top+1.106,post[1],.642,.017,.642,graphite)
    for(const dir of [[1,0],[0,1],[-1,0],[0,-1]] as const)
      signs.face(add(post,dir,-.314),dir,y+top+.462,.624,.624,'metro')
    if(open)signs.face(add(post,axis,-.06),axis,y+2.55,.414,.414,{letter})
    frame.box(d,low-.039,0,.246,height+.077,2*half+.076,graphite)
    frame.box(d,low-.063,0,.213,.022,2*half-.07,aluminium)
    frame.box(d,low-.069,0,.125,.006,2*half-.25,0xfffcde)
    const q=(v:number,h:number)=>point(p(d-.125,v),y+low+h)
    panels.quad(q(-half,0),q(half,0),q(half,height),q(-half,height),0xffffff,undefined,1,1/rows,letters.indexOf(letter)/rows)
    if(!open){
      for(const k of [-1,1]){
        frame.box(-.081,-.12,k*(halfWidth+.075),.126,2.52,.146,graphite)
        frame.box(-.151,-.12,k*(halfWidth+.077),.024,2.5,.082,silver)
        frame.box(-.165,.115,k*(halfWidth+.079),.008,.043,.045,0x93f28c)
        frame.box(-.061,2.39+height,k*half*.74,.036,(letter==='C'?3:3.54)-height-2.39,.036,aluminium)
      }
      if(!b)for(const k of [-1,1]){
        const v=k*(halfWidth+.025),pane=(u:number,h:number)=>point(p(-u,v),y+h)
        leaves.quad(pane(.084,.09),pane(.568,.09),pane(.568,2.24),pane(.084,2.24),0x6a959b,[.45,.81,1.15,.85])
        for(const h of [.028,.93,2.24])frame.box(-.323,h,v,.512,.062,.047,aluminium)
        for(const x of [-.08,-.57])frame.box(x,.018,v,.056,2.285,.056,flashing)
        frame.box(-.48,.714,v-k*.068,.034,.714,.032,silver)
        for(const h of [.73,1.389])frame.box(-.48,h,v-k*.046,.033,.025,.069,flashing)
      }
      if(b){
        frame.box(-.084,-.126,0,.198,2.534,.225,graphite)
        frame.box(-.192,0,0,.031,2.358,.162,aluminium)
        frame.box(-.211,.855,0,.02,.43,.139,graphite)
        frame.box(-.225,.983,0,.013,.067,.067,0x7dcfec)
        frame.box(-.225,1.109,0,.013,.103,.096,0x233d47)
        for(const k of [-1,1]){
          const v=k*streetLiftOffset
          frame.box(-.114,2.176,v,.153,.177,1.85,graphite)
          frame.box(-.192,2.191,v,.016,.028,1.72,silver)
          frame.box(-.11,2.169,v,.104,.007,1.29,0xfffcde)
          for(let j=0;j<6;j++)frame.box(-.19+j*.026,.018,v,.012,.008,1.424,graphite)
          frame.box(-.045,-.107,k*2.557,.128,3.72,.583,graphite)
          for(let j=0;j<8;j++)
            frame.box(-.119,-.107,k*(2.315+j*.069),.041,3.60,.024,aluminium)
          for(const j of [-1,1]){
            frame.box(-.101,0,v+j*.88,.123,2.181,.119,aluminium)
            frame.box(-.164,0,v+j*.827,.009,2.169,.016,silver)
            frame.box(-.115,.118,v+j*.668,.065,1.99,.022,silver)
          }
          frame.box(-.118,.84,v-k*.756,.026,.354,.13,graphite)
          frame.box(-.134,.973,v-k*.756,.014,.078,.073,0x84bcd1)
          frame.box(-.125,.003,v,.215,.014,1.466,aluminium)
        }
        frame.box(-.115,2.91,0,.276,.699,5.728,graphite)
        for(let j=0;j<9;j++)frame.box(-.263,2.952+j*.064,0,.037,.023,5.58,0x677170)
        frame.box(-.179,3.541,0,.581,.072,5.849,aluminium)
      }
      if(letter==='C'){
        frame.box(-.06,2.9,0,.29,.19,3.71,graphite)
        for(const k of [-1,1]){
          frame.box(-.086,-.14,k*1.589,.185,2.516,.397,0x605e55)
          for(let j=0;j<6;j++)frame.box(-.195,-.14,k*(1.416+j*.069),.063,2.52,.026,aluminium)
        }
      }
    }
    return frame.finish(group)
  }
  return {entrance,finish(){
    const dispose=panels.finish(group),trim=margins.finish(group),glass=leaves.finish(group,.38)
    return ()=>{dispose();trim();glass();label?.dispose()}
  }}
}
