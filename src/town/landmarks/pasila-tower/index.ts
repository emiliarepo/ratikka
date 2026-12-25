import {PASILA_DOORS} from '../tripla/stairs.js'
// Pasilansilta station coordinates in metres, N2000. All parts go into the
// existing Tripla batches. No external models, fonts or texture requests.
interface Atelier {
  wall(x:number,z:number,angle?:number):void
  panel(x:number,w:number,y:number,h:number,z:number,c:number,layer?:'window'|'lamp',low?:number,high?:number):void
  block(x:number,w:number,y:number,h:number,z:number,t:number,c:number,closed?:boolean):void
  bar(x:number,y:number,X:number,Y:number,w:number,z:number,c:number):void
}

export const nodeId='b881427'
const steel=0x343b43, bronze=0x533d33, copper=0x956650, cement=0xaaa79f
const orange=0xe57429, zinc=0xb6b8b2, safety=0xb53f31, dark=0x202935
const pi=Math.PI

function glazing(g:Atelier,width:number,count:number,base:number,rows:number,lap=0){
  // Panels cut away what they cover only along the axes. A turned wall ends its band
  // a little under the floor above, and its posts a little under the band.
  const step=width/count,head=base+rows*7.8-lap
  g.panel(0,width,base,head-lap,0,bronze)
  for(let i=0;i<count;i++){
    const x=(i+.5)*step-width/2
    g.block(x-step*.36,step*.28,base,head-lap,.22,.01,i%4===0?0x694839:bronze)
    g.panel(x-step*.23,.045,base,head-lap,.24,copper)
    for(let j=0;j<rows;j++){
      const y=base+j*7.8
      const shade=[0x65818e,0x82949c,0x597282,0x73919b][(i*7+j*3+Math.floor(i/4))%4]
      g.panel(x+.14*step,step*.67,y+.19,y+7.13,.052,shade,'window',.54,1.08)
      g.panel(x+.14*step,step*.69,y+3.83,y+3.94,.09,steel)
    }
  }
  for(let j=1;j<=rows;j++)g.block(0,width,base+7.8*j-.18,Math.min(head,base+7.8*j),.26,0,0x43332f)
}

function tower(g:Atelier){
  // The four surveyed corners form a rotated square, unlike the bridge wing.
  const x=-48.35,z=100.34,a=.755,half=18.94
  g.wall(x,z,a)
  g.block(0,37.82,14.95,23,18.91,-18.91,steel,true)
  g.block(0,15,93,126.6,8,-8,0x7d7772,true)
  for(let i=0;i<8;i++){
    const y=93.2+3.9*i
    g.block(0,38.1,y-.32,y,19.05,-19.05,0x524e4b,true)
  }
  g.block(0,38.55,120.4,128,19.28,-19.28,steel,true)
  for(let k=0;k<4;k++){
    const b=a+k*pi/2
    g.wall(x-half*Math.sin(b),z+half*Math.cos(b),b)
    // Shuttered service bays at the Veturitie base. Keep the raised rail
    // side opaque and the loading doors closed during construction.
    g.block(0,37.92,22.35,22.91,.37,-.18,cement,true)
    for(let i=-3;i<=3;i++){
      const u=i*5.25
      g.block(u,4.87,15.2,22.25,.04,-.15,i%2?0x657077:0x505c67)
      g.block(u-2.43,.34,15,22.36,.24,-.26,0x93908a)
      g.panel(u,4.44,17,21.56,.09,i%3?0x344452:0x293541)
      for(let j=0;j<7;j++)g.panel(u,4.43,18+j*.49,18.05+j*.49,.14,0x69757b)
      g.panel(u,2.1,21.78,21.91,.12,0xffd989,'lamp')
      g.panel(u,4.64,17.42,17.65,.18,0xdf9942)
    }
    glazing(g,37.9,13,23,9,.02)
    for(let i=-3;i<=3;i++){
      g.block(i*5.7,.58,93.15,121,-.98,-1.55,0xb38a70,true)
      g.block(i*5.7,.14,104.88,120.6,.24,.05,0xbb9266,true)
      g.panel(i*5.7,.09,120.42,128.05,.38,0x151d27)
    }
    for(let i=0;i<7;i++){
      const y=93.2+3.9*i
      g.panel(0,38.1,y,y+.19,.18,i<3?orange:safety)
      g.panel(0,38.1,y+.99,y+1.09,.18,0xd39858)
      for(let j=-5;j<=5;j++)g.panel(j*3.65,.08,y,y+1,.2,zinc)
      if(i>=3)for(let j=-9;j<=9;j++)g.panel(j*2,.09,y,y+3.72,-.63,0xbd8452)
      if(i===2||i===5)g.panel(k%2?-6:5,6,y,y+2.6,.28,0xca8625)
    }
    for(let j=-3;j<=3;j++)g.panel(j*5.4,5.29,120.49,127.93,.36,j%2?0x35343c:0x413d41)
    g.block(9,4,119.78,120.3,3.8,-.4,0xb88d58,true)
    for(const u of [7.1,10.9])g.block(u,.09,120.28,121.35,3.79,-.1,orange,true)
    g.panel(9,4,121.23,121.35,3.82,orange)
    if(k===1){
      // Exterior twin material lift and ties to the slab edges.
      for(const u of [-2,0,2])g.block(u,.19,16,115,2.1,.34,orange,true)
      for(let i=0;i<25;i++){
        const y=17+3.9*i
        g.panel(0,4.2,y,y+.18,2.13,zinc)
        g.bar(-2,y,2,y+3.9,.12,2.15,orange)
      }
      for(const u of [-1,1]){
        const y=u<0?51:79
        g.block(u,1.86,y,y+3.1,2.54,.4,orange,true)
        g.panel(u,1.54,y+.8,y+2.6,2.59,steel)
      }
    }
  }
}

function wing(g:Atelier){
  g.wall(-32,0)
  // Two abutments support the open span above the lower street.
  g.block(0,20,15,31.9,39,20.86,0x716f6d,true)
  g.block(0,19,15,32,89,80,steel,true)
  g.block(0,20.8,30.95,32,88,20.8,steel,true)
  g.block(0,20.8,32,55.4,87,20.8,dark,true)
  g.block(0,20.8,55.4,63.2,87,42,steel,true)
  for(const side of [-1,1]){
    g.wall(-32+side*10.51,53.8,-side*pi/2)
    glazing(g,66,23,32,3)
    const offset=-side*10.6
    g.panel(offset,44.8,55.4,63.2,0,0xb18167)
    for(let j=0;j<6;j++){
      const u=offset-22.4+j*44.8/6
      g.bar(u,j%2?63:55.5,u+44.8/6,j%2?55.5:63,.48,.22,steel)
    }
    for(const y of [55.5,62.9])g.block(offset,45,y,y+.34,.38,-.1,steel)
    for(let i=0;i<10;i++){
      const u=-side*(i*6.6-29.7)
      g.block(u,.44,29.9,31.8,.22,-20.4,steel,true)
      g.panel(u,2.7,30.28,30.41,.24,0xffdc9e,'lamp')
    }
    for(let j=0;j<4;j++)g.block(-side*(j*5-30),.51,16,31,-.27,-1.1,cement,true)
  }
  // The floor-five access is still a fenced site. Recess it beyond the
  // surveyed deck rim. Only the upper steelwork projects over the pavement.
  g.wall(-32,20.7,pi)
  g.block(0,20.9,38,55.5,4.5,-.05,0x44484c,true)
  for(let j=0;j<4;j++){
    const y=38+j*4.32
    g.block(0,21,y,y+.31,4.87,4.5,cement)
    g.panel(0,21,y+.34,y+.49,4.94,safety)
    g.panel(0,21,y+1.27,y+1.35,4.95,zinc)
    for(let i=-4;i<=4;i++)g.panel(i*2.52,.083,y+.34,y+1.27,4.96,zinc)
    for(const i of [-1,1])g.bar(0,y+.32,i*10.2,y+4.32,.37,4.74,0x70747a)
  }
  for(const i of [-10,-5,0,5,10])g.block(i,.36,38,55.7,5.04,4.52,steel,true)
  g.block(0,21,37.63,38,5.16,-.5,steel,true)
  for(let i=-5;i<=5;i++){
    const u=i*1.84
    g.panel(u,1.78,31,37.6,.17,i%3?0x345368:0x2a455b)
    g.block(u,.08,31,37.7,.32,.19,zinc)
    if(i%3===0)g.panel(u,1.51,37.2,37.34,.38,0xffddaa,'lamp')
  }
  g.block(0,9.5,34.81,35.14,1.15,.22,orange,true)
  for(let i=-2;i<=2;i++){
    g.panel(i*1.74,1.67,30.8,34.81,.42,i%2?0x59666e:0x46525c)
    g.panel(i*1.74,1.65,33.2,33.38,.46,orange)
    g.panel(i*1.74,.81,32,32.87,.48,0xe6e1d6)
    g.panel(i*1.74,.58,32.39,32.68,.5,0x1d6895)
  }
  for(const u of [-9.9,-6.8,6.8,9.9]){
    g.block(u,.29,30.7,37.7,.64,.34,steel,true)
    g.bar(u,35.42,u+1.2,37.65,.22,.71,zinc)
    g.block(u,.61,30.85,31.9,.85,.31,cement,true)
    for(let i=0;i<3;i++)g.panel(u,.41,31.9+i*.32,32.06+i*.32,.69,i%2?safety:orange)
  }
  for(const u of [-7,7]){
    g.block(u,4.91,31.65,33.78,.44,.2,0x375469,true)
    g.panel(u,4.73,33.44,33.53,.47,0xe6b057)
    for(let i=-2;i<=2;i++)g.panel(u+i*.81,.38,31.98,33.25,.48,0x507287)
  }
  // Close the stepped north end of the truss.
  g.wall(-32,41.9,pi)
  for(let i=-1;i<=1;i++)g.bar(i*6.8-3.4,55.5,i*6.8+3.4,63,.47,.12,zinc)
}

function crane(g:Atelier,x:number,z:number,top:number,angle:number){
  const paint=0xe2be85, start=16
  g.wall(x,z,angle)
  g.block(0,4,14,18,2,-2,cement,true)
  for(const u of [-1,1])for(const v of [-1,1])g.block(u,.21,start,top,v+.1,v-.1,paint,true)
  for(let k=0;k<4;k++){
    g.wall(x,z,angle+k*pi/2)
    for(let j=0;j<Math.ceil((top-start)/3);j++){
      const y=start+j*3
      g.bar(-1,y,1,Math.min(top,y+3),.141,1,paint)
      g.panel(0,2,y,y+.13,1,zinc)
    }
  }
  g.wall(x,z,angle)
  g.block(0,4,top-1,top+.5,1.8,-1.8,safety,true)
  g.block(-15,5,top-1.6,top+2.3,1.3,-1.3,cement,true)
  g.block(2,2,top-2,top+.54,2,-.4,zinc,true)
  g.panel(2,1.72,top-1.42,top+.31,2.04,0x23506a)
  for(const v of [-.88,.88]){
    for(const y of [top+.3,top+2.45])g.block(13,62,y,y+.23,v+.09,v-.09,safety,true)
    for(let i=0;i<31;i++)g.bar(i*2-18,top+(i%2?.4:2.5),i*2-16,top+(i%2?2.5:.4),.18,v,safety)
  }
  for(let i=-18;i<44;i+=4)g.block(i,.18,top+.2,top+.4,1,-1,safety,true)
  for(const u of [-17,43])g.panel(u,.41,top+2.69,top+3,.83,0xff5031,'lamp')
  for(const u of [35,35.5])g.panel(u,.051,top-17,top+.3,0,steel)
  g.block(35.25,.84,top-18,top-16.7,.4,-.4,orange,true)
}

export function construction(g:Atelier){
  tower(g)
  wing(g)
  crane(g,-65,83,140,-.36)
  crane(g,-47,27,83,-.96)
  g.wall(0,0)
}

type Pt=[number,number,number]
interface Plaza extends Atelier {
  face(color:number,a:Pt,b:Pt,c:Pt,d:Pt):void
  loft(rows:readonly (readonly [number,number,number,number,number?])[],color:number,n:number):void
}
type Rows=readonly (readonly number[])[]
const parked:[number,number,number,boolean][]=[
  [16,-38,0x353942,false],[22,-38,0xdedfdc,true],[25,-38,0x274358,false],
  [34,-38,0x616468,false],[37,-38,0xe1e0da,true],[19,-31.2,0x853535,false],
  [31,-31.2,0xc0c6c8,false],[40,-31.2,0x252b30,true]
]

// Match the first strip of the bridge sample, including its diagonal.
function forecourt(rows:Rows,u:number,v:number){
  const n=u-rows[0][0],i=Math.floor(n),f=n-i,a=rows[i],b=rows[i+1]
  const diagonal=a[27]*(1-f)+b[2]*f,row=v>diagonal?a:b
  return a[14]*(1-f)+b[15]*f+(v-diagonal)*(row[15]-row[14])/(row[2]-row[27])
}

export function plazaBlocks(u:number,v:number,y:number){
  if(y<30.7||y>35||u<9||u>44||v< -60||v> -27)return false
  if(u>=10&&u<=26&&v>=-58.4&&v<=-52.1)return true
  return parked.some(([x,z])=>Math.abs(u-x)<1.02&&Math.abs(v-z)<2.39)
}

function car(g:Plaza,x:number,z:number,y:number,color:number,taxi:boolean){
  g.wall(x,z,z< -35?0:pi)
  g.block(0,1.84,y+.21,y+.88,2.24,-2.24,color,true)
  g.block(0,1.65,y+1.39,y+1.47,.74,-1.45,color,true)
  for(const s of [-1,1]){
    const a=.9*s,b=.82*s
    g.face(0x243849,[a,y+.88,1.48],[a,y+.88,-1.86],[b,y+1.39,-1.45],[b,y+1.39,.74])
    g.face(0x35546a,[-.9,y+.88,s>0?1.48:-1.86],[.9,y+.88,s>0?1.48:-1.86],
      [.82,y+1.39,s>0?.74:-1.45],[-.82,y+1.39,s>0?.74:-1.45])
    g.panel(s*.66,.42,y+.58,y+.76,2.25,0xe4e3d6)
    g.panel(s*.66,.41,y+.52,y+.78,-2.25,safety)
    g.panel(0,.52,y+.34,y+.46,s*2.26,0xf2eee6)
    g.block(s*.94,.22,y+.9,y+1.03,.86,.61,color,true)
    g.panel(0,1.8,y+.23,y+.32,s*2.28,steel)
    g.wall(x,z,s*pi/2)
    g.block(0,.1,y+.86,y+1.42,.92,.79,dark,true)
    g.panel(0,4.11,y+.28,y+.36,.944,steel)
    for(const u of [-1.46,1.46]){
      for(let j=0;j<8;j++){
        const point=(k:number,r:number):Pt=>[u+Math.cos(k*pi/4)*r,y+.32+Math.sin(k*pi/4)*r,.95]
        const inside=(k:number):Pt=>[u+Math.cos(k*pi/4)*.35,y+.32+Math.sin(k*pi/4)*.35,.72]
        g.face(0x181b1e,point(j,.35),inside(j),inside(j+1),point(j+1,.35))
        g.face(0x191b21,point(j,.35),point(j+1,.35),point(j+1,.17),point(j,.17))
      }
      g.panel(u,.31,y+.16,y+.48,.947,zinc)
    }
    g.wall(x,z,z< -35?0:pi)
  }
  g.panel(0,.83,y+.49,y+.78,2.27,dark)
  if(taxi){
    g.block(0,.65,y+1.47,y+1.69,.06,-.2,0xffba24,true)
    for(let i=-2;i<=2;i++)g.panel(i*.09,.046,y+1.51,y+1.62,.075,dark)
  }
}

export function forecourtDetails(g:Plaza,rows:Rows){
  const y=(u:number,v:number)=>forecourt(rows,u,v)
  g.wall(0,0)
  function strip(x:number,z:number,w:number,d:number,c:number){
    const p=(u:number,v:number):Pt=>[u,y(u,v)+.023,v]
    g.face(c,p(x,z),p(x,z+d),p(x+w,z+d),p(x+w,z))
  }
  for(const u of PASILA_DOORS){
    // Clear approach from the cycleway to each door, inset granite runners.
    for(let j=0;j<19;j++){
      const v=-56+j*2
      for(const s of [-1,1])strip(u+s*2.1,v,.26,1.97,0x696f70)
      strip(u-.17,v,.34,1.95,0xdcc794)
    }
  }
  for(let i=0;i<10;i++)for(const v of [-40.62,-33.7])strip(14.5+i*3,v,.104,5,0xdcdad0)
  for(const [x,z,c,taxi] of parked)car(g,x,z,y(x,z),c,taxi)
  // Low black windbreak, timber rail, folded café umbrellas and counter.
  g.wall(18,-52.3)
  g.block(0,15.9,31.75,32.01,0,-6,0x756050,true)
  for(let i=-4;i<=4;i++){
    const u=i*1.74
    g.block(u,1.64,32,32.67,.11,-.15,steel,true)
    g.panel(u,1.58,32.67,33.13,.05,0x627a7d,'window')
    g.block(u,1.73,33.13,33.22,.13,-.1,copper,true)
    g.block(u-.84,.075,32,33.2,.15,-.12,dark,true)
  }
  for(const u of [-5,0,5]){
    g.block(u,.09,32,35.6,-2.93,-3.04,steel,true)
    g.block(u,2.4,32.75,32.84,-2.3,-3.7,0xb38a5b,true)
    for(const s of [-1,1])g.block(u+s*.85,.6,32,32.49,-1.46,-2.02,0x614738,true)
    g.loft([[u,34.4,-3,2.28],[u,34.55,-3,2.3],[u,35.43,-3,.12],[u,35.52,-3,0]],0xfaf2db,8)
  }
  g.wall(0,0)
}
