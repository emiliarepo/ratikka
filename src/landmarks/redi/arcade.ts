import type {Kit,Wall} from './detail.js'
import type {Plan} from './passages.js'

export type Facet=(wall:Wall,poly:Plan[],out:number,colour:number)=>void

const ink=0x202c31, frame=0x43575d, zinc=0x97a4a4, rust=0x7e4332, cream=0xe0dcd2
const gold=0xffdb97, amber=0xff972b

// Faceted lettering on dark stand-offs. Coordinates in a unit square per letter.
const folds=[
  [[[0,0],[0,.78],[.22,1],[.42,.5],[.42,0]],[[.22,1],[.76,1],[1,.62],[.68,.37]],[[.42,.5],[.68,.37],[1,0],[.58,0]]],
  [[[0,0],[0,1],[.32,.62],[.32,.24]],[[0,1],[.91,1],[1,.64],[.32,.64]],[[.32,.64],[.78,.64],[.69,.34],[.32,.24]],[[0,0],[.32,.24],[.92,.34],[1,0]]],
  [[[0,0],[0,1],[.32,.35]],[[0,1],[.68,1],[1,.57],[.32,.35]],[[0,0],[.32,.35],[1,.57],[1,.31],[.78,0]]],
  [[[0,0],[0,.8],[.16,1],[.23,.16]],[[.16,1],[.44,1],[.44,0],[.23,.16]],[[0,0],[.23,.16],[.44,0]]]
]
function logo(wall:Wall,facet:Facet,u:number,y:number,size:number,out:number){
  const {panel}=wall
  panel(u,3.8*size,y-.05,y+size+.05,out,.16,ink)
  for(const [i,letter] of folds.entries()){
    for(const [j,poly] of letter.entries()){
      facet(wall,poly.map(([x,h])=>[u+(x+i*1.065-1.82)*size,y+h*size]),out+.082,
        [amber,0xffbb4a,0xff7621,0xffae33][j])
    }
  }
}

function lobby(wall:Wall,facet:Facet,u:number,y:number,metro:boolean){
  const {panel,lamp,pane,label}=wall
  const half=metro?2.54:4.48,top=metro?9.8:10.1
  // Recessed lobby, luminous perimeter and glazed vestibule. The closed
  // threshold is on the survey footprint, with all reveals behind the doors.
  panel(u,half*2,y-.18,y+.03,0,2.4,0x726f68)
  panel(u,half*2,y,top,-2.14,.11,0x344348)
  for(let k=-2;k<=2;k++){
    panel(u+k*half*.39,half*.36,y+.2,y+3.45,-1.98,.08,k%2?0xa5805c:0x618087)
    lamp(u+k*half*.39,half*.33,y+2.94,y+3.01,-1.88,.12,0xffda98)
    panel(u+k*half*.39,.115,y,y+3.72,-1.68,.4,ink)
  }
  for(const depth of [-.66,-1.39]){
    panel(u,half*1.89,y+2.55,y+2.66,depth,.08,zinc)
    for(const sign of [-1,1])panel(u+sign*half*.52,.085,y,y+2.55,depth,.09,frame)
  }
  label(u,metro?2.16:3.58,y+1.86,y+2.25,-1.57,metro?'exit':'info')
  for(const side of [-1,1]){
    panel(u+side*half,.29,0,top,.14,2.4,ink)
    panel(u+side*(half-.19),.1,y,top,.09,2.15,0x9f8463)
    lamp(u+side*(half-.27),.052,y+.18,y+3.65,-.12,.08,gold)
  }
  for(const level of [y+3.07,top-.24]){
    panel(u,half*2,level,level+.2,.06,2.4,frame)
    for(const depth of [.35,1.1,1.8])lamp(u,half*1.84,level-.045,level,-depth,.09,gold)
  }
  pane(u,half*2,y,top,-.12,.035,0x749faf)
  const n=metro?4:8
  for(let i=0;i<=n;i++){
    const a=u-half+i*half*2/n
    panel(a,.106,y,top,.018,.17,frame)
    panel(a-.036,.022,y,top,.032,.02,zinc)
    if(i%2===1){
      for(const sign of [-1,1]){
        panel(a+sign*.115,.035,y+.79,y+1.66,.102,.107,cream)
        panel(a+sign*.26,.16,y+1.59,y+1.82,.012,.02,0xc35331)
      }
    }
  }
  for(const level of [.09,1.32,2.67,4.92]){
    panel(u,half*2,y+level,y+level+.075,.012,.14,level===1.32?zinc:frame)
  }
  if(metro)label(u,4.77,y+3.08,y+3.66,.22,'entry')
  else{
    logo(wall,facet,u,y+3.36,1.53,.32)
    label(u,4.2,y+2.68,y+3.03,.095,'directory')
  }
}

export function arcade({wall,flush,sheet,part}:Kit,facet:Facet,streetA=false,extended=false){
  const mall=wall(20,0,0,1),station=wall(-21,0,0,-1)
  const {panel,lamp,pane,label}=mall
  const corner=wall(20,-68,-1,0)
  for(let i=0;i<15;i++){
    const u=-2.41-i*4.45
    corner.panel(u,4.46,0,3.54,.08,2.52,0x44464a)
    corner.panel(u,4.46,3.54,8.38,-1.92,.56,0x876f56)
    corner.panel(u,4.46,8.29,10.45,.16,2.67,rust)
    corner.pane(u,4.43,3.54,8.32,-.05,.05,0x709aab)
    for(const d of [-1.48,0,1.48]){
      corner.panel(u+d,.73,3.65,5.08,-.85,.64,d===0?0x655240:0x9f8465)
      corner.panel(u+d+.74,.076,3.54,8.34,.04,.16,frame)
    }
    corner.panel(u-2.22,.21,0,8.45,.18,2.7,ink)
    corner.panel(u,4.45,6.43,6.52,.1,.24,frame)
    corner.panel(u,4.45,8.09,8.4,1.78,4.26,ink)
    corner.lamp(u,4.28,8.03,8.09,1.58,.11,gold)
    if(i%4===0)corner.label(u,3.77,6.76,7.53,.22,(['fashion','grocery','sport','pharmacy'] as const)[i/4])
  }
  corner.panel(-.12,.42,0,10.44,.19,2.8,ink)
  // Recesses return to the registry outline at the south and east edges.
  wall(20,88,1,0).panel(1.19,2.48,0,10.42,.05,.38,frame)
  wall(87,-68,0,-1).panel(-1.2,2.45,0,10.42,.01,.29,rust)
  if(!streetA){
    lobby(station,facet,16.9,3.69,true)
    lobby(station,facet,10.56,3.72,true)
  }
  if(extended){
    for(const [x,z,side] of [[93,-19,1],[107,49,-1]]){
      const entry=wall(x,z,0,-side)
      logo(entry,facet,0,6.12,.54,.27)
      for(const d of [-1,1]){
        entry.panel(d*3.72,.24,2.95,7.16,.11,.21,ink)
        entry.label(d*1.72,.46,6.135,6.595,.29,'metro')
        for(let i=0;i<8;i++){
          const y=3.12+i*.48
          entry.panel(d*4.86,2.02,y,y+.466,.045,.086,i%3===0?0x967e67:0xae9b89)
        }
        entry.lamp(d*3.42,.12,3.3,6.83,.17,.1,gold)
        entry.panel(d*3.3,.16,7.17,10.39,.12,.19,frame)
      }
      entry.panel(0,11.8,7.22,7.41,.2,.48,ink)
      for(let j=-14;j<=14;j++)entry.panel(j*.404,.061,7.43,10.37,.19,.16,rust)
    }
    for(const d of [-1,1]){
      const entry=wall(100,d<0?4:10,d,0)
      entry.panel(0,14,7.56,7.98,.094,.28,frame)
      for(let j=0;j<9;j++)entry.lamp((j-4)*1.57,1.41,7.68,7.754,.119,.28,cream)
      const street=wall(d<0?107:93,0,0,-d)
      for(const [a,b] of [[-37,-24],[-14,2],[13,43],[55,71]]){
        const n=Math.floor((b-a)/3)
        for(let i=0;i<n;i++){
          const u=(a+(i+.5)*(b-a)/n)*-d
          street.panel(u,.127,3.16,7.73,.14,.18,ink)
          street.lamp(u,2.94,7.69,7.76,.152,.19,gold)
          if((i+1)%3)continue
          street.panel(u,1.09,4,5.73,.19,.09,frame)
          street.lamp(u,.98,4.06,5.67,.208,.043,i%2?0xa9dce0:0xf9dfb9)
          if(a===-14&&d===1)street.label(u,.89,4.83,5.29,.239,'fashion')
          else for(let j=0;j<5;j++)street.panel(u,.71-j*.042,4.25+j*.2,4.356+j*.2,.233,.061,j%2?ink:rust)
        }
      }
    }
    for(const [a,b,y] of [[-67,-39,18.3],[35,76,15.2]]){
      const lo=a<0?87:93,hi=a<0?113:107
      const pitch=(b-a)/8
      for(let j=0;j<=8;j++){
        const z=a+j*pitch
        part(100,y,z,hi-lo,.36,.19,zinc)
        if(j===8)break
        sheet([lo,y+.2,z],[lo,y+.2,z+pitch],hi-lo,0x829eaa)
        for(const d of [1,2,3])part(100,y+.14,z+d*pitch/4,hi-lo,.067,.068,frame)
      }
      for(let x=lo;x<=hi;x+=2)part(x,y+.13,(a+b)/2,.063,.078,b-a,frame)
      for(const side of [-1,1]){
        const face=wall(side<0?hi:lo,0,0,-side)
        for(let i=0;i<11;i++){
          const f=10.4+i*.428
          face.panel(-side*(a+b)/2,b-a,f,f+.41,.06,.12,i%3===1?rust:0x874934)
        }
      }
    }
    for(const s of [-1,1]){
      const u=-8.63+s*2.965
      pane(u,3.03,3.19,9.78,-.125,.035,0x749faf)
      for(const d of [-1.5,0,1.5])panel(u+d,.095,3.16,9.8,.032,.17,frame)
      for(const y of [3.19,4.52,5.84])panel(u,3.03,y,y+.074,.013,.147,zinc)
    }
    panel(-8.63,8.95,6.23,9.8,-.25,.25,ink)
    logo(mall,facet,-8.63,6.67,1.53,.32)
  }else lobby(mall,facet,-8.63,3.17,false)
  lobby(mall,facet,49.5,3.53,false)
  // High street windows with alternating shop partitions and a real second
  // skin. Short panels sit inside the structural piers on each side.
  for(const [a,b,count,key] of [[-68,-23,10,'pharmacy'],[-23,-13.1,2,'info'],[-4.15,35,9,'cafe'],[35,45.02,2,'bistro'],[53.98,88,8,'grocery']] as const){
    const pitch=(b-a)/count
    for(let i=0;i<count;i++){
      const u=a+(i+.5)*pitch,y=3.25+u*.006
      panel(u,pitch,0,y+.35,.08,2.42,0x424547)
      panel(u,pitch,y+.34,8.35,-1.94,.53,[0x826149,0x405352,0x545e5d,0x6a483d][i%4])
      for(const row of [1.73,2.28,2.83]){
        panel(u,pitch*.88,y+row,y+row+.065,-1.48,.46,0xc3ac84)
        if(row===2.83)lamp(u,pitch*.8,y+row-.04,y+row,-1.54,.14,gold)
        for(let k=0;k<5;k++){
          panel(u+(k-2)*pitch*.143,pitch*.115,y+row+.065,y+row+.28+.08*((i+k)%3),
            -1.6,.24,[0xdec295,0x567475,0x8d4936,0xc4884b,0xebe2cb][(k+i+Math.floor(row*3))%5])
        }
      }
      panel(u,pitch,y+.35,y+.42,-.01,1.98,zinc)
      panel(u,pitch,7.88,8.35,.15,2.34,ink)
      pane(u,pitch,y+.36,7.92,-.06,.04,0x749bad)
      for(const j of [-1,0,1]){
        const v=u+j*pitch*.3
        panel(v,pitch*.26,y+.42,y+1.21,-.57,.65,0x846b51)
        panel(v,pitch*.27,y+1.21,y+1.29,-.5,.69,cream)
        panel(v,.49,y+1.29,y+1.6+.19*((i+j+3)%3),-.66,.24,[0x9a8358,0xb7aa8e,0x6e8e88][j+1])
        lamp(v,pitch*.23,7.48,7.56,-.52,.16,i%2?gold:0xfff0cc)
      }
      panel(u-pitch/2+.1,.22,0,8.4,.22,1.68,ink)
      panel(u-pitch/2+.1,.124,0,8.4,.235,.05,frame)
      for(const f of [-1,1])panel(u+f*pitch/6,.066,y+.32,7.92,.03,.19,frame)
      for(const h of [y+2.65,7.31])panel(u,pitch,h,h+.085,.06,.22,ink)
      if(i%4===1)label(u,pitch*.87,6.35,7.04,.16,i%8===1?key:'shop')
    }
    const u=(a+b)/2
    panel(u,b-a,8.34,10.45,.1,2.52,0x70412f)
    for(let i=0;i<count*3;i++)panel(a+(i+.5)*pitch/3,.067,8.46,10.42,.22,.15,0x9c5e40)
    panel(u,b-a,8.16,8.37,2.35,2.65,ink)
    panel(u,b-a,8.36,8.45,2.41,2.45,zinc)
    lamp(u,b-a,8.095,8.16,2.14,.09,0xffda94)
    for(let i=0;i<count;i++){
      panel(a+(i+.5)*pitch,.13,7.94,8.16,2.31,2.36,frame)
    }
  }
  for(const [u,span] of [[-8.63,9.12],[49.5,9.12]]){
    panel(u,span,9.86,10.44,2.6,2.78,0x694633)
    for(let i=-5;i<=5;i++)panel(u+i*.8,.09,9.75,9.87,2.58,2.71,0xab7742)
    lamp(u,span-.34,9.74,9.8,2.4,.09,gold)
  }
  // North corner directory, oxidised steel returns, pearl-coloured rainscreen.
  for(const [face,start,end] of [[mall,-68,-23],[mall,35,88],[wall(20,-68,-1,0),-66,0]] as const){
    const {panel,label}=face
    const north=end!==88
    const top=north?26.22:22.8
    for(let i=start;i<end-.1;i+=1.5){
      const w=Math.min(1.5,end-i),u=i+w*.5
      const pale=north?u>-56&&u<-31&&end!==0:u<64
      panel(u,w-.025,10.42,top,.29,.39,pale?0xb6b8af:i%3?0x77402e:0x803e2c)
      panel(i,.057,10.42,top,.47,.23,pale?cream:0x572f28)
      if(pale)for(const d of [.32,.66,1.02,1.32])panel(i+d,.042,10.42,top,.43,.16,0xd4d7cc)
    }
    for(const h of [10.48,top-.22])panel((start+end)/2,end-start,h,h+.19,.52,.56,frame)
    const center=end===0?-5:north?-62.7:80.8
    logo(face,facet,center,top-2.95,2.09,.61)
    for(const [i,key] of (['fashion','sport','pharmacy','grocery','shop'] as const).entries()){
      const y=top-5.3-i*1.52
      label(center,i===0?3.15:7.45,y,y+1.18,.59,key)
    }
    for(let u=start+4;u<end-2;u+=6.6){
      if(Math.abs(u-center)<5.4)continue
      panel(u,2.39,12.05,16.75,.52,.31,ink)
      panel(u,2.18,12.2,16.59,.55,.09,0x597781)
      panel(u,.08,12.2,16.59,.61,.09,frame)
      panel(u,2.45,12,12.16,.85,.61,zinc)
    }
  }
  // The southwest face follows the measured diagonal to the Kalasatamankatu
  // end. It reads almost straight on from the curve out of Leonkatu.
  const length=Math.hypot(43,20),south=wall(20,88,43/length,20/length)
  for(let i=0;i<11;i++){
    const pitch=length/11,u=(i+.5)*pitch
    south.panel(u,pitch-.024,8.35,13.2,.31,.52,i<5?rust:0x9b6247)
    south.panel(u-pitch/2,.22,2.4,13.22,.42,.55,ink)
    south.panel(u,pitch,3.98,4.24,.21,.33,frame)
    south.panel(u,pitch,7.92,8.37,1.53,1.72,frame)
    south.lamp(u,pitch-.16,7.855,7.93,1.39,.1,gold)
    south.panel(u,pitch,12.92,13.24,.52,.65,zinc)
    for(const d of [-1,0,1])south.panel(u+d*pitch/3,.07,4.21,7.93,.11,.21,frame)
    for(const d of [-1.6,-.8,0,.8,1.6])south.panel(u+d,.065,8.47,12.94,.39,.2,0xb37e5e)
    if(i===1||i===6||i===9)south.label(u,3.94,6.52,7.28,.25,i===1?'cafe':i===6?'shop':'sport')
    if(i===2)logo(south,facet,u,9.46,2.36,.63)
  }
  for(const [x,z,width,top] of [[20,87,43,22.8],[63,107,25,29.2],[113,112,23,30],[141,68,22,30]]){
    const upper=wall(x,z,1,0)
    const n=Math.floor(width/4.2),pitch=width/n
    const base=x<100?13.2:14.4
    for(let i=0;i<n;i++){
      const u=(i+.5)*pitch
      upper.panel(u,pitch-.04,base+.04,top,.18,.27,i%3===0?0xb5b3a9:0xcecec6)
      upper.panel(u-pitch/2,.095,base+.04,top,.33,.2,frame)
      for(let y=base+1.12;y<top-3;y+=3.91){
        upper.panel(u,pitch-.67,y,y+2.72,.24,.14,ink)
        upper.panel(u,pitch-.98,y+.13,y+2.56,.26,.1,0x527080)
        upper.panel(u,.082,y,y+2.71,.31,.08,zinc)
        upper.panel(u,pitch-.57,y-.13,y+.05,.59,.63,cream)
      }
    }
    upper.panel(width/2,width,top-.24,top,.51,.63,frame)
  }
  flush('Hermannin rantatie – katutaso',480)
}
