import type {Batch,Point} from '../stations/frame.js'
import type {Plate} from './redi.js'

export const upper=13.3,shops=8.12,street=3.19,southStreet=3.05
const sidewalk=12.86,black=0x20262b,pearl=0xe6e1d7,oak=0xba9065,metal=0xa7b0b1,glass=0x7596a2
const between=(v:number,a:number,b:number)=>v>=a&&v<=b
const stops=[
  {x:35,z:-1.45,side:1,bay:141,limit:2.73,inner:-2.38},
  {x:128,z:34.45,side:-1,bay:163,limit:29.45,inner:39},
] as const
const rampHeight=(u:number)=>upper+(sidewalk-upper)*Math.max(0,Math.min(1,(u-1.6)/8.8))
type Finishes={
  art:Batch
  windows:Batch
  tile:Batch
  tiles:(a:number,b:number,l:number,r:number,y:number)=>void
  ceiling:(a:number,b:number,l:number,r:number,y:number,dark?:boolean)=>void
  panel:(x:number,y:number,z:number,dx:number,dz:number,h:number,plate:Plate)=>void
  showcase:ReturnType<typeof shopDisplays>
  inlay:(a:number,b:number,z:number,y:number,across?:boolean)=>void
}

export function shopDisplays(art:Batch,windows:Batch,quality:'light'|'high'){
  const fabrics=[0xf7e4c4,0x353942,0xc67355,0xb4bbb0,0x75635c,0x384d62,0x992d43,0xecc893]
  return (x:number,y:number,z:number,dx:number,dz:number,h:number,depth:number)=>{
    const span=Math.abs(dx||dz),a=Math.sign(dx),b=Math.sign(dz),half=span/2
    const p=(u:number,v:number,d:number):Point=>[x+a*u+b*d,y+v,z+b*u-a*d]
    const piece=(u:number,v:number,d:number,w:number,rise:number,thick:number,c:number)=>
      art.box(...p(u,v,d),a?w:thick,rise,a?thick:w,c)
    const seed=Math.abs(Math.round(x*13+z*37+y*53)),style=seed%6
    const lining=[0xd4b996,0xf5ebd8,0x8c6555,0xdacbb7,0xf2e5cf,0x92725e][style]
    const top=Math.min(h,3.21-.11*(seed%4)),trim=style===0?oak:black
    for(const side of [-half,half]){
      art.quad(p(side,0,0),p(side,0,depth),p(side,h,depth),p(side,h,0),lining,[.31,.45,.66,.47])
      piece(side,0,0,.065,h,.075,black)
    }
    for(const v of [0,top])art.quad(p(-half,v,0),p(half,v,0),p(half,v,depth),p(-half,v,depth),lining,[.4,.4,.68,.68])
    art.quad(p(-half,0,depth),p(half,0,depth),p(half,top,depth),p(-half,top,depth),lining,[.36,.41,1.22,.96])
    if(h>top)piece(0,top,.048,span,h-top,.091,trim)
    piece(0,0,.03,span,.11,.08,black)
    piece(0,top-.109,.046,span,.109,.089,trim)
    windows.quad(p(-half,.11,0),p(half,.11,0),p(half,top-.11,0),p(-half,top-.11,0),glass)
    const side=seed%2?1:-1
    if(span>4)piece(side*span*.15,.1,0,.029,top-.2,.046,metal)
    if(style===2||style===5){
      for(let i=0;i<6;i++)piece(side*(half-.095-i*.079),.11,.04,.038,top-.22,.075,oak)
    }
    const width=span*(style===2?.62:.76),shift=side*span*(style===2?-.08:.035)
    const item=(i:number)=>fabrics[(seed+i)%fabrics.length]
    if(style===5){
      const offset=-side*span*.085
      piece(offset,0,depth*.53,span*.48,.47,depth*.76,black)
      for(let j=0;j<3;j++){
        const w=span*.124,h=.49+(seed+2*j)%5*.145,u=offset+w*(j-1)*1.12
        piece(u,.47,depth*.44,w,h,depth*.46,pearl)
        piece(u,h+.47,depth*.44,w*.67,.21,depth*.34,item(j))
      }
    }else if(style===0||style===3){
      const rail=Math.min(top-.32,1.79),w=Math.min(width,2.4)
      for(const d of [-1,1])piece(shift+d*w/2,0,depth*.49,.043,rail,.041,black)
      piece(shift,rail,depth*.49,w+.063,.03,.044,black)
      const n=quality==='high'?8:5
      for(let j=0;j<n;j++){
        const u=shift+w*((j+.64)/(n+.28)-.5),v=rail-.12,d=depth*(.33+(j%3)*.06)
        const hem=v-.66-(seed+j*7)%4*.095,r=w/(2*n)
        const point=(k:number,t:number)=>p(u+k*r,t,d+.12*depth*k)
        art.quad(point(-.1,rail),point(.1,rail),point(.11,v),point(-.11,v),black)
        art.quad(point(-.57,v),point(.57,v),point(1,v-.1),point(-1,v-.1),item(j),[1.2,1.1,.84,.9])
        art.quad(point(-1,v-.1),point(1,v-.1),point(.89,hem),point(-.85,hem),item(j),[.9,.84,.39,.68])
        if(quality==='high')art.quad(point(-1,v-.1),point(-.55,v-.1),point(-.8,hem+.22),point(-1.3,hem+.24),item(j),[.63,.93,.6,.35])
      }
    }else{
      const count=style===2?2:3
      piece(shift,0,depth*.5,width,.52,depth*.72,style===1?pearl:trim)
      for(let row=0;row<count;row++){
        const v=.52+row*.43,d=depth*(.47+row*.13)
        piece(shift,v,d,width+.08,.047,depth*.79-row*depth*.21,pearl)
        const n=quality==='high'?5:3
        for(let i=0;i<n;i++){
          const u=shift+width*((i+.51)/n-.5)
          const rise=.12+((i*3+seed+row)%5)*.046
          const w=width*(.23+.055*((seed+i+row)%3))/n,bottom=v+.047,top=bottom+rise
          const a=d-depth*.17,b=d+depth*.15,c=item(i+3*row)
          art.quad(p(u-w,bottom,a),p(u+w,bottom,a),p(u+w,top,a),p(u-w,top,a),c,[.56,.54,.88,.94])
          art.quad(p(u-w,top,a),p(u+w,top,a),p(u+w,top,b),p(u-w,top,b),c)
          for(const k of [u-w,u+w])art.quad(p(k,bottom,a),p(k,bottom,b),p(k,top,b),p(k,top,a),c,[.36,.25,.49,.59])
        }
      }
    }
    for(const k of [-.29,.29]){
      const u=k*span
      art.quad(p(u-.168,top-.137,depth*.23),p(u+.168,top-.137,depth*.23),
        p(u+.168,top-.137,depth*.57),p(u-.168,top-.137,depth*.57),0xffefd8,[1.6,1.6,1.6,1.6])
    }
  }
}

export function rediTransfers({art,windows,tile,tiles,ceiling,panel,inlay,showcase}:Finishes){
  const box=art.box.bind(art)
  function guide(x:number,z:number,y:number,roof:number,alongX:boolean,front:Plate,back:Plate,width=2.76){
    const height=roof-y<2.5?.213:.43,h=Math.min(y+2.47,roof-height-.04)
    box(x,h,z,alongX?.12:width,height,alongX?width:.12,black)
    for(const d of [-1,1]){
      const u=d*width*.36
      box(alongX?x:x+u,h+height,alongX?z+u:z,.029,roof-h-height,.029,black)
      panel(alongX?x+d*.068:x,h+.016,alongX?z:z+d*.068,alongX?0:d*(width-.04),alongX?-d*(width-.04):0,height-.032,d===1?back:front)
    }
  }
  function cove(count:number,path:(step:number,drop:number,offset:number)=>Point){
    for(let i=0;i<count;i++){
      const p=(depth:number,d=0)=>path(i,depth,d),q=(depth:number,d=0)=>path(i+1,depth,d)
      art.quad(p(.142),q(.142),q(0),p(0),0xff9958,[.7,.7,1.37,1.37])
      art.quad(p(.142),q(.142),q(.142,.075),p(.142,.075),0xffc277)
      art.quad(p(.07),q(.07),q(.07,.46),p(.07,.46),0xff9556,[1.44,1.44,.75,.75])
    }
  }
  function display(a:number,b:number,v:number,side:number,y:number,top:number,across=false){
    const n=Math.ceil((b-a)/5.8),w=(b-a)/n
    for(let i=0;i<n;i++){
      const u=a+(i+.5)*w,front=v+.188*side
      showcase(across?front:u,y,across?u:front,across?0:side*w,across?-side*w:0,top-y,y===street?.175:.74)
    }
  }
  function threshold(x:number,z:number,y:number,side:number,half:number){
    const top=7.27,w=1.55
    box(x,y+2.39,z,.27,top-y-2.39,half*2,black)
    panel(x+side*.143,y+2.58,z,0,-side*3.3,.57,side>0?'toMetro':'south')
    panel(x-side*.143,y+2.62,z,0,side*3.34,.57,'street')
    box(x,y+2.38,z,.58,.047,3.15,0xfff4dc)
    box(x-side*.9,y+.004,z,1.77,.018,2*w,0x36393c)
    for(const d of [-1,1]){
      const outer=z+d*half,inner=z+d*w
      for(const v of [outer,inner,inner+d*.125]){
        box(x,y,v,.095,2.4,.084,metal)
        box(x,y+.13,v,.139,.23,.106,black)
      }
      box(x,y+1.16,(outer+inner)/2,.1,.041,half-w,metal)
      box(x,y+.88,inner,.156,.55,.09,black)
      box(x+side*.086,y+1.24,inner,.015,.065,.09,0x5be0cb)
      windows.quad([x,y,inner],[x,y,outer],[x,y+2.39,outer],[x,y+2.39,inner],glass)
    }
  }
  tiles(64,93,-21.5,-16.5,street)
  ceiling(64,93,-21.5,-16.5,7.27)
  for(const s of [-1,1])display(64,93,-19-2.5*s,s,street,7.27)
  threshold(93,-19,street,1,2.5)
  inlay(60.05,91,-19,street)
  for(const s of [-1,1]){
    cove(13,(i,h,d)=>{
      const r=2.37-d,angle=Math.min(Math.PI/2,i*Math.PI/24)
      if(i===13)return [93,7.27-h,-19+s*(4.08-r)]
      return [64-r*Math.cos(angle),7.27-h,-19+s*(4.08-r*Math.sin(angle))]
    })
  }
  guide(89,-19,street,7.27,true,'street','toMetro')
  guide(65,-19,street,7.27,true,'street','reverse',3.76)
  guide(61.5,-21.76,street,7.27,false,'leftStreet','leftWest')
  guide(61.5,-15.86,street,7.27,false,'rightEast','rightStreet')
  for(const [x,z,width,sign] of [[93,-19,28,1],[107,49,26,-1]]){
    box(x+sign*.17,6.85,z,1.24,.27,7.02,metal)
    box(x+sign*.69,6.824,z,.13,.044,6.62,0xffefe1)
    for(const d of [-1,1]){
      const u=z+d*3.25
      box(x+sign*.046,3.03,u,.125,3.87,1.42,black)
      panel(x+sign*.116,3.42,u,0,-sign*1.25,2.74,'gallery')
      box(x+sign*.118,6.24,u,.166,.057,1.25,pearl)
    }
    for(let i=-3;i<=3;i++)box(100,10.94,z+i*width/7,14,.18,.22,0x61656a)
  }

  const roof=10.4
  function link(a:number,b:number,l:number,r:number,top=roof){
    tiles(a,b,l,r,shops)
    ceiling(a,b,l,r,top)
  }
  link(23,30.29,-22.72,-9.24)
  link(23,30.29,-2.38,4)
  link(23,132,4,10,11.06)
  link(126,132,10,39,11.06)
  for(const [x,d] of [[23,1],[30.29,-1]]){
    display(-22.72,-9.24,x,d,shops,roof,true)
    display(-2.38,x===23?10:4,x,d,shops,roof,true)
  }
  for(const [a,b,v,d] of [[30.29,93,4,1],[23,93,10,-1],[107,132,4,1],[107,126,10,-1]])
    display(a,b,v,d,shops,11.06)
  for(const [x,d] of [[126,1],[132,-1]])display(x===126?10:4,39,x,d,shops,11.06,true)
  for(const v of [4,10]){
    windows.quad([93,shops,v],[107,shops,v],[107,11.06,v],[93,11.06,v],glass)
    for(let i=0;i<=7;i++)box(93+2*i,shops,v,.081,2.94,.104,black)
    for(const y of [8.14,9.12,10.8])box(100,y,v,14,.094,.105,metal)
  }
  for(const s of [-1,1])cove(64,(i,h,d)=>[23+109*i/64,11.06-h,7+s*(1.71+d+.473*Math.sin(i*Math.PI/14))])
  guide(26.68,-20.47,shops,roof,false,'to22','rightDlift',2.76)
  guide(26.68,-10.65,shops,roof,false,'toClift','toDlift',2.76)
  guide(26.68,.78,shops,roof,false,'to22','rightClift',2.76)
  guide(26.6,8.9,shops,11.06,false,'left22','toMetro')
  guide(130.85,7,shops,11.06,true,'right22','toMetro')
  guide(24.4,7,shops,11.06,true,'to22','rightMetro')
  guide(129,5.08,shops,11.06,false,'to22','leftMetro')
  inlay(26.65,129,7,shops)
  inlay(7,45,129,shops,true)
  for(const z of [41.5,45])inlay(124.1,129,z,shops)
  inlay(129,133.54,43,shops)
  for(const [x,y,z] of [[129,11.06,15],[129,11.06,35]])
    guide(x,z,shops,y,false,'to22','toMetro')
  for(const x of [32,59,89,109,123])guide(x,7,shops,11.06,true,'to22','toMetro')

  for(const [y,top] of [[southStreet,7.27],[shops,11.06],[upper,17.29]]){
    const low=y===southStreet,high=y===upper
    const left=low?107:110
    const a=low?43.52:40.02,b=high?42.98:46.48
    tiles(left,114,39,52,y)
    tiles(114,123.75,39,a,y)
    tiles(114,123.75,b,52,y)
    tiles(123.75,134.2,39,52,y)
    ceiling(left,114,39,52,top)
    ceiling(114,123.75,39,high?52:a,top)
    if(!high){
      ceiling(114,123.75,46.48,52,top)
      const nextFloor=low?shops:upper
      for(const x of [114,123.75]){
        box(x,top,43.25,.13,nextFloor-top,6.51,0x554d49)
        box(x,top+.036,43.25,.15,.057,6.51,pearl)
      }
      if(!low)ceiling(114,123.75,42.98,46.48,top)
    }
    ceiling(123.75,134.2,39,52,top)
    if(low){
      threshold(left,49,y,-1,3)
      display(39,46,107,1,y,top,true)
    }else display(39,52,110,1,y,top,true)
    display(left,134.2,52,-1,y,top)
    display(left,low?134.2:126,39,1,y,top)
    if(!low)box(133.1,y,39,2.2,top-y,.12,black)
    for(const [l,r] of [[39,42],[44,52]])display(l,r,134.2,-1,y,top,true)
    const face=134.2
    box(face,y+2.32,43,.115,top-y-2.32,2,black)
    for(const d of [-1,1]){
      const v=43+d*.93
      box(face-.08,y,v,.156,2.32,.154,metal)
      box(face-.163,y+.19,v,.039,2,.081,0x354148)
      box(face-.182,y+.92,v,.028,.456,.082,black)
      box(face-.198,y+1.23,v,.009,.071,.055,0x87cae0)
    }
    box(face-.175,y+2.325,43,.172,.03,1.86,pearl)
    for(const d of [.04,.09])box(face-d,y+.007,43,.018,.006,1.39,black)
    panel(134.13,y+2.39,43,0,1.62,.49,'liftA')
    for(let i=-5;i<=5;i++)box(133.81,y+.005,43+i*.108,.334,.012,.033,0xbb9764)
    for(const z of [40.02,42.98,43.52,46.48]){
      if(z<a||z>b)continue
      const base=z<43?shops:southStreet,h=z<43?upper:shops
      if(y===base)continue
      windows.quad([114,base,z],[123.75,base,z],[123.75,h+1.12,z],[114,h+1.12,z],glass)
      for(let j=0;j<=5;j++)box(114+j*1.95,base,z,.068,h+1.17-base,.071,black)
      for(const t of [base+.12,h+.06,h+1.11])box(118.875,t,z,9.75,.074,.076,metal)
    }
    if(low){
      inlay(left+1,129,49,y)
      inlay(43,49,129,y,true)
      inlay(129,133.54,43,y)
    }else if(high){
      inlay(35.6,43,129,y,true)
      inlay(129,133.54,43,y)
    }
  }
  guide(111,49,southStreet,7.27,true,'south','street')
  guide(128,36.1,upper,17.29,false,'toMetro','to22')
  guide(113.4,41.5,upper,17.29,true,'toMetro','left22')
  guide(111.9,44.4,upper,17.29,false,'left22','rightMetro')
  guide(132.46,43,upper,17.29,true,'liftA','right22',2.24)
  guide(124.7,41.5,shops,11.06,true,'toMetro','to22')
  guide(124.7,45,shops,11.06,true,'leftMetro','street')
  guide(129,48.32,upper,17.29,true,'left22','toMetro')

  for(const {x,z,side,bay,limit,inner} of stops){
    const north=side===1,front=north?'to21':'to22'
    const portal=north?-1.73:34.73
    const slab=(a:number,b:number,l:number,r:number)=>{
      const h=rampHeight(a-x),k=rampHeight(b-x)
      tile.quad([a,h,l],[b,k,l],[b,k,r],[a,h,r],0xd0c8b9,[.69,.67,.95,.93])
      for(const v of [l,r])art.quad([a,12.79,v],[b,12.79,v],[b,k,v],[a,h,v],0x655f59)
    }
    if(!north){
      tiles(126,132,35,39,upper)
      ceiling(126,132,35,39,17.29)
      for(const v of [126,132])display(35,39,v,v===126?1:-1,upper,17.29,true)
      for(const [a,b] of [[126,126.48],[129.52,132]])box((a+b)/2,upper,35,b-a,4,.09,black)
    }
    slab(x-1.52,x+1.52,north?inner:35,z)
    slab(x-1.6,x+1.6,z,limit)
    art.quad([x-1.6,12.79,z],[x-1.6,12.79,limit],[x-1.6,upper,limit],[x-1.6,upper,z],0x655f59)
    slab(x+1.6,x+10.4,z,limit)
    for(const d of [-1,1]){
      box(x+d*1.49,upper,portal,.13,4,.26,metal)
      box(x+d*1.38,upper,portal,.067,2.38,.14,black)
      box(x+d*1.343,upper+.74,portal,.063,.72,.28,metal)
    }
    box(x,upper+2.38,portal,3.04,1.63,.19,black)
    for(const d of [-1,1])panel(x,upper+2.5,portal+d*.104,d*2.88,0,.46,d===side?'toMetro':front)
    const pole=limit-side*.26,wall=z+side*.42
    const end=bay+7.92
    for(const u of [x-1.6,end]){
      const h=rampHeight(u-x),width=Math.abs(wall-pole)
      box(u,h,(wall+pole)/2,.088,.14,width,black)
      box(u,h+.96,(wall+pole)/2,.06,.05,width,metal)
      box(u,h,wall,.055,1,.057,metal)
      box(u,h,pole,.06,1.1,.066,metal)
      windows.quad([u,h+.13,wall],[u,h+.13,pole],[u,h+.96,pole],[u,h+.96,wall],glass)
    }
    const start=bay-6,finish=bay+3.1
    for(const [a,b] of [[x-1.6,start],[finish,end]]){
      for(let u=a;u<b;u+=4){
        const v=Math.min(u+4,b),h=rampHeight(u-x),k=rampHeight(v-x)
        if(u>x-1.6)box(u,h,pole,.06,1.1,.066,metal)
        for(const f of [.18,1.06])
          art.quad([u,h+f,pole],[v,k+f,pole],[v,k+f+.05,pole],[u,h+f+.05,pole],metal)
      }
    }
    box(start,sidewalk,pole,.06,1.1,.066,metal)
    for(const u of [start,finish])box(u,sidewalk+.76,pole,.092,.13,.096,0xf5c244)
    for(const u of [x+14,(x+bay)/2,bay-6])guide(u,(z+limit)/2,sidewalk,17.88,true,front,'toMetro')
    const stop=north?'bay21':'bay22'
    box(bay,sidewalk,wall,.09,3.14,.086,black)
    box(bay,sidewalk+2.24,wall+side*.88,.119,.73,2.11,black)
    for(const d of [-1,1])panel(bay+d*.064,sidewalk+2.27,wall+side*.88,0,-d*2.05,.67,stop)
    for(let i=0;i<16;i++){
      const u=bay-5.8+i*.56
      for(const t of [.21,.29])box(u,sidewalk+.006,pole-side*t,.51,.008,.036,0xeab643)
    }
    const seat=bay-2.13
    box(seat,sidewalk,wall,3.42,2.69,.16,black)
    panel(seat,sidewalk+1.33,wall+side*.091,side*3.24,0,1.06,north?'lines21':'lines22')
    box(seat,sidewalk+1.19,wall+side*.119,3.37,.063,.133,metal)
    box(seat,sidewalk+2.42,wall+side*.121,3.34,.038,.15,pearl)
    for(const d of [-1,1]){
      const u=seat+d*1.72
      box(u,sidewalk,wall+side*.36,.086,2.68,.054,metal)
      windows.quad([u,sidewalk+.12,wall],[u,sidewalk+.12,wall+side*.63],
        [u,sidewalk+2.68,wall+side*.63],[u,sidewalk+2.68,wall],glass)
      box(u,sidewalk+1.18,wall+side*.315,.056,.053,.63,pearl)
    }
    box(seat,sidewalk+2.68,wall+side*.58,3.55,.12,1.4,metal)
    box(seat,sidewalk+2.65,wall+side*1.13,3.35,.04,.088,pearl)
    for(let i=0;i<5;i++)box(seat,sidewalk+.45,wall+side*(.14+i*.091),3.12,.08,.08,oak)
    for(const d of [-1,1])box(seat+d*1.12,sidewalk,wall+side*.33,.079,.45,.32,black)
  }
}

export function transferFloor([x,y,z]:Point){
  if(Math.abs(y-street)<.18&&between(x,63.72,93.89)&&Math.abs(z+19)<(x>=92.63?1.26:2.08))return street
  if(Math.abs(y-shops)<.18){
    if(between(x,23.44,29.85)&&(between(z,-23,-8.71)||between(z,-2.8,9.55)))return shops
    if(between(x,29.7,131.54)&&between(z,4.46,9.55))return shops
    if(between(x,126.46,131.54)&&between(z,9.46,39.57))return shops
  }
  for(const {x:exit,z:wall,side,bay,limit,inner} of stops){
    if(Math.abs(x-exit)<1.07&&between((z-inner)*side,-.417,(wall-inner)*side+.33))return upper
    if(between(x,exit-1.34,bay+7.61)&&(z-wall)*side>.25&&(limit-z)*side>.55){
      if(between(x,bay-4.1,bay+.25)&&(z-wall)*side<1.17)return
      return rampHeight(x-exit)
    }
  }
  if(Math.abs(y-upper)<.18&&between(x,126.47,131.53)&&between(z,35.28,39.56))return upper
  for(const h of [upper,shops,southStreet]){
    if(Math.abs(y-h)>.18||z<39.44||z>51.56||x>134.2)continue
    if(h===southStreet&&between(x,106.1,107.46)&&Math.abs(z-49)<1.26)return h
    if(x<(h===southStreet?107.4:110.44))continue
    if(x>133.88&&Math.abs(z-43)>.37)return
    if(between(x,113.78,123.97)){
      if(h!==southStreet&&Math.abs(z-41.5)<1.73&&Math.abs(z-41.5)>1.16)return
      if(h!==upper&&Math.abs(z-45)<1.73&&Math.abs(z-45)>1.16)return
    }
    return h
  }
}
