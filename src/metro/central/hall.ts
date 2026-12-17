import {universityHall} from './university.js'
import {pave} from './paving.js'
import {kompassitaso} from './kompassi.js'
import {CanvasTexture,SRGBColorSpace} from 'three'
import type {HallBatches,TicketHall} from '../passage/hall.js'
import type {Batch,Point} from '../stations/frame.js'

const steel=0xa9b4b8, ink=0x202c33, warm=0xfff6d8
const sides=[-1,1]
const west=(hall:TicketHall)=>hall.stationId==='1000102'&&hall.activeExit==='A'

export function centralAtlas(hall:TicketHall){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=960
  const c=canvas.getContext('2d')!
  const rows=[
    [hall.activeExit,'Ulos','Utgång', '#ffd34b','#17191b'],
    ['M',hall.nameFi,hall.nameSv,'#16242e','#ffffff'],
    ['HSL','Liput','Biljetter','#007ac9','#ffffff'],
    ['↕','Hissi','Hiss','#16242e','#ffffff'],
    hall.hasCompass?['M','Kompassitaso','Kompassplanet','#324858','#ffffff']:
      hall.stationId==='1000104'?['M','Opintoputki','Studietunneln','#28466b','#ffffff']:
      ['M','Kamppi','Kampen','#714837','#ffffff']
  ]
  rows.forEach(([icon,fi,sv,bg,fg],i)=>{
    const y=i*192
    if(hall.hasCompass&&(i===0||i===2||i===3)){
      c.fillStyle=i===0?'#be311d':i===2?'#225796':'#fffae9';c.fillRect(0,y,1024,192)
      c.font='bold 110px Arial';c.fillStyle=i===3?'#ae2018':'#ffffff';c.textAlign='center'
      c.fillText(i===0?'Rautatientori   Järnvägstorget':i===2?'KIOSKI':'GRILLI',512,y+136,964)
      return
    }
    if(hall.stationId==='1000104'&&i===0){
      c.fillStyle='#bd241b';c.fillRect(0,y,1024,106)
      c.textAlign='left';c.fillStyle='#fff9ed';c.font='bold 64px Arial'
      c.fillText('Helsingin yliopisto  ·  Helsingfors universitet',17,y+75,990)
      c.fillStyle='#f9faf7';c.fillRect(0,y+106,1024,86)
      c.fillStyle='#18598b';c.font='bold 54px Arial'
      c.fillText('↑  A   Kaisaniemenkatu',17,y+164,474)
      c.fillText('Vilhonkatu   B  →',535,y+164,474)
      return
    }
    if(!hall.hasCompass&&i===1){
      c.fillStyle='#ca2119';c.fillRect(0,y,1024,109)
      c.fillStyle='#fffef4';c.fillRect(0,y+109,1024,83)
      c.textAlign='left';c.font='bold 61px Arial'
      c.fillText(fi,24,y+80,475)
      c.font='53px Arial';c.fillText(sv,529,y+80,479)
      c.fillStyle='#114e75';c.font='bold 54px Arial'
      c.fillText('M     ↑       Metro     ·     Tunnelbana',26,y+170,980)
      return
    }
    c.fillStyle=bg;c.fillRect(0,y,1024,192)
    c.fillStyle=icon==='M'?'#ea421e':fg;c.fillRect(15,y+15,162,162)
    c.font=icon==='HSL'?'bold 61px Arial':'bold 119px Arial'
    c.fillStyle=icon==='M'?fg:bg;c.textAlign='center'
    c.fillText(icon,96,y+(icon==='HSL'?117:138))
    c.fillStyle=fg;c.textAlign='left'
    c.font='bold 77px Arial';c.fillText(fi,208,y+92,670)
    c.font='55px Arial';c.fillText(sv,210,y+159,670)
    if(i<2){
      c.font='bold 132px Arial';c.fillText('↑',906,y+132)
    }
  })
  const atlas=new CanvasTexture(canvas)
  atlas.colorSpace=SRGBColorSpace
  atlas.anisotropy=4
  return atlas
}

// Original abstract colour field in the blue/gold palette of the west lobby.
// A shallow faceted bow, not a texture copied from the installed work.
function frittedGlass(b:Batch,left:number,right:number,z:number,high:boolean){
  const n=high?57:22,m=high?26:14
  const point=(i:number,j:number):Point=>[left+i*(right-left)/n,.08+3.31*j/m,z-.62*Math.sin(i*Math.PI/n)]
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const energy=(u:number,v:number)=>{
      const x=u/n,y=v/m,t=2.8*x+1.6*y
      const a=.42*Math.sin(4*t)+.32*Math.sin(7*t-y*15)+.15*Math.sin(19*t-y*31)+.048*Math.sin(43*x-61*y)
      const glow=.78*Math.exp(-86*(a-.06)**2)+.18*Math.cos(23*x+y)
      return .09+glow*1.14+.32*Math.abs(a)+.28*Math.sin(27*x+3*y)**2
    }
    b.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),0x497bad,
      [energy(i,j),energy(i+1,j),energy(i+1,j+1),energy(i,j+1)])
  }
}

// The Narinkka-side landing has a freestanding rounded tunnel mouth,
// lit from a large circular recess in the ceiling, not a square doorway.
function eastPortal(hall:TicketHall,b:Batch){
  const e=hall.end,h=hall.ceiling
  const centre=-.9
  const start=e-1.11,box=b.box.bind(b)
  const point=(t:number,s:number,r:number):Point=>[s,.88+r*Math.sin(t),centre+r*Math.cos(t)]
  const ring=(t:number,r:number,y:number):Point=>[e-3.63+r*Math.sin(t),y,centre+r*Math.cos(t)]
  const n=48
  for(let i=0;i<n;i++){
    const t=i*Math.PI/n,v=(i+1)*Math.PI/n
    b.quad(point(t,start,3.04),point(v,start,3.04),point(v,start,3.22),point(t,start,3.22),0xbdb9aa)
    b.quad(point(t,start,2.99),point(v,start,2.99),point(v,start,3.045),point(t,start,3.045),ink)
    b.quad(point(t,start,3.22),point(v,start,3.22),point(v,e,3.22),point(t,e,3.22),0xaba99f)
    b.quad(point(t,start,3),point(v,start,3),point(v,e,3),point(t,e,3),0x918b85)
    if(i%6===0)b.quad(point(t,start-.025,3),point(t+.014,start-.025,3),point(t+.014,start-.025,3.22),point(t,start-.025,3.22),0x756f62)
    const a=2*t,c=2*v
    b.quad(ring(a,0,h-.19),ring(c,0,h-.19),ring(c,2.69,h-.21),ring(a,2.69,h-.21),
      0xe7d9be,[.38,.38,.84,.83])
    b.quad(ring(a,2.69,h-.21),ring(c,2.69,h-.21),ring(c,3.48,h-.25),ring(a,3.48,h-.25),0xfff5dd,[.62,.62,1.42,1.42])
    b.quad(ring(a,3.48,h-.21),ring(c,3.48,h-.21),ring(c,3.48,h-.41),ring(a,3.48,h-.41),0xd6c4a4)
  }
  for(const k of sides){
    box(e-.57,0,centre+k*3.1,1.13,.91,.2,0xa5a394)
    box(start-.06,.03,k>0?1.91:-3.67,.15,2.58,.15,steel)
    box(start-.13,1.27,k>0?1.91:-3.67,.4,.46,.31,0x106199)
    box(start-.29,1.53,k>0?1.91:-3.67,.11,.105,.17,k>0?0x89ffd9:0xef5230)
    box(start-.09,2.53,centre+k*1.21,.08,.096,2.45,0x383531)
  }
}

function ticketMachine(b:Batch,s:number,z:number){
  const box=b.box.bind(b)
  box(s,0,z,.89,1.88,.69,0x174989)
  box(s,.16,z+.354,.85,.58,.033,0xddd8c9)
  box(s,.26,z+.375,.32,.14,.02,0x26578d)
  box(s,.82,z+.36,.49,.108,.028,ink)
  box(s-.141,1.12,z+.37,.41,.37,.056,ink)
  box(s-.14,1.15,z+.41,.35,.29,.02,0x5ca7cc)
  box(s+.243,1.27,z+.383,.22,.21,.03,steel)
  box(s+.24,1.33,z+.407,.14,.07,.035,ink)
  box(s,1.776,z+.339,.79,.095,.08,warm)
}

export function centralHall(hall:TicketHall,batches:HallBatches,high:boolean){
  if(hall.hasCompass)return kompassitaso(hall,batches,high)
  if(hall.stationId==='1000104')return universityHall(hall,batches,high)
  const {plain:b,tiles,lining,hallSigns}=batches
  const {start:a,end:e,halfWidth:w,ceiling:h}=hall
  const uni=hall.stationId==='1000104', glass=west(hall)
  const span=e-a,x=(a+e)/2,top=h
  const east=!glass&&!uni
  const box=b.box.bind(b)
  function label(p:Point,q:Point,height:number,row:number){
    hallSigns.quad(p,q,[q[0],q[1]+height,q[2]],[p[0],p[1]+height,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
  }

  // Reveal the broad bank straight from the reader line. No intervening
  // second set of doors, transfer prompt or sudden narrow corridor.
  for(const [s,inset] of [[a,1],[e,-1]]){
    const l=s===a?-1.8:-3.82,r=s===a?1.8:2.02
    for(const [z,u] of [[-w,l],[r,w]]){
      if(east||glass){
        // Black reveal surrounding the automatic doors on the return to
        // the health centre. The eastern bank sits among lit shop windows.
        const skin=glass?0x30353b:0x4f4540
        b.quad([s,0,z],[s,0,u],[s,top,u],[s,top,z],skin,[.65,.53,1.13,1.28])
        const n=Math.max(1,Math.round((u-z)/1.13))
        for(let j=0;j<n;j++){
          const v=z+(j+.5)*(u-z)/n,width=(u-z)/n-.08
          const y=east&&s===e?2.36:2.44
          const c=east&&s===e?(v>0?0xa97953:0x99937a):0x536571
          const t=s+inset*.046
          b.quad([t,.18,v-width/2],[t,.18,v+width/2],[t,y,v+width/2],[t,y,v-width/2],c,[.18,.44,1,.67])
          box(t,.97,v,.04,.039,width,steel)
          box(t,2.19,v,.05,.04,width*.81,0xd4e6ed)
          box(t,2.44,v,.04,.15,width+.08,0xfff4e3)
          box(t,2.59,v,.04,.24,width+.08,east?0x315583:0xbf2824)
          if(east&&s===e&&v>0){
            for(let m=0;m<4;m++){
              const h=.35+m*.4
              box(t-.057,h,v,.084,.043,width*.91,0xc5c1a8)
              for(let k=0;k<4;k++){
                const hue=[0x4d755c,0x566992,0xcc965a,0x8e3926][(m+j+k)%4]
                box(t-.04,h+.044,v+(k-1.5)*width*.19,.074,.21,width*.15,hue)
              }
            }
          }
        }
      }else lining.quad([s,0,z],[s,0,u],[s,top,u],[s,top,z],hall.wallTint,[.59,.78,1.09,.92],(u-z)/3,top/3)
      box(s+inset*.04,0,(z+u)/2,.08,.2,u-z,ink)
    }
    const opening=s===a?3.28:3.58
    b.quad([s,opening,l],[s,opening,r],[s,top,r],[s,top,l],hall.ceilingTint)
    for(const z of [l,r])box(s+inset*.04,0,z,.1,opening,.12,steel)
    if(s===a&&glass){
      const t=s+.11
      box(t,2.52,0,.17,.72,3.9,ink)
      label([t+.1,2.56,1.83],[t+.1,2.56,-1.83],.62,0)
      for(const k of sides){
        box(t,.06,k*1.71,.19,2.49,.082,steel)
        for(const y of [.23,1.04,2.23])box(t,y,k*1.73,.54,.028,.092,steel)
      }
    }
    if(s===e&&east)continue
    box(s+inset*.06,opening-.25,(l+r)/2,.14,.29,r-l+.16,ink)
    box(s+inset*.09,opening-.26,(l+r)/2,.15,.018,r-l,warm)
  }
  pave(tiles,hall)
  const warmStone=uni?0x9caab2:glass?0xb7ae97:0xa98560
  b.quad([a,top,-w],[e,top,-w],[e,top,w],[a,top,w],uni?0x637687:0x7d7772)
  const interval=high?.26:.48
  for(let t=a+.1;t<e;t+=interval){
    // Slender hanging baffles; the west approach carries its wave into the shaft.
    const inset=glass?.13:.15
    const light=glass?0xe7e6df:uni?0xd7dfe1:0xe1b885
    box(t,top-inset,0,interval*(east?.99:.955),inset,2*w,light)
  }
  for(const k of sides){
    const z=k*w
    box(x,0,z,span,.17,.12,ink)
    b.quad([a,.17,z],[e,.17,z],[e,top,z],[a,top,z],glass?0x292a2e:uni?0x494442:0x8c7960,[.48,.46,.87,.96])
    for(let i=a+.04;i<e;i+=uni?.5:1.24)box(i,.17,z-k*.012,.025,top-.17,.028,warmStone)
    if(uni){
      for(const i of [1,2,3,4,5]){
        const left=a+i*2.7-2.51,face=z-k*.035
        const colour=(i===2&&k<0)?0x927547:(i===4&&k>0)?0x768ea2:0x22262b
        b.quad([left,.19,face],[left+2.59,.19,face],[left+2.59,2.84,face],[left,2.84,face],
          colour,[.4,.56,1.08,1.31])
        box(left+1.27,.19,face-k*.04,.051,2.67,.066,steel)
        if((i+k)%2===0)box(left+1.27,2.53,face-k*.05,2.33,.089,.082,warm)
      }
    }
    if(glass&&k>0){
      frittedGlass(b,a+.1,x+1.83,z-.06,high)
      const spot=(t:number,h:number):Point=>[a+.1+t*(x-a+1.73),h,z-.087-.62*Math.sin(t*Math.PI)]
      for(let j=0;j<=6;j++){
        box(a+.1+j*(x-a+1.73)/6,.08,z-.07-.62*Math.sin(j*Math.PI/6),.036,3.32,.042,steel)
        if(j===6)break
        for(const y of [2.78,3.11]){
          const u=j/6+.044,v=j/6+.104
          b.quad(spot(u,y),spot(v,y-.023),spot(v,y),spot(u,y+.023),0xd6e8ed)
        }
      }
    }
    for(const p of [1.46,w-1.08]){
      const lightY=top-.18
      if(glass||uni){
        if(glass)box(x,lightY,k*p,span,.06,.36,ink)
        for(let i=a+.7;i<e-.24;i+=1.46){
          if(uni)box(i,lightY,k*p,.59,.06,.32,ink)
          for(const d of [-1,1]){
            const u=i+d*.128,v=k*p
            b.quad([u-.083,lightY-.009,v-.096],[u+.083,lightY-.009,v-.096],
              [u+.083,lightY-.009,v+.096],[u-.083,lightY-.009,v+.096],warm,[1.34,1.34,1.34,1.34])
          }
        }
        continue
      }
      if(east&&p<3)continue
      box(x,lightY,k*p,span,.095,.15,steel)
      b.quad([a,lightY-.003,k*p-.064],[e,lightY-.003,k*p-.064],[e,lightY-.003,k*p+.064],[a,lightY-.003,k*p+.064],0xfffaeb,[1.6,1.6,1.6,1.6])
    }
    // Warm shop windows on the streetward side, outside the clear route.
    if(!uni&&(k<0||!glass)){
      const bays=Math.floor((span/2-1.4)/1.13)
      for(let j=0;j<bays;j++){
        const s=a+.8+j*1.13
        box(s,.17,z-k*.064,1.115,2.53,.066,ink)
        const face=z-k*.111
        b.quad([s-.49,.22,face],[s+.49,.22,face],[s+.49,2.54,face],[s-.49,2.54,face],0x526671,[.38,.67,1.37,.96])
        for(let l=0;l<3;l++)box(s,.44+.34*l,face-k*.012,.84,.042,.019,0xc0ad95)
        box(s,2.33,face-k*.01,.94,.085,.02,warm)
      }
    }
  }
  for(const {kind,s,offset:z} of hall.fixtures){
    if(kind==='pillar'){
      const steps=high?24:12
      for(let i=0;i<steps;i++){
        const point=(j:number,y:number):Point=>[s+.3*Math.cos(j*2*Math.PI/steps),y,z+.3*Math.sin(j*2*Math.PI/steps)]
        const boot=glass?.82:.26
        for(const [lo,hi,c] of [[0,boot,steel],[boot,2.84,0xe6e1d6],[2.84,top,glass?0xe6e1d6:steel]]){
          const l=lo===0?.34+.97*Math.abs(Math.cos(i*6*Math.PI/steps))**7:.65+.23*Math.cos(2*Math.PI*i/steps)
          b.quad(point(i,lo),point(i+1,lo),point(i+1,hi),point(i,hi),c,[l,l,l+.24,l+.24])
        }
      }
    }else if(kind==='machine'){
      ticketMachine(b,s,z)
    }else if(kind==='reader'){
      box(s,0,z,.26,.06,.26,steel)
      box(s,.06,z,.13,1.03,.15,ink)
      box(s,1.09,z,.21,.3,.25,0x007abd)
      box(s-.11,1.17,z,.02,.17,.19,0xa9e5ee)
      box(s-.128,1.11,z,.02,.035,.15,0x93ed83)
    }else if(kind==='lift'){
      box(s,0,w-.06,2.44,2.49,.12,ink)
      for(const d of sides)box(s+d*.527,.024,w-.13,1.03,2.32,.04,steel)
      box(s+1.19,1.01,w-.151,.12,.32,.05,ink)
      box(s+1.19,1.2,w-.182,.065,.044,.02,warm)
      label([s+1.17,2.5,w-.153],[s-1.17,2.5,w-.153],.44,3)
    }
  }
  label([x-.63,2.24,-w+.15],[x+3.03,2.24,-w+.15],.686,2)
  if(east){
    eastPortal(hall,b)
    for(const k of sides){
      const z=k>0?1.91:-3.67
      for(const t of [e-1.19,e-.44])box(t,0,z,.061,2.58,.116,0x454239)
      for(const y of [.2,1.1,2.51])box(e-.83,y,z,.79,.06,.084,steel)
      box(e-1.24,2.52,z,.13,.099,.19,0xa8e4bc)
    }
    label([e-1.22,2.6,-2.16],[e-1.22,2.6,.36],.4,1)
    label([e-1.12,2.6,.36],[e-1.12,2.6,-2.16],.4,0)
    return
  }
  const board=e-1.1
  box(board,2.49,0,.14,.76,5.25,ink)
  for(const k of sides)box(board,3.23,k*1.54,.038,top-3.23,.044,steel)
  label([board-.075,2.51,-2.61],[board-.075,2.51,2.61],.71,1)
  label([board+.075,2.49,1.98],[board+.075,2.49,-1.98],.72,0)
  if(glass||uni)for(const k of sides){
    const edge=k*(w+2.07)/2
    box(board,2.96,edge,.12,.27,w-2.09,0xcc241b)
    box(board,2.77,edge,.12,.19,w-2.09,0xf1efef)
    box(board,2.76,edge,.12,.021,w-2.09,steel)
  }
  if(uni){
    const t=a+span*.43
    box(t,3.14,0,.19,h-3.14,w*2,0xc0b6aa)
    for(const k of sides){
      box(t,0,k*5.63,.32,3.21,.43,0x4c4945)
      box(t,2.59,k*4.68,.17,.53,1.44,ink)
      box(t-.09,2.62,k*4.68,.027,.41,1.36,0x1767a6)
      for(let i=0;i<3;i++)box(t-.11,2.71+i*.11,k*4.68,.02,.034,.89,0xa9d1e8)
    }
  }
  if(uni)label([e-.07,1.64,2.19],[e-.07,1.64,4.99],.52,4)
}
