import type {CanvasTexture,Group} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'
import {westPanels,type WestPanels} from './panels.js'

const zinc=0x657980,steel=0xc6cece,ink=0x1d3035
type Kit={batch:Batch;skin:WestPanels}
const sides=[-1,1]

// Local -z faces the street; x decreases to the right as a pedestrian walks in.
function vestibule({batch,skin}:Kit,x:number,z:number,y:number,n:number,w:number,top:number,brushed:boolean){
  const box=batch.box.bind(batch)
  const l=x-n*w/2,r=x+n*w/2
  // Through-view behind the threshold. Wrap the inner returns to the doors.
  skin.panel('glass',[r,y,z+.095],[l,y,z+.095],[l,top,z+.095],[r,top,z+.095],0xfffcf6,[.9,.86,1.12,.96],[0,1,.05,.79])
  box(x,top-.06,z-.044,w*n+.2,.11,.21,ink)
  for(const u of [l,r])box(u,y-.43,z-.04,.135,top-y+.42,.21,ink)
  for(let i=0;i<n;i++){
    const a=l+i*w,b=a+w,m=(a+b)*.5
    for(const t of [a+.03,b-.03]){
      box(t,y-.05,z-.04,.06,top-y,.137,brushed?0xb7b2ac:ink)
      if(brushed)skin.panel('steel',[t+.029,y,z-.11],[t-.029,y,z-.11],[t-.029,top-.055,z-.11],[t+.029,top-.055,z-.11])
    }
    const h=y+(brushed?.48:.24)
    box(m,y-.36,z-.043,w-.105,h-y+.36,.123,steel)
    skin.panel('steel',[b-.049,y,z-.106],[a+.049,y,z-.106],[a+.049,h,z-.106],[b-.049,h,z-.106],brushed?0xeee3dc:0xc2c8ce,undefined,[.08+i*.72/n,.08+(i+1)*.72/n,.015,.48])
    box(m,top-.143,z-.063,w-.11,.082,.08,steel)
    const u=i%2?a+.105:b-.105
    box(u,y+.94,z-.21,.032,.37,.036,steel)
    for(const h of [.94,1.27])box(u,y+h,z-.12,.039,.037,.19,steel)
    for(let i=0;i<5;i++)box(m+(i-2)*w*.15,y+1.4,z-.117,.032,.037,.01,0xefefed)
  }
  // Ribbed drain grate, not an above-ground box across the pedestrian path.
  for(let i=0;i<10;i++){
    const d=z-.15-i*.041
    batch.quad([l,y,d],[r,y,d],[r,y,d-.042],[l,y,d-.042],i%2?0x60605e:0x807d77)
  }
}

function timetable({batch,skin}:Kit,x:number,z:number,w:number){
  const h=w*.69
  batch.box(x,1.02,z,w+.087,h+.09,.112,0xa6acaa)
  skin.panel('map',[x+w/2,1.064,z-.058],[x-w/2,1.064,z-.058],[x-w/2,1.064+h,z-.058],[x+w/2,1.064+h,z-.058])
}

function harbour(kit:Kit,head:number,label:string){
  const {batch,skin}=kit,box=batch.box.bind(batch)
  // Recessed portico. A and B have separate world origins but the soffit and
  // the louvre band should read as one frontage from the opposite pavement.
  const extent=3.48,rise=head+.92
  for(let j=0;j<3;j++){
    const a=-.01-j*1.6,b=a-1.6
    const l=.54+.2*j,t=.69+.2*j
    for(const x of [-extent,0])
      skin.panel('tile',[x,.16+.026*a,a],[x+extent,.16+.026*a,a],[x+extent,.16+.026*b,b],[x,.16+.026*b,b],
        0xb9b8b6,[l,l,t,t])
  }
  box(0,-.44,-4.81,2*extent,.48,.019,0x888987)
  for(const side of sides){
    const x=side*extent
    batch.quad([x,-.4,-4.81],[x,.035,-4.81],[x,.16,-.01],[x,-.4,-.01],0x848786)
  }
  box(0,-.45,.14,extent*2,rise+.45,.055,0x302f2e)
  vestibule(kit,0,-.162,.166,6,1.038,2.52,true)
  const L=3.12
  for(let j=0;j<3;j++){
    const l=L-j*L*2/3,r=l-L*2/3
    skin.panel('glass',[l,3.04,-.141],[r,3.04,-.141],[r,3.97,-.141],[l,3.97,-.141],
      0xdfedf4,[.96,1.25,1.31,1.21],[j/3,(j+1)/3,.65,.95])
    box(l,3.04,-.155,.044,1,.066,steel)
    box((l+r)/2,4.01,-.14,l-r,.49,.073,0x363432)
    for(let i=0;i<7;i++)box((l+r)/2,4.04+i*.061,-.19,l-r-.05,.018,.036,0x666666)
  }
  for(const side of sides){
    const u=side*3.31
    box(u,-.54,-.003,.35,rise+.52,.392,0xaca9a3)
    for(let i=0;i<6;i++)box(u,.24+i*.79,-.205,.34,.012,.008,0x5d5a58)
    box(u,-.4,-.037,.361,.71,.385,zinc)
  }
  // Narrow Helsinki red and white legend *inside* the reveal.
  box(0,2.506,-.212,6.27,.55,.16,0x343434)
  skin.panel('blade',[L,2.53,-.296],[-L,2.53,-.296],[-L,3.035,-.296],[L,3.035,-.296])
  if(label==='A')box(2.59,head+.74,-2.81,.063,rise-head-.74,.069,ink)
  box(0,rise,-1.49,2*extent,.235,3.12,ink)
  for(let j=0;j<24;j++){
    const f=-.1-j*.123
    batch.quad([extent,rise-.009,f],[-extent,rise-.009,f],[-extent,rise-.009,f-.105],[extent,rise-.009,f-.105],0x484847,[.88,.8,.58,.67])
  }
  box(0,rise-.04,-3.04,2*extent,.29,.12,0x44484a)
  // Outer corner post, keeping the run from the pavement to either portal clear.
  const x=label==='A'?3.09:-3.09,z=-2.7
  for(let j=0;j<12;j++){
    const p=(i:number,y:number):Point=>[x+Math.cos(i*Math.PI/6)*.143,y,z+Math.sin(i*Math.PI/6)*.143]
    skin.panel('steel',p(j,0),p(j+1,0),p(j+1,rise),p(j,rise),0x6a6c72,undefined,[j/12,(j+1)/12,0,1])
  }
}

// The Itämerenkuja return is a secondary approach at roughly a right
// angle to the main frontage. The source confirms the return and letter;
// the unobtrusive frame is a fitted visual estimate, not the A facade again.
function harbourSide(kit:Kit){
  const {batch,skin}=kit,box=batch.box.bind(batch)
  const width=2.74
  for(const x of [-width/2,width/2]){
    box(x,-.45,.002,.171,3.54,.195,0x53595c)
    box(x,.04,-.601,.181,.113,1.18,0x747470)
  }
  vestibule(kit,0,.03,.046,2,1.22,2.38,true)
  box(0,2.414,-.024,width,.352,.136,0x354047)
  skin.panel('blade',[1.30,2.437,-.098],[-1.30,2.437,-.098],[-1.30,2.739,-.098],[1.30,2.739,-.098])
  box(0,2.879,-.147,width,.126,.59,0x48494a)
  // Fit the displaced dry threshold to the existing building with a
  // continuous stone return rather than leaving a freestanding kiosk.
  for(const x of [-width/2,width/2]){
    box(x,-.38,1.08,.22,3.2,2.14,0xaaa9a1)
    box(x,.02,1.08,.24,.31,2.14,0x686865)
  }
  const corner=-1.38,facade=-5.66,floor=-.37
  const p=(x:number,y:number,d=0):Point=>[x,y,.42+.14*(corner-x)+d]
  batch.quad(p(corner,floor),p(facade,floor),p(facade,3.03),p(corner,3.03),0xa4a09a)
  batch.quad(p(corner,3.01),p(facade,3.01),p(facade,3.20,.12),p(corner,3.20,.12),0x454947)
  for(let i=0;i<5;i++){
    const l=corner-(corner-facade)*i/5,r=corner-(corner-facade)*(i+1)/5
    skin.panel('tile',p(l,.04,-.006),p(r,.04,-.006),p(r,1.02,-.006),p(l,1.02,-.006),
      0xabaaa4,[.77,.76,.96,.93],[0,.6,.1,.76])
    skin.panel('glass',p(l,1.06,-.016),p(r,1.06,-.016),p(r,2.59,-.016),p(l,2.59,-.016),
      0xc3cfce,[.68,.64,.98,.92],[i/5,(i+1)/5,.12,.87])
    batch.quad(p(l,2.56,-.028),p(r,2.56,-.028),p(r,2.64,-.028),p(l,2.64,-.028),ink)
    box(l,1.01,.42+.14*(corner-l)-.03,.062,1.64,.079,ink)
  }
  box((corner+facade)/2,-.44,-.13,corner-facade,.411,.96,0x7d7a72)
  skin.panel('tile',[facade,-.028,-.599],[corner,-.028,-.599],p(corner,-.027),p(facade,-.027),
    0xbfbab0,[.72,.8,.82,.77],[0,1,.04,.3])
  box(0,-.441,-.46,width+.21,.478,.92,0x777876)
  for(let i=0;i<5;i++){
    const z=-.05-.159*i
    skin.panel('tile',[-1.43,.04,z],[1.43,.04,z],[1.43,.041,z-.158],[-1.43,.041,z-.158],
      0xbeb9b0,[.72,.8,.82,.77],[0,1,.04,.3])
  }
}

// A long shallow wing over the glazed flank of Sotkatie. The outer wall
// turns continuously round the room rather than meeting a flat shop window.
function sotkatie(kit:Kit){
  const {batch,skin}=kit,box=batch.box.bind(batch)
  const foot=(x:number)=>7.24-.027*(x+.72)**2
  const west=5.1,east=-7.19
  for(let i=0;i<28;i++){
    const a=east+(west-east)*i/28,b=east+(west-east)*(i+1)/28
    const p=(x:number,h:number,z:number):Point=>[x,foot(x)+h,z]
    const edge=(x:number)=>-4.58+.036*(x+2.89)**2
    batch.quad(p(a,.3,2),p(b,.3,2),p(b,.3,edge(b)),p(a,.3,edge(a)),zinc)
    batch.quad(p(a,0,2),p(b,0,2),p(b,0,edge(b)),p(a,0,edge(a)),0x4c4946,[.34,.4,.88,.92])
    batch.quad(p(a,0,edge(a)),p(b,0,edge(b)),p(b,.3,edge(b)),p(a,.3,edge(a)),0x404547,[.7,.72,1.29,1.34])
    batch.quad(p(a,.25,edge(a)-.018),p(b,.25,edge(b)-.018),p(b,.31,edge(b)-.018),p(a,.31,edge(a)-.018),0xaeb3b2)
    if(i%2===0)box(a,foot(a)-.22,(edge(a)+1.4)*.5,.135,.24,1.23-edge(a),0xd6cfc2)
  }
  // Corner return, gable, and recessed public door beside the brown stone wing.
  box(2.94,-.46,.18,2.86,foot(4.4)+.47,.68,0x624f49)
  for(let i=0;i<2;i++){
    const y=-.35+i*3.59
    skin.panel('slate',[4.4,y,-.178],[1.51,y,-.178],[1.51,i===1?foot(1.51):y+3.59,-.178],[4.4,i===1?foot(4.4):y+3.59,-.178])
  }
  for(let i=0;i<5;i++){
    const z=i*1.47
    skin.panel('glass',[4.38,-.3,z],[4.38,-.3,z+1.47],[4.38,4.68,z+1.47],[4.38,4.68,z],0xc6d8d9,undefined,[i/5,(i+1)/5,0,1])
    box(4.4,-.31,z,.054,5.08,.068,ink)
    box(4.4,4.48,z+.76,.36,.53,1.54,0xe7ded3)
  }
  box(1.48,-.4,-.25,.126,7.44,.17,zinc)
  vestibule(kit,.05,-.104,.075,2,1.35,2.52,true)
  timetable(kit,2.33,-.286,1.44)
  box(0,2.49,.045,2.99,4.7,.116,0x383334)
  skin.panel('blade',[1.46,2.54,-.068],[-1.46,2.54,-.068],[-1.46,2.89,-.068],[1.46,2.89,-.068])
  for(let i=0;i<54;i++){
    const y=2.92+i*.077
    box(0,y,-.056,2.98,.039,.087,0x594942)
  }
  const corner=(u:number):[number,number]=>[-1.42-.41*u-5.12*Math.max(0,(u-.32)/.68),-.01-3.57*Math.min(u/.34,1)+.68*Math.max(0,(u-.56)/.44)**2]
  for(let i=0;i<9;i++){
    const [x,z]=corner(i/9),[r,t]=corner((i+1)/9)
    const h=foot(x)-.27,k=foot(r)-.27
    skin.panel('glass',[x,-.34,z],[r,-.34,t],[r,k,t],[x,h,z],0xc6d4ce,[.68,.74,1.38,1.29],[i/9,(i+1)/9,0,1])
    box(x,-.37,z,.066,h+.47,.067,ink)
    for(const y of [.22,2.29,3.68])
      batch.quad([x+.02,y,z-.024],[r+.02,y,t-.024],[r+.02,y+.044,t-.024],[x+.02,y+.044,z-.024],0x2d3031)
    batch.quad([x,h-.085,z],[r,k-.085,t],[r,k+.29,t],[x,h+.29,z],ink)
  }
}

// A narrow illuminated lintel under a shallow glass windscreen, hung on
// tension rods. Not the freestanding orange station pylon used at interchanges.
function canopy({batch,skin}:Kit,x:number,y:number,z:number,w:number){
  const front=z-1.08,l=x+w/2,r=x-w/2,h=y+.41
  batch.box(x,y-.025,front,w+.052,.455,.12,ink)
  skin.panel('blade',[l,y,front-.062],[r,y,front-.062],[r,h,front-.062],[l,h,front-.062])
  // The down-facing red return is visible beneath the front edge of the glass.
  batch.quad([l,h+.019,front],[r,h+.019,front],[r,h+.019,z],[l,h+.019,z],0x8c9497,[.52,.62,1.3,1.24])
  skin.panel('blade',[l,h+.014,front],[r,h+.014,front],[r,h+.014,front+.349],[l,h+.014,front+.349],
    0xffdad4,[.95,.95,.18,.18],[0,1,.48,1])
  for(const sign of sides){
    const t=x+sign*(w/2-.16)
    batch.box(t,h+.009,z-.54,.045,.045,1.22,zinc)
    batch.quad([t-.017,h,front],[t+.017,h,front],[t+.017,h+.79,z],[t-.017,h+.79,z],steel)
    batch.box(t,h+.74,z,.113,.113,.083,zinc)
  }
}

function gylden(kit:Kit){
  const {batch,skin}=kit,box=batch.box.bind(batch)
  // Seen from Gyldénintie: high charcoal shoulder at the left of the door,
  // falling roof and glazed wall on the right. Paired steel shoes carry the
  // pale glulam piers, which taper toward the pavement.
  const rise=(x:number)=>5.74-.019*(x-2.67)**2
  for(let i=0;i<20;i++){
    const x=-8.37+.714*i,u=x+.714,y=rise(x),h=rise(u),z=-.741
    batch.quad([x,y,z],[u,h,z],[u,h,2.69],[x,y,2.69],0x475161)
    batch.quad([x,y-.21,z],[u,h-.21,z],[u,h-.21,2.69],[x,y-.21,2.69],0x464447)
    batch.quad([x,y-.21,z],[u,h-.21,z],[u,h,z],[x,y,z],0x535f70,[.76,.7,1.09,1.04])
    if(i>=15){
      const a=x+.04,b=u+.04
      batch.quad([a,-.54,-.54],[b,-.54,-.54],[u,h-.21,z],[x,y-.21,z],0x4c5664,[.63,.69,1.13,.97])
      batch.quad([a,-.54,-.55],[a+.018,-.54,-.55],[x+.018,y-.21,z-.01],[x,y-.21,z-.01],0x27343c)
      if(i===15)batch.quad([a,-.54,-.54],[a,-.54,.21],[x,y-.21,.21],[x,y-.21,z],0x26313a)
      continue
    }
    skin.panel('glass',[u,-.36,-.05],[x,-.36,-.05],[x,y-.21,-.05],[u,h-.21,-.05],0xe9e3ce,
      [.62,.73,1.48,1.31],[(14-i)/15,(15-i)/15,0,1])
    if(Math.abs(x)>1.38)box(x,-.46,-.076,.046,y+.23,.07,ink)
    box((x+u)/2,2.55,-.081,u-x,.054,.072,ink)
    if(i%4===2||i===0){
      const t=y-.22
      box(x,.92,-.27,.33,t-.91,.41,0xd4d0ca)
      for(const q of sides){
        const edge=x+.165*q
        batch.quad([x+.081*q,.65,-.48],[edge,.92,-.48],[edge,.92,-.26],[x+.081*q,.65,-.26],0x969493)
        const a=x+.057*q
        batch.quad([a-.017,-.29,-.56],[a+.017,-.29,-.56],[a+.017,.69,-.47],[a-.017,.69,-.47],steel)
        batch.quad([a,-.29,-.56],[a,-.29,-.43],[a,.69,-.34],[a,.69,-.47],zinc)
      }
      batch.quad([x-.165,.92,-.482],[x+.165,.92,-.482],[x+.08,.654,-.482],[x-.08,.654,-.482],0x666a6e)
      batch.quad([x+.164,.92,-.495],[x-.164,.92,-.495],[x-.164,t,-.495],[x+.164,t,-.495],0xc6c5c6,[.93,.85,.67,.56])
    }
  }
  box(0,-.34,-.51,6.75,.459,.97,0x948e88)
  for(let i=0;i<3;i++){
    const a=3.375-i*2.25,b=a-2.25
    skin.panel('tile',[a,-.41,-2.62],[b,-.41,-2.62],[b,.121,-.99],[a,.121,-.99],0xb8b6af)
  }
  vestibule(kit,0,-.267,.128,2,1.025,2.48,false)
  canopy(kit,0,2.52,-.379,3.55)
}

function lauttis(kit:Kit){
  const {batch,skin}=kit,box=batch.box.bind(batch)
  // Banked ground to the right already climbs a metre beside the doors in
  // the packed city. The drum plinth turns into it behind a sloping apron.
  const height=(x:number,z:number)=>Math.max(.057,.421+.084*z+.309*Math.max(0,-x+.53*z-.39))
  for(let i=0;i<9;i++){
    const a=-3.12+i*1.02,b=a+1.02
    const p=(x:number,z:number):Point=>[x,height(x,z),z]
    for(let j=0;j<6;j++){
      const u=-.75-j*.58,v=u-.58
      skin.panel('tile',p(a,u),p(b,u),p(b,v),p(a,v),0xd3cfc6,[.67+.05*j,.67+.05*j,.72+.05*j,.72+.05*j],[0,.5,0,.4])
    }
    batch.quad(p(a,-4.23),p(b,-4.23),[b,-.41,-4.23],[a,-.41,-4.23],zinc)
  }
  for(const x of [-3.12,6.06])batch.quad([x,-.41,-.75],[x,-.41,-4.23],[x,height(x,-4.23),-4.23],[x,height(x,-.75),-.75],zinc)
  // Set-back retail wing in a dark perforated screen, cut through by a
  // full-height vertical window. White housing projects above the vestibule.
  box(3.76,-.38,-.22,5.55,7.14,.71,ink)
  for(let j=0;j<3;j++){
    const a=-.11+j*2.21
    skin.panel('grid',[6.5,a,-.584],[1.08,a,-.584],[1.08,a+2.21,-.584],[6.5,a+2.21,-.584])
  }
  skin.panel('glass',[5.81,.1,-.595],[4.35,.1,-.595],[4.35,6.51,-.595],[5.81,6.51,-.595],0xf3dcb7)
  for(let i=0;i<8;i++)box(5.08,.46+i*.763,-.627,1.52,.045,.066,zinc)
  box(.36,6.31,-.1,10.05,.51,2.97,0xede8e0)
  box(0,3.48,-.43,4.97,2.83,.27,ink)
  for(let i=0;i<4;i++){
    const a=2.5-i*1.25,b=a-1.25
    skin.panel('glass',[a,3.53,-.61],[b,3.53,-.61],[b,6.31,-.61],[a,6.31,-.61],0xd4e3de,
      [1,1,1.32,1.45],[i/4,(i+1)/4,.25,.98])
    box(a,3.53,-.635,.041,2.77,.052,ink)
  }
  box(.41,-.38,-.52,4.143,4.03,.319,ink)
  skin.panel('glass',[-.825,-.41,-.687],[-1.64,-.41,-.687],[-1.64,3.61,-.687],[-.825,3.61,-.687],0xb4c9c1,undefined,[.82,1,0,1])
  box(2.94,3.62,-.914,.049,.048,.73,ink)
  box(.69,4.085,-.687,2.23,.559,.096,ink)
  skin.panel('board',[1.78,4.13,-.737],[-.4,4.13,-.737],[-.4,4.593,-.737],[1.78,4.593,-.737])
  box(3.73,-.24,-.71,5.65,1.04,.23,0x413f3d)
  // Recessed metal nosings and a rail on the raised mall edge of the forecourt.
  for(let i=0;i<4;i++){
    const z=-1.24-i*.71
    box(-2.87,height(-2.87,z)-.06,z,.063,1.023,.066,steel)
    if(i===3)continue
    for(const y of [.42,.97]){
      const u=height(-2.87,z)+y,t=height(-2.87,z-.71)+y
      batch.quad([-2.84,u,z],[-2.84,u-.041,z],[-2.84,t-.041,z-.71],[-2.84,t,z-.71],steel)
    }
  }
  vestibule(kit,.69,-.849,.413,2,1.48,2.78,false)
  canopy(kit,.69,2.8,-.81,3.46)
  timetable(kit,3.12,-.69,1.35)
  // Lauttis glazed rotunda. The sloped inner parapet and upper gallery are
  // behind the vertical fin line; the dark base follows the plaza slope.
  const curve=(u:number):[number,number]=>[-5.49+4.18*Math.cos(Math.PI*u),-.49-2.47*Math.sin(Math.PI*u)]
  for(let i=0;i<16;i++){
    const a=i/16,b=(i+1)/16
    const [x,z]=curve(a),[r,t]=curve(b)
    const h=1.12+Math.sin(a*Math.PI/2)*.61,k=1.12+Math.sin(b*Math.PI/2)*.61
    const s=6.11
    skin.panel('glass',[x,h,z],[r,k,t],[r,s,t],[x,s,z],0xc5e1cf,[.89,.9,1.16,1.25],[a,b,0,1])
    batch.quad([x,-.55,z],[r,-.55,t],[r,k,t],[x,h,z],0x60655f)
    const q=(u:number,y:number,r=.014):Point=>{
      const [x,z]=curve(u);return [x+r*Math.cos(Math.PI*u),y,z-r*Math.sin(Math.PI*u)]
    }
    // The light bell and sloping parapet read as silhouettes in the glass.
    const bell=(u:number,v:number)=>4.69+.87*Math.sqrt(Math.min(1,Math.abs(u-.5)*3))+v
    if(i>2&&i<13){
      const o=(i:number,h:number)=>q(i/16,h)
      batch.quad(o(i,bell(a,-.42)),o(i+1,bell(b,-.42)),o(i+1,bell(b,.03)),o(i,bell(a,.03)),0xc3d1c5,[.41,.4,.92,.99])
      batch.quad(o(i,bell(a,.03)),o(i+1,bell(b,.03)),o(i+1,bell(b,.075)),o(i,bell(a,.075)),0xfffce9)
      if(i===7||i===8)batch.quad(q(a,1.56),q(b,1.56),q(b,bell(b,-.42)),q(a,bell(a,-.42)),0x91aaa2,[.39,.49,.86,.89])
    }
    for(const y of [2.28,4.04,6.02])batch.quad(q(a,y,.027),q(b,y,.027),q(b,y+.065,.027),q(a,y+.065,.027),ink)
    if(i>=2&&i<=12){
      const y=4.16-.238*(i-2)
      batch.quad(q(a,y,.019),q(b,y-.238,.019),q(b,y+.27,.019),q(a,y+.508,.019),0x96a8a4,[.44,.5,.75,.9])
      batch.quad(q(a,y+.49,.02),q(b,y+.252,.02),q(b,y+.31,.02),q(a,y+.548,.02),0xfdf6d6)
    }
    box(x,-.49,z,.061,6.61,.061,ink)
    batch.quad([x,s-.03,z],[r,s-.03,t],[r,s,0],[x,s,0],zinc)
  }
}

export function westernPortal(site:Group,map:CanvasTexture,station:Station,label:string,head:number,high:boolean){
  const id=station.id
  const world=([x,y,z]:Point):Point=>[x,y-head,z-(id===RUOHOLAHTI&&label==='A'?.65:0)]
  const batch=new Batch(world),skin=westPanels(world,station,label,high,true)
  const kit={batch,skin}
  // Keep the small illuminated metro marker separate from the glazed wall
  // so only the transport symbol stays at full intensity after sunset.
  const markers=new Batch(world,map)
  let marker=false
  function cube(x:number,y:number,z:number,r=.35){
    marker=true
    batch.box(x,y,z,2*r,2*r,2*r,0xa61d0b)
    for(const sign of sides){
      const a=x+sign*(r+.005)
      markers.quad([a,y,z+sign*r],[a,y,z-sign*r],[a,y+2*r,z-sign*r],[a,y+2*r,z+sign*r],0xffffff,undefined,1,.8,.2)
    }
    const a=z-r-.006
    markers.quad([x+r,y,a],[x-r,y,a],[x-r,y+2*r,a],[x+r,y+2*r,a],0xffffff,undefined,1,.8,.2)
  }
  if(id===RUOHOLAHTI){
    if(label==='B')harbourSide(kit)
    else{harbour(kit,head,label);cube(2.59,head,-2.81,.37)}
  }
  if(id===KOIVUSAARI){
    sotkatie(kit)
    cube(-4.48,2.61,-3.78)
  }
  if(id===LAUTTASAARI){
    if(label==='A')gylden(kit)
    else{
      lauttis(kit)
      cube(2.94,3.47,-1.39)
    }
  }
  const release=batch.finish(site),disposeSkin=skin.finish(site)
  // Gyldénintie and the side door at Ruoholahti carry no illuminated cube.
  // Don't pin the unused emblem canvas or submit an empty mesh for them.
  if(!marker){
    map.dispose()
    return {site,map:undefined,dispose(){release();disposeSkin()}}
  }
  const disposeMarkers=markers.finish(site)
  return {site,map,dispose(){release();disposeSkin();disposeMarkers();map.dispose()}}
}
