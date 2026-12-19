import {paint} from '../stations/finishes.js'
import {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,section,type Plan} from '../access/passage.js'
import {Batch,type Point} from '../stations/frame.js'

const upper=13.3,street=3.19
const banks=[{z:-3.86,edge:-5.47,side:1,letter:'D'},{z:-24.2,edge:-22.55,side:-1,letter:'C'}] as const
const half=1.48
const black=0x20272d,metal=0xa7b0b1,glass=0x80a6ae,white=0xf9f6ec
const within=(x:number,l:number,r:number)=>x>=l&&x<=r
const cabin=([x,y,z]:Point):Point=>[-z,y,x]
const grade=(v:number)=>3.741+.229*Math.max(0,Math.min(1,(-v-19)/5))

const plates=['ramp','entrance','window','deli','cafe','floor','directory','gallery','lifts','skone','stadi','b','cd','metro'] as const
type Plate=typeof plates[number]
function retail(c:CanvasRenderingContext2D){
  c.textBaseline='middle'
  const cream='#fff7e2',brown='#392a2d',night='#151822',gold='#ffb442'
  plates.forEach((plate,i)=>{
    const y=i*320
    function rect(x:number,h:number,w:number,d:number,t:string){
      c.fillStyle=t
      c.fillRect(x,y+h,w,d)
    }
    function text(s:string,x:number,h:number,style:string,w:number,t=cream){
      c.fillStyle=t
      c.font=style+' Arial'
      c.fillText(s,x,y+h,w)
    }
    rect(0,0,1024,320,night)
    if(plate==='window'||plate==='cafe'||plate==='deli'){
      const cafe=plate==='cafe',deli=plate==='deli'
      rect(0,61,1024,259,cafe?'#5e3931':deli?'#a16a49':'#4e585c')
      const bulbs=['#e59e61','#6a393a','#f7e7cf','#536364','#936c49','#c1ccad']
      for(let j=0;j<4;j++){
        for(let k=0;k<23;k++){
          const x=k*44+6,v=j*44+120,h=10+(k*31+j*19)%28
          rect(x,v-h,36,h,bulbs[(j*19+k*13+(deli?5:3))%6])
          rect(x+4,v-.7*h,28,.32*h,'#fcf3de87')
          rect(x,v-h,36,2,'#fce5cc86')
        }
        rect(0,j*44+120,1024,6,brown)
        rect(0,j*44+120,1024,2,cream)
      }
      rect(0,260,1024,60,brown)
      for(let j=0;j<7;j++)rect(j*147,263,143,53,cafe?'#b47754':deli?'#473735':'#b2a898')
      c.textAlign='center'
      text(cafe?'K A H V I L A':deli?'L O U N A S':'P A S S I K U V A T',512,32,'bold 53px',830,cafe?cream:deli?gold:'#8cf4e4')
      return
    }
    if(plate==='gallery'){
      rect(0,0,1024,320,'#e6dcc0')
      rect(0,210,1024,110,'#72b3bd')
      for(let j=0;j<27;j++){
        const h=12+(j*73)%118,x=j*40
        rect(x,210-h,42,h,['#9e5041','#d98349','#3b6b78','#f2d89c'][j%4])
        for(let k=1;k<h/10;k++)rect(x+5,205-k*10,27,5,'#162b40')
        rect(x,212,37,h*.78,'#183b5942')
      }
      rect(676,0,222,320,'#12263cef')
      for(const j of [0,1,2])rect(696,40+29*j,143-j*26,6,cream)
      c.textAlign='center'
      text('R E D I',788,268,'bold 42px',170,gold)
      return
    }
    if(plate==='directory'){
      rect(0,0,1024,320,'#292a30')
      c.textAlign='left'
      text('REDI',35,67,'bold 100px',290,gold)
      for(const [j,label] of ['3   Metro    /    Sköne    /    Stadi','2   Liikkeet    /    Shops','1   Hermannin rantatie'].entries()){
        rect(370,13+j*104,630,3,'#696b6b')
        text(label,382,60+j*104,'bold 46px',604)
      }
      return
    }
    c.textAlign='center'
    if(plate==='floor'){
      text('R E D I',512,174,'900 296px',932,gold)
      return
    }
    if(plate==='lifts'){
      text('↕   Hissi    Hiss',512,93,'bold 146px',912)
      text('1     Katutaso       3    Metro',512,245,'92px',910,gold)
      return
    }
    if(plate==='skone'||plate==='stadi'){
      text(plate==='skone'?'S K Ö N E':'S T A D I',512,98,'bold 152px',883)
      text(plate==='skone'?'C    Keskusta   /   Centrum':'D    Itään   /   Österut',512,246,'bold 105px',910,gold)
      return
    }
    if(plate==='b'||plate==='cd'||plate==='metro'){
      const mall=plate==='cd'
      rect(0,0,1024,320,cream)
      rect(0,0,103,320,'#0076be')
      c.save()
      c.scale(1,3)
      c.translate(0,-2*y/3)
      text(plate==='metro'?'→':'↑',53,46,'bold 93px',88)
      text(mall?'REDI   Sköne   /   Stadi':plate==='b'?'Hermannin rantatie':'Metroon    Till metron',569,53,'bold 74px',864,night)
      c.restore()
      return
    }
    c.save()
    c.scale(1,2)
    c.translate(0,-y/2)
    text(plate==='ramp'?'↓':'↑',67,80,'bold 128px',100)
    rect(430,22,121,116,'#d72c19')
    rect(566,22,115,116,'#0076be')
    text('M',490,86,'bold 105px',114)
    text('BUS',624,84,'bold 43px',103)
    text('Liikkeet   Shops',275,54,'bold 43px',260)
    text('2. krs / 2nd floor',275,108,'36px',260)
    text('Ulos   Exit',850,54,'bold 46px',297)
    text('Hermannin rantatie',850,109,'32px',291)
    c.restore()
  })
}

export function createRediRoutes(quality:'high'|'light'){
  const group=new Group(),art=new Batch(p=>p),windows=new Batch(p=>p)
  group.name='Kalasatama B · REDI Sköne C · Stadi D'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  const signs=concourseSigns(art,'Kalasatama','Fiskehamnen')
  const box=art.box.bind(art)
  const ramps=banks.map(({z})=>passage(section([38,z],[1,0],half),section([59,z],[1,0],half),
    upper,street,{lanes:[-1,1],skirt:'glass'}))
  const moving=passageEscalators(group,ramps,quality)
  const cars=banks.map(({z,letter})=>{
    const car=createLiftCar({cx:-z,cz:31.3,width:.92,depth:1,door:.61,levels:[upper,street],upperSide:1,
      travel:6,name:'REDI '+letter,cab:'Hissi · Hiss '+letter,hint:'REDI '+letter,
      destinations:['3  Metro '+letter,'1  Hermannin rantatie · Hermanstads strandväg']})
    car.group.rotation.y=Math.PI/2
    group.add(car.group)
    return car
  })
  const map=typeof document==='undefined'?undefined:paint(1024,320*plates.length,retail)
  const panels=new Batch(p=>p,map)
  function panel(x:number,y:number,z:number,dx:number,dz:number,h:number,plate:Plate){
    const p=(s:number,t:number):Point=>[x+s*dx,y+t*h,z+s*dz]
    const n=plates.length
    panels.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.12,1.12,1.22,1.22],1,.996/n,1-(plates.indexOf(plate)+.998)/n)
  }
  function inlay(a:number,b:number,z:number,y:number,swing:number){
    const v=(t:number)=>z+swing*Math.sin(t*Math.PI*2)
    const n=Math.ceil((b-a)*6)
    for(let i=0;i<n;i++){
      const u=a+i*(b-a)/n,w=u+(b-a)/n,f=v(i/n),g=v((i+1)/n)
      art.quad([u,y+.005,f],[w,y+.005,g],[w,y+.005,g+.031],[u,y+.005,f+.031],i%3===0?0xcbd1d2:0x736d67)
    }
  }
  function tiles(a:number,b:number,l:number,r:number,y:number){
    const nx=Math.ceil((b-a)/.81),nz=Math.ceil((r-l)/.376),w=(b-a)/nx,d=(r-l)/nz
    box((a+b)/2,y-.13,(l+r)/2,b-a,.125,r-l,0x787777)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const x=a+i*w,z=l+j*d,c=(i*17+j*31)%5
      art.quad([x,y,z],[x+w-.007,y,z],[x+w-.007,y,z+d-.007],[x,y,z+d-.007],0xbdb9b2+c*0x030303,
        [j?.97:.56,j?.96:.64,j===nz-1?.49:.97,j===nz-1?.54:1])
    }
  }
  function ceiling(a:number,b:number,l:number,r:number,y:number){
    const n=Math.ceil((b-a)/4),w=(b-a)/n
    box((a+b)/2,y,(l+r)/2,b-a,.16,r-l,0xaeaead)
    for(let i=0;i<n;i++){
      const x=a+i*w,p=i%2?l+.28:r-.28,q=l+r-p
      const d=(l+r)/2
      box(x,y-.025,d,.028,.027,r-l,metal)
      if(a>0){
        art.quad([x,y-.024,l],[x+w,y-.024,l],[x+w,y-.024,d],[x,y-.024,d],
          [0x434a50,0x57595c,0x959893,0x7d7774])
        art.quad([x,y-.032,q],[x+w,y-.032,p],[x+w,y-.032,p+.059],[x,y-.032,q+.059],white,[2,2,2,2])
        for(const v of [l+.104,r-.104])box(x+w/2,y-.044,v,w,.037,.072,black)
      }
      art.quad([x,y-.05,p],[x+w,y-.05,q],[x+w,y-.05,q+.105],[x,y-.05,p+.105],white,[2,2,2,2])
    }
  }
  function screen(a:number,b:number,z:number,y:number,h:number){
    const n=Math.ceil((b-a)/1.45),w=(b-a)/n
    windows.quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],glass)
    for(let i=0;i<=n;i++)box(a+i*w,y,z,.067,h,.116,black)
    for(const dy of [.04,1.08,h-.09])box((a+b)/2,y+dy,z,b-a,.075,.117,metal)
  }
  signs.entrance({point:[-33.2,3.97,-24],outward:0,halfWidth:1.28},'B')
  signs.entrance({point:[20,street,-8.63],outward:-Math.PI/2,halfWidth:1.37},'C/D')
  for(const [a,b,l,r] of [[-34.87,-31.53,-24.12,-18.95],[-34.87,-28.44,-18.95,-15.75]]){
    art.quad([a,grade(l),l],[b,grade(l),l],[b,grade(r),r],[a,grade(r),r],0xb5b0a7)
    ceiling(a,b,l,r,7.19)
  }
  box(-34.9,3.72,-19.88,.08,3.47,8.25,0x856157)
  box(-31.49,3.72,-21.48,.08,3.47,5.08,0x856157)
  box(-31.64,3.72,-15.72,6.45,3.47,.08,0x875b51)
  box(-29.97,3.72,-18.99,3.1,3.47,.08,0x885f56)
  signs.hanging([-30,-17.35],[1,0],3.741,2.48,'platform',['B','Hermannin rantatie','Hermanstads strandväg','↑'],3.45)
  for(let i=0;i<22;i++){
    const z=-24+i*.37
    art.quad([-34.83,grade(z)+.004,z],[-31.55,grade(z)+.004,z],
      [-31.55,grade(z+.009)+.004,z+.009],[-34.83,grade(z+.009)+.004,z+.009],0x827967)
  }
  for(const z of [-17.2,-19.8,-22.3]){
    for(const x of [-34.81,-31.58]){
      if(z===-17.2&&x> -32)continue
      box(x,3.8,z,.055,3.35,.116,metal)
      box(x,6.61,z,.123,.064,2.38,white)
      box(x,3.85,z,.073,.22,2.42,black)
    }
  }
  box(-33.15,4.46,-15.796,2.38,1.77,.08,black)
  panel(-33.15,4.51,-15.842,-2.27,0,1.67,'gallery')
  box(-33.2,6.31,-17.35,2.47,.43,.09,black)
  panel(-33.2,6.34,-17.406,-2.39,0,.369,'metro')
  for(const sign of [-1,1]){
    box(-33.2+sign*1.52,3.93,-23.9,.45,2.62,.084,black)
    box(-33.2+sign*1.08,3.96,-23.81,.128,2.53,.125,metal)
    box(-33.2+sign*1.11,4.64,-23.7,.04,.63,.048,white)
    box(-33.2+sign*.5,3.978,-23.69,.955,.008,.62,0x444545)
  }
  for(const [x,z,width] of [[19.71,-8.63,2.73],[-33.2,-24.29,2.45]]){
    const y=x>0?street:3.97
    const a=x>0?0:-width,b=x>0?width:0
    panel(x,y+2.43,z,a,b,.217,x>0?'cd':'b')
  }
  for(const sign of [-1,1]){
    const z=-8.63+sign*2.08
    box(20.3,street,z,.09,4.13,1.41,black)
    panel(20.248,street+.55,z,0,1.23,1.62,'gallery')
    box(20.55,street,z,.08,.28,1.45,metal)
    box(20.55,street+2.28,z,.08,.045,1.45,white)
    box(20.55,street+.018,-8.63+sign*.617,1.09,.009,1.18,0x484441)
    box(21.54,street+.007,-8.63+sign*.6,.68,.007,1.19,0x383c3e)
  }
  for(const z of [-9.48,-7.78])inlay(22.02,59.7,z,street,.54)
  for(const x of [42,58]){
    box(x,street+3.16,-8.63,.18,.46,3.4,black)
    panel(x-.1,street+3.174,-8.63,0,3.36,.436,'entrance')
    panel(x+.1,street+3.174,-8.63,0,-3.36,.436,'directory')
    for(const z of [-9.8,-7.46])box(x,street+3.62,z,.041,.46,.041,metal)
  }
  for(const z of [-12.85,-19.12,-6.9]){
    const x=z> -11?63.88:30.17
    box(x,street+.52,z,.17,2.45,2.84,black)
    panel(x-.091,street+.57,z,0,2.73,2.35,'gallery')
    box(x,street+3,z,.21,.057,2.86,white)
  }
  panel(23.073,street+1.14,-12.94,0,-2.77,1.24,'directory')
  for(const z of [-2.26,-28.21])box(61.5,street+4.08,z,5,10,.08,0x826f65)
  for(const [x,w] of [[26.64,7.28],[61.5,5]]){
    for(const z of [-3.86,-24.2])box(x,street+4.08,z,w,.16,3.68,0x737a7d)
  }
  tiles(20,23,-11.3,-5.96,street)
  tiles(23,30.29,-28.2,-2.27,street)
  tiles(30.29,59,-11.3,-5.96,street)
  tiles(30.29,59,-28.2,-26,street)
  tiles(59,64,-28.2,-2.27,street)
  for(const [l,r] of [[-11.3,-5.96],[-28.2,-26]]){
    ceiling(l===-11.3?20:23,64,l,r,7.27)
    for(const z of [l,r]){
      const s=z===l?-1:1,depth=l===-11.3&&s<0?.68:.18
      windows.quad([30.3,street,z],[59,street,z],[59,street+4.08,z],[30.3,street+4.08,z],0x75889a)
      for(let i=0;i<8;i++){
        const x=32.09375+i*3.5875
        const pane=(i+(s>0?1:0))%4
        const shop=(['window','cafe','gallery','deli'] as const)[pane]
        box(x,street,z+s*(depth+.032),3.59,4.06,.049,black)
        panel(x,street+.21,z+s*depth,-s*3.51,0,3.27,shop)
        box(x,street,z,3.5875,.20,.13,black)
        box(x,street+3.56,z,3.59,.48,.12,black)
        box(x,street+3.50,z,3.4,.046,.16,white)
        box(x-1.79,street,z,.118,4.07,.116,black)
        for(const d of [-1,1])box(x+d*1.12,street,z,.04,3.55,.061,metal)
        if(shop==='gallery')continue
        box(x,street+.65,z+s*.068,3.38,.16,.13,0x875b38)
        for(let j=0;j<6;j++){
          const w=.12+(j*19+i)%4*.04
          box(x-1.32+j*.52,street+.81,z+s*.098,w,.39-j%3*.081,.12,j%3===1?0xf9eed6:j%2?0xa46243:0x5d858a)
        }
        if(l===-11.3&&i%2===0){
          box(x-1.63,street+2.76,z-s*.344,.08,.56,.63,black)
          for(const d of [-1,1])panel(x-1.63+d*.046,street+2.79,z-s*.344,0,-d*.61,.5,'floor')
        }
      }
    }
  }
  for(const x of [23,59]){
    ceiling(x,x===23?30.29:64,-26,-11.3,7.27)
    const outside=x===23?23:64,inside=x===23?30.29:59
    if(x===23)box(outside,street,-19.75,.11,4.08,16.9,0x827875)
    box(inside,street,-17.01,.11,4.08,11.42,0x827875)
    for(let i=0;i<8;i++){
      const u=outside+(x===23?.11:-.11)
      box(u,street+.14,-12.33-i*1.82,.095,3.8,1.79,i%2?0xa38d72:0xaa9279)
      box(u,street+3.46,-12.33-i*1.82,.15,.043,1.63,white)
    }
  }
  box(64,street,-15.22,.13,4.08,25.96,0x826f65)
  box(23,street,-4.115,.1,4.08,3.69,metal)
  box(21.5,street,-5.96,3,4.08,.11,black)
  box(21.5,street,-11.3,3,4.08,.11,black)
  ceiling(23,30.29,-5.96,-2.27,7.27)
  ceiling(59,64,-5.96,-2.27,7.27)
  for(const z of [-2.26,-28.21])box(43.5,street,z,41,4.08,.073,0x8e8380)
  signs.hanging([24,-8.63],[1,0],street,3.65,['D','Stadi · Itään','Stadi · Österut','→'],['C/D','Hermannin rantatie','Hermanstads strandväg','↑'],4.08)
  signs.hanging([26,-12.4],[0,-1],street,3.55,['C','Keskusta','Centrum','↑'],['C/D','Ulos','Utgång','↑'],4.08)
  signs.hanging([57,-8.63],[1,0],street,3.62,['D','Itään','Österut','→'],['C/D','Ulos','Utgång','↑'],4.08)
  signs.hanging([57,-27.1],[1,0],street,2.1,['C','Keskusta','Centrum','→'],['C/D','Ulos','Utgång','↑'],4.08)
  for(const {z,side,edge,letter} of banks){
    const l=z-half,r=z+half
    tiles(32.3,38,l,r,upper)
    ceiling(30.29,59,l,r,17.29)
    const inner=z-side*half
    for(const x of [30.29,59]){
      for(const d of [-1,1])box(x,street,z+d*1.28,.135,4.08,.395,0x686563)
    }
    const backdrop=z+side*(half+.26)
    box(44.65,street,backdrop,28.7,14.12,.08,0x30414a)
    for(let i=0;i<14;i++){
      const x=31.315+i*2.05
      for(const y of [4.1,8.8,13.4])box(x,y,backdrop-side*.07,1.95,3.59,.061,
        [0x6a8b8b,0x89a6a7,0x486573,0x95afb2][i%4])
      box(x,16.18,backdrop-side*.11,1.71,.046,.054,white)
    }
    {
      const x=36.84
      box(x,upper,z+side*1.16,.41,.8,.42,black)
      box(x,upper+.8,z+side*1.16,.44,.037,.44,metal)
      box(x,upper+.838,z+side*1.16,.31,.012,.22,0x0c1217)
    }
    box(33.05,upper,z+side*1.35,.93,2.25,.13,black)
    signs.face([33.05,z+side*1.28],[0,side],upper+1.93,.89,.147,'tickets')
    for(let i=0;i<8;i++){
      const y=upper+.4+i*.18
      box(33.05,y,z+side*1.275,.8,.168,.025,i===7?0x0278b2:0xe9eff0)
      for(let j=0;j<3;j++)box(32.76+j*.24,y+.095,z+side*1.257,.16,.022,.018,0x335570)
    }
    box(35,upper+2.86,z,3.03,.4,.105,black)
    panel(35,upper+2.883,z-side*.061,-side*2.96,0,.344,side>0?'stadi':'skone')
    signs.face([35,z+side*.06],[0,-side],upper+2.885,2.95,.34,'name')
    for(const x of [33.8,36.2])box(x,upper+3.26,z,.027,.73,.027,black)
    for(const x of [33.42,36.58]){
      windows.quad([x,upper,inner],[x+(35-x)*.15,upper,inner],[x+(35-x)*.15,upper+2.36,inner],[x,upper+2.36,inner],glass)
      box(x+(35-x)*.15,upper,inner,.047,2.36,.092,metal)
      box(x,upper,inner,.097,2.38,.155,metal)
      box(x,upper+.92,inner+side*.215,.05,.05,.36,metal)
    }
    for(const x of [33.57,36.43]){
      box(x,upper+.08,inner,.22,.141,.15,metal)
      box(x,upper+1.36,inner,.08,.08,.11,x<35?0xc84338:0x43996d)
    }
    for(const x of [34.35,35.65]){
      box(x,upper+.008,inner+side*.4,1.17,.012,.728,0x383c3e)
      box(x,upper+.012,inner+side*.79,1.2,.009,.054,0xf5bd4a)
    }
    for(const [a,b] of [[32.3,33.42],[36.58,38]]){
      screen(a,b,inner,upper,3.99)
      box((a+b)/2,upper,inner,b-a,.16,.13,metal)
    }
    const p=Math.min(edge-side*1.6,inner),q=Math.max(edge-side*1.6,inner)
    box(35,upper-.132,(p+q)/2,3.16,.128,q-p,0xb9b8af)
    box(35,upper+2.36,inner,3.2,.39,.18,black)
    signs.face([35,inner+side*.1],[0,-side],upper+2.39,3.08,.333,{letter,fascia:true})
    signs.face([35,inner-side*.1],[0,side],upper+2.39,3.08,.333,[letter,'REDI',side>0?'Stadi':'Sköne','↑'])
    const end=side>0?-4.04:-24.2
    box(48.5,street+.02,inner-side*.067,21,7.19,.053,0x303e48)
    for(const y of [street+4.16,street+6.84]){
      box(48.5,y,inner-side*.031,21,.14,.05,metal)
      for(let j=0;j<7;j++){
        const x=39.48+j*3
        box(x,y+.12,inner-side*.049,2.77,.075,.062,white)
      }
    }
    for(const y of [street+.47,street+1.26,street+3.46])
      box(48.5,y,inner-side*.033,21,.072,.052,metal)
    for(let j=0;j<7;j++){
      const x=39.5+3*j
      box(x,street+.095,inner-side*.031,.086,3.84,.045,black)
      box(x,street+3.39,inner-side*.03,2.76,.054,.041,white)
    }
    box(63.842,street+3.08,end,.178,10.94,3.81,0x38434a)
    for(const y of [6.9,10.9,14.9]){
      panel(63.742,y,end,0,3.62,2.21,y===6.9?'gallery':y===10.9?'directory':'floor')
      box(63.672,y-.18,end,.167,.118,3.64,white)
    }
    for(const y of [7.6,10.7,14.2]){
      box(59.3,y,z,.42,.28,3.06,black)
      box(59.27,y+.28,z,.12,.08,2.97,metal)
      box(59.15,y-.046,z,.087,.04,2.8,white)
    }
    for(const [x,y,s] of [[30.3,street,-1],[32.3,upper,1]]){
      const throat=x+s*.15
      box(x,y+2.73,z,.118,1.253,2.91,0x343b3e)
      for(const t of [-1,1]){
        box(x,y,z+t*1.219,.179,2.735,.41,0x565652)
        for(let j=0;j<6;j++)box(throat,y,z+t*(1.042+j*.066),.025,2.728,.035,0x9b7759)
      }
      panel(throat,y+2.322,z,0,-s*1.24,.39,'lifts')
      panel(throat,y+2.92,z,0,-s*2.4,.649,side>0?'stadi':'skone')
      for(let j=-5;j<=5;j++)box(x+s*.51,y+.007,z+j*.106,.35,.007,.031,0xc0ad7b)
    }
    const header=37.57
    box(header,upper+2.47,z,.148,.443,2.81,black)
    panel(header-.081,upper+2.49,z,0,2.736,.401,'ramp')
    signs.face([header+.082,z],[-1,0],upper+2.49,2.74,.4,{letter,fascia:true})
    for(const dz of [-1,1])box(header,upper+2.91,z+dz,.032,1.08,.032,black)
    for(const dz of [-1.34,1.34]){
      box(37.8,upper,z+dz,.059,.91,.064,metal)
      box(37.8,upper+.91,z+dz,.092,.084,.093,dz>0?0xe04834:0x60dbb2)
    }
    signs.hanging([60.23,z],[-1,0],street,2.49,[letter,side>0?'Itään':'Keskusta',side>0?'Österut':'Centrum','↑'],['C/D','Ulos','Utgång',side>0?'←':'→'],4.08)
    for(const x of [33.66,36.34]){
      box(x,upper,inner+side*.24,.12,.94,.13,metal)
      box(x,upper+.87,inner+side*.24,.21,.32,.165,black)
      box(x,upper+1,inner+side*.33,.164,.135,.023,0x1386bc)
      box(x,upper+.9,inner+side*.33,.095,.052,.025,0x9deea7)
    }
    box(37.32,upper+.006,z,1.07,.009,1.95,0x424443)
    for(const offset of [-1.12,1.12])inlay(32.3,37.87,z+offset,upper,.184)
    for(const v of [l,r]){
      screen(38,59,v,street,14.1)
      for(let i=1;i<=4;i++)box(48.5,street+i*2.85,v,21,.11,.14,metal)
    }
    screen(30.29,38,z+side*half,upper,3.99)
  }
  const frees=[art.finish(group),windows.finish(group,.22),signs.finish(group),panels.finish(group),()=>map?.dispose()]
  function floor(p:Point){
    const [x,y,z]=p
    if(x<0){
      if(within(x,-34.68,-31.72)&&within(z,-24.92,-17.2)&&
        (z> -23.8||Math.abs(x+33.2)<1.056)||within(x,-34.68,-28.19)&&within(z,-18.75,-15.95))return grade(z)
      return
    }
    const local=cabin(p)
    for(const car of cars){
      const h=car.contact.floor(local,local[0],local[2])
      if(h!==undefined)return h
    }
    const at:Plan=[x,z]
    for(const ramp of ramps)if(inPassage(ramp,at))return passageFloor(ramp,at)
    if(Math.abs(y-upper)<.18){
      for(const {z:v,side,edge} of banks){
        if(Math.abs(x-35)<1.08&&within((z-edge)*side,-1.62,1.28))return upper
        if(within(x,32.3,38)&&Math.abs(v-z)<half-.21){
          if((z-v)*side>.71&&[33.16,36.84].some(u=>Math.abs(x-u)<.42))return
          if((z-v)*side< -.8&&Math.abs(x-35)>1.08)return
          return upper
        }
      }
    }
    if(Math.abs(y-street)>.18)return
    if(within(x,19.1,23.5)&&Math.abs(z+8.63)<(x<20.25?1.14:2.41))return street
    if(within(z,-27.97,-2.51)&&(within(x,23.21,30.05)||within(x,59,63.77)))return street
    if(within(x,29.9,59)&&(within(z,-11.06,-6.18)||within(z,-27.97,-26.23)))return street
    if(within(x,29.9,30.3)&&banks.some(b=>Math.abs(z-b.z)<.37))return street
  }
  return {group,floor,
    blocked:(p:Point,q:Point)=>cars.some(c=>c.contact.obstructed(cabin(p),cabin(q))),
    carrying(p:Point){
      const at:Plan=[p[0],p[2]],ramp=ramps.find(r=>inPassage(r,at))
      if(!ramp)return
      const d=passageCarry(ramp,at)
      if(!d)return
      const a=-group.rotation.y
      return {x:d.x*Math.cos(a),z:d.x*Math.sin(a)}
    },
    advance(p:Point,dt:number){
      const heights=cars.map(c=>c.contact.advanceSupport?.(cabin(p),dt))
      return heights.find(h=>h!==undefined)
    },
    interaction:(p:Point,apply?:boolean)=>cars.map(c=>c.contact.interaction?.(cabin(p),apply)).find(Boolean),
    canSave:(p:Point)=>cars.every(c=>c.contact.canSave?.(cabin(p))),
    update:(clock:number)=>moving.update(clock),
    dispose(){moving.dispose();for(const car of cars)car.dispose();for(const f of frees)f();group.removeFromParent()},
  }
}
