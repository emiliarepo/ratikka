import {Frame,pi,sides,lime,white,stone,shadow,soffit,green,gilt,glass} from './masonry.js'
import {dome,lantern} from './towers.js'

// Alternating hands, books, stoles and swept folds break up the skyline.
function apostle(f:Frame,y:number,i:number){
  const zinc=0xd4cdbc,fold=0x9b9d91,k=i%2?1:-1
  f.box(0,y+.34,0,1.22,.72,1.19,stone)
  f.box(0,y+.74,0,1.37,.14,1.36,lime)
  f.post(0,y+.81,0,.61,1.64,zinc,.37,7)
  f.post(0,y+2.44,0,.37,.77,zinc,.52,7)
  f.post(0,y+3.16,0,.52,.24,zinc,.22,7)
  f.post(-.09*k,y+3.35,.04,.17,.4,soffit,.29,7)
  f.post(-.09*k,y+3.74,.04,.3,.22,zinc,.17,7)
  f.line([.4*k,y+3.15,0],[.64*k,y+2.62,.23],.35,.36,soffit)
  f.line([.64*k,y+2.62,.23],[.17*k,y+2.8,.52],.22,.26,zinc)
  const hand=i%3===0?3.66:i%3===1?2.36:2.91
  f.line([-.37*k,y+3.18,0],[-.7*k,y+2.8,.15],.32,.37,zinc)
  f.line([-.7*k,y+2.8,.15],[-.92*k,y+hand,.35],.22,.22,zinc)
  if(i%3===1)f.line([-.86*k,y+.8,.21],[-.93*k,y+3.24,.39],.085,.085,fold)
  if(!f.detail)return
  f.box(.16*k,y+2.95,.49,.43,.58,.23,fold)
  f.line([.42*k,y+3.2,.26],[-.37*k,y+2.08,.32],.15,.18,lime)
  for(const s of [-1,0,1])f.line([s*.31,y+.92,.49],[s*.17+.14*k,y+2.41,.33],.1,.12,soffit)
}

function capital(f:Frame){
  f.box(0,18.86,0,1.91,.37,1.91,stone)
  f.post(0,19.04,0,.96,.29,lime,.78)
  f.post(0,19.32,0,.81,10.64,white,.66,f.detail?16:8)
  f.post(0,29.94,0,.7,.21,stone,.76)
  f.post(0,30.14,0,.69,1.09,soffit,1.02)
  f.box(0,31.29,0,2.1,.24,2.1,lime)
  if(f.detail)f.around(8,.67,q=>{
    q.line([0,30.19,0],[0,30.87,.28],.22,.2,lime)
    q.post(0,30.82,.28,.16,.27,stone,.21,5)
  })
}

function relief(f:Frame,x:number,z:number){
  f.face(x,29.03,z+.02,3.04,1.91,stone)
  f.face(x,29.03,z+.04,2.76,1.59,soffit)
  if(!f.detail)return
  for(const i of [-1,0,1]){
    const y=28.99+(i?-.09:.09)
    f.post(x+i*.58,y-.52,z+.09,.26,.68,stone,.17,6)
    f.post(x+i*.58,y+.16,z+.09,.12,.27,lime,.15,6)
    f.line([x+i*.58,y,z+.23],[x+i*.58+.35,y+.18,z+.23],.13,.14,lime)
  }
}

function door(f:Frame){
  f.box(0,22.64,24.73,5.04,8,.38,lime)
  f.box(0,22.24,24.99,4.14,7.14,.28,soffit)
  f.face(0,21.13,25.15,3.36,5,0x614332)
  for(const s of sides){
    const x=s*.81
    f.face(x,21.12,25.18,1.56,4.88,0xb38148)
    if(f.detail)for(let j=0;j<3;j++){
      f.face(x,19.51+j*1.57,25.2,1.26,1.36,0x775332)
      f.face(x,19.51+j*1.57,25.24,1.1,1.18,0xa36c36)
    }
    f.box(.14*s,20.49,25.32,.09,.63,.1,gilt)
    f.box(2.42*s,22.79,25, .48,8.25,.48,white)
  }
  f.window(0,24.7,25.14,3.3,1.54)
  f.box(0,26.35,25.13,5.84,.41,.83,white)
  f.box(0,26.71,25.07,6.17,.23,1.09,stone)
}

function portico(f:Frame,i:number){
  // The eastern precinct drops into the Snellmaninkatu service court.
  // Close the exposed undercroft below that flight down to the survey base.
  if(i===1){
    f.box(0,12.76,30.49,23.72,8.94,3.21,0x948a81)
    for(let k=0;k<11;k++)f.face(0,16.85-.72*k,32.12,23.71,.68,k%2?0xa79989:0xafa396)
    f.box(0,17.1,32,24.03,.31,.52,0xc1b6a8)
  }
  f.box(0,13.43,22.64,23.04,10.48,12.58,0xb6afa4)
  f.box(0,24.98,20.53,23,12.62,8.37,0xd1cdc3)
  f.box(0,18.54,22.68,23.36,.41,12.79,lime)
  for(let j=0;j<8;j++){
    const y=18.64-.17*j
    f.box(0,y-.31,29.08+j*.4,23.72,.62,.4,j%2?0xb7ac9f:0xc2b7a9)
  }
  door(f)
  for(const x of [-10,-6,-2,2,6,10]){
    capital(f.at(x,27.88))
    f.box(x,24.91,24.68,1.38,12.39,.53,stone)
    f.box(x,30.6,24.76,1.74,1.16,.65,soffit)
    f.box(x,31.24,24.82,1.93,.27,.87,white)
  }
  for(const x of [-8,-4,0,4,8]){
    relief(f,x,24.73)
    if(x)f.box(x,27.32,24.78,3.88,.27,.39,lime)
  }
  for(const s of sides){
    const q=f.at(s*11.51,20.54,s*pi/2)
    q.window(0,22.67,0,1.83,5.25)
    q.window(0,29,0,1.73,1.56)
    relief(q,-s*3.48,.02)
    q.box(0,27.22,.09,8.41,.26,.44,lime)
    for(const x of [-3.88,3.88]){
      q.box(x,24.9,.13,1.38,12.64,.52,lime)
      q.box(x,30.59,.18,1.74,1.22,.67,soffit)
      q.box(x,31.25,.21,1.92,.26,.77,white)
    }
  }
  f.box(0,32.96,22.42,23.15,3.16,13.32,lime)
  f.box(0,31.67,22.54,23.72,.49,13.45,stone)
  f.box(0,32.18,22.54,23.6,.21,13.52,white)
  f.box(0,34.02,22.54,23.8,.25,13.63,shadow)
  f.box(0,34.41,22.57,24.02,.41,13.98,lime)
  if(f.detail)for(let j=-18;j<=18;j++)f.box(j*.63,34.03,29.42,.3,.32,.54,white)
  f.pediment(24.28,34.85,4.03,29.55,13.26)
  // The shallow shoulders run behind the steep portico gable.
  f.box(0,35.86,20.52,22.88,2.86,8.28,stone)
  f.box(0,37.41,20.52,23.04,.24,8.39,green)
  for(const s of sides){
    const q=f.at(s*11.44,20.52,s*pi/2)
    q.box(0,35.28,.05,8.34,.16,.17,soffit)
    // Raised ridge over the arms, behind the lower copper pediments.
    const a=11.46*s
    f.stonework.quad(f.point(a,37.54,11.67),f.point(a,37.54,24.62),
      f.point(0,39.86,24.62),f.point(0,39.86,11.67),s<0?green:0x47827b)
    f.triangle([0,37.54,24.62],[a,37.54,24.62],[0,39.86,24.62],green)
  }
  for(const x of [-11.16,0,11.16])apostle(f.at(x,28.76),x?35.13:38.88,i*3+Math.sign(x)+1)
}

export function church(f:Frame){
  f.box(0,21.47,0,33.02,25.96,33.02,stone)
  f.box(0,34.35,0,33.47,.76,33.47,lime)
  f.box(0,36.03,0,33.06,2.95,33.06,stone)
  f.box(0,37.53,0,33.36,.18,33.36,green)
  f.box(0,40.45,0,23.38,5.8,23.38,lime)
  f.around(4,0,(q,i)=>{
    portico(q,i)
    lantern(q.at(14.03,14.03))
    for(const s of sides){
      const x=14.04*s
      q.box(x,16.92,16.51,5.08,2.99,.23,0xbaafa1)
      q.box(x,18.48,16.57,5.12,.36,.83,white)
      q.box(x,24.97,16.54,1.52,12.88,.55,lime)
      q.box(x,27.07,16.59,4.89,.32,.49,white)
      q.face(x,28.96,16.84,1.46,1.73,soffit)
      q.face(x,28.96,16.88,1.25,1.49,stone)
      q.box(x,34.03,16.66,5.09,.24,.68,shadow)
      q.box(x,34.42,16.71,5.17,.44,.77,white)
      q.box(x,30.67,16.69,1.87,1.25,.77,soffit)
      q.box(x,31.25,16.67,2.03,.29,.88,white)
      q.box(x,31.67,16.52,5.19,.47,.74,lime)
    }
    q.box(0,42.92,11.74,23.74,.44,.61,soffit)
    q.box(0,43.32,11.78,23.91,.39,.84,white)
    q.box(0,44.01,11.63,22.3,1.04,.21,shadow)
    q.box(0,44.62,11.65,22.42,.26,.51,lime)
    const n=q.detail?30:14
    for(let j=-n;j<=n;j++)q.face(j*10.94/n,44.03,11.79,j%10===0?.73:.19,1.06,white)
    q.face(0,40.31,11.72,7.36,1.89,glass,true)
    for(let j=-7;j<=7;j++)q.face(j*.48,40.31,11.77,.09,1.91,stone)
    q.box(0,41.37,11.79,7.57,.26,.49,white)
  })
  dome(f)
}
