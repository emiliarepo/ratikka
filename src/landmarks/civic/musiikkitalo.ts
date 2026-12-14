import {civic,edge,type Fabric,type Plan} from './fabric.js'

const A:Plan=[-47.2,-33.8],B:Plan=[-30.3,42.6],C:Plan=[18.8,31.8],D:Plan=[30,-15.2]
const F:Plan=[-15.15,-26.1]
const hall:Plan[]=[A,B,C,D,F]
const foyer:Plan[]=[F,[-11.1,-42.6],[47.2,-28.6],[40,1.3],[36.7,14.8],[30,42.6],
  [16.9,39.5],C,D]
const copper=[0x79968d,0x86a394,0x8eafa1,0x849e92,0x739286,0x74968a,0x94afa3]
const base=2.6
function walls(shell:Fabric,lit:Fabric,detail:boolean){
  shell.cap(hall,24.37,0x596566)
  shell.cap(foyer,17.1,0x798486)
  // High copper auditorium with deep window ribbons cut through the teaching wing.
  hall.forEach((start,side)=>{
    const {p,panel,length:w}=edge(start,hall[(side+1)%hall.length])
    const lower=side===2||side===3?17.1:10.7
    const n=Math.ceil(w/(detail?1.09:2.24))
    for(let i=0;i<n;i++){
      const l=w*i/n,r=w*(i+1)/n,c=copper[(i*19+side+(i>>2))%7]
      panel(shell,l,r,lower,24.37,c)
      if(detail)panel(shell,l,l+.051,lower,24.34,0x44796e,-.027)
    }
    for(let y=lower+2.25;y<24.3;y+=2.25)panel(shell,0,w,y-.042,y,0x476c63,-.044)
    panel(shell,0,w,24.17,24.4,0x6a8b81,-.079)
    if(lower>11)return
    panel(shell,0,w,base,10.7,0x213237)
    const bays=Math.floor(w/2.1)
    for(let j=0;j<bays;j++){
      const x=j*w/bays
      panel(j%4===0?lit:shell,x+.15,x+w/bays-.08,5.3,10.46,j%2===1?0x34505a:0x2d404a,-.096)
      panel(shell,x,x+.11,4,10.7,0x161e23,-.16)
    }
    // A tall glass slot interrupts the cladding at the street entrance.
    const windows=(l:number,r:number)=>{
      for(let y=12.19;y<=22;y+=3.18){
        panel(shell,l,r,y-.14,y+1.63,0x1e373b,-.095)
        const cols=Math.floor((r-l)/1.86)
        for(let j=0;j<cols;j++){
          const x=l+j*(r-l)/cols
          panel((j+side)%5===0?lit:shell,x+.09,x+(r-l)/cols-.035,y,y+1.42,
            [0x34505b,0x475f65,0x2c444d,0x4c6c72][j%4],-.14)
        }
      }
    }
    if(side===0||side===1){
      windows(3,w*.44)
      windows(w*.53,w-3)
    }
    if(side===0||side===1||side===4){
      const l=side===4?3:w*.445,r=side===4?w-3:w*.525
      panel(lit,l,r,7.85,24.14,0x354c57,-.15)
      for(let y=8.08;y<24;y+=2.58)panel(shell,l,r,y,y+.09,0x1b2c33,-.21)
      for(let j=l;j<r;j+=1.54)panel(shell,j,j+.075,8,24.1,0x1b3039,-.203)
      shell.beam(p(l-1.6,11.02,-1.23),p(r+1.6,11.02,-1.23),2.6,.24,0x495657)
    }
  })
  // Reflect the lower skyline and the brighter upper sky across the concert foyer.
  for(let i=0;i<foyer.length-2;i++){
    const {p,length:w,panel}=edge(foyer[i],foyer[i+1])
    const n=Math.ceil(w/(detail?2.16:3.58))
    for(let j=0;j<n;j++){
      const l=j*w/n,r=(j+1)*w/n,tint=(3*j+i)%5
      const horizon=10.4+Math.sin(j*.47+i)*.92
      panel(shell,l,r,base,4.6,0x384145)
      panel(tint===1?lit:shell,l,r,4.6,9,tint===2?0x45535b:0x344c56)
      if(detail&&i!==2){
        panel(shell,l+.11,r-.08,6.32,7.44,tint===1?0x587478:0x293d48,.035)
        if(tint<2)panel(lit,l+.13,r-.08,7.54,7.64,0xd4c19b,.043)
      }
      panel(shell,l,r,9,horizon,0x334c54)
      const k=shell.p.length/3
      const upper=[0x688fa9,0x6b93af,0x59859e,0x759eb5,0x79a1b9][tint]
      shell.vertex(p(l,horizon),0x344c61)
      shell.vertex(p(r,horizon),0x354f60)
      shell.vertex(p(r,17.1),upper)
      shell.vertex(p(l,17.1),upper)
      shell.i.push(k,k+1,k+2,k,k+2,k+3)
      panel(shell,l,l+.08,4.55,17.1,0x142932,.049)
    }
    for(const y of [6.9,9,12.7,16.9])panel(shell,0,w,y,y+.12,0x152934,.065)
    if(i===2){
      shell.beam(p(0,7.47,.66),p(w,7.47,.66),1.45,.16,0x636e6f)
      shell.beam(p(w*.19,7.83,1.07),p(w*.88,7.83,1.07),2.4,.31,0x384753)
      for(let k=0;k<6;k++){
        const l=w*(.24+k*.092)
        panel(shell,l,l+1.85,4,7.46,0x192934,.17)
        panel(lit,l+.12,l+1.74,3.8,7.2,0x617b83,.195)
        panel(shell,l+.86,l+.95,3.75,7.25,0x1c313d,.22)
        panel(shell,l+.1,l+1.74,5.04,5.15,0xc0c6c3,.22)
      }
    }
  }
  // Clad the existing service enclosure b875020 beneath the projecting display.
  const kiosk:Plan[]=[[42.2,2.2],[42.9,-.8],[50.1,.9],[50.9,4.3]]
  shell.cap(kiosk,7.73,0x495258)
  kiosk.forEach((start,i)=>{
    const {length:w,panel}=edge(start,kiosk[(i+1)%kiosk.length])
    panel(shell,0,w,3.35,7.73,0x2d3f43)
    for(let j=.24;j<w-.18;j+=.55)panel(shell,j,j+.09,3.93,7.63,0x657173,.06)
  })
  // The plaza display gets an original, static abstract score.
  const {p,panel}=edge(foyer[3],foyer[4])
  shell.beam(p(0,12.96,2.38),p(13.9,12.96,2.38),4.8,11.93,0x233440)
  panel(shell,.52,13.43,7.47,18.42,0x71354f,4.87)
  for(let j=0;j<15;j++){
    const x=1.1+j*.79,y=13.95+1.64*Math.cos(j*.46)
    panel(lit,x,x+.46,y-2.03,y+1.81,0xffad81,4.92)
  }
  for(const z of [-18,-11,-4]){
    shell.block(-27,-13,z,z+3.4,24.34,24.55,0x424e50)
    for(let j=-26;j<-13;j+=1.2)shell.block(j,j+.64,z+.1,z+3.3,24.51,24.58,0x657577)
  }
}

export function createMusiikkitalo(quality=1){
  return civic('Musiikkitalo',-607.92,-432.31,.497945,.867209,quality,walls)
}
