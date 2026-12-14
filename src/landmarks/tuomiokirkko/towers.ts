import {Frame,pi,sides,lime,white,stone,shadow,soffit,green,verdigris,seam,gilt,glass} from './masonry.js'

function finial(f:Frame,y:number,k:number){
  f.turn([[y,.69*k,gilt],[y+.66*k,.31*k,gilt],[y+1.12*k,.65*k,gilt],
    [y+1.48*k,.62*k,gilt],[y+1.92*k,.15*k,gilt],[y+2*k,.11*k,gilt]],10)
  f.box(0,y+3.09*k,0,.2*k,2.52*k,.2*k,gilt)
  f.box(0,y+3.37*k,0,1.66*k,.21*k,.2*k,gilt)
  f.post(0,y+4.25*k,0,.22*k,.32*k,gilt,.09*k)
  if(f.detail)for(const s of sides)f.box(.82*s*k,y+3.37*k,0,.18*k,.35*k,.28*k,gilt)
}

function cap(f:Frame,y:number,r:number,rise:number,small:boolean){
  const n=small?(f.detail?24:12):(f.detail?48:24)
  const rings=f.detail?8:5
  const p=(j:number)=>Math.PI*.469*j/rings
  for(let i=0;i<rings;i++){
    const a=p(i),b=p(i+1)
    const lo=r*Math.cos(a),hi=r*Math.cos(b)
    const bottom=y+rise*Math.sin(a),top=y+rise*Math.sin(b)
    f.post(0,bottom,0,lo,top-bottom,small?verdigris:green,hi,n)
    if(!small&&f.detail)f.around(16,0,q=>{
      q.line([0,bottom,lo],[0,top,hi],.093,.1,seam)
    })
  }
  if(!small)return
  for(let j=0;j<(f.detail?3:2);j++){
    const a=.23+.32*j
    f.around(12,r*Math.cos(a)+.045,q=>{
      const y0=y+rise*Math.sin(a)
      // Gilt six-pointed stars, projected on the inclined copper skin.
      for(const s of sides)q.triangle([-.18,y0-.11*s,.11*s*Math.sin(a)],
        [.18,y0-.11*s,.11*s*Math.sin(a)],[0,y0+.22*s,-.22*s*Math.sin(a)],gilt)
    },j*pi/12)
  }
}

export function lantern(f:Frame){
  f.box(0,43.61,0,5.25,14.51,5.25,lime)
  for(const y of [37.69,38.26,44.74,45.16,46.6,48.01,50.83])f.box(0,y,0,5.58,.26,5.58,white)
  f.around(4,2.625,q=>{
    q.face(0,40.93,.02,2.29,3.8,soffit)
    if(q.detail)q.arch(0,42.83,.046,1.15,.42,shadow,soffit)
    q.arch(0,42.83,.09,1.23,.26,white,soffit)
    for(const s of sides){
      q.box(s*1.35,40.92,.1,.28,3.8,.22,white)
      q.box(s*2.15,41.45,.11,.69,6.37,.32,stone)
      if(q.detail)q.box(s*2.15,44.23,.17,.87,.49,.42,white)
    }
    q.face(0,40.11,.07,2.28,.07,shadow)
    q.pediment(5.76,45.24,1.06,.31,.52)
    if(q.detail)for(let i=-5;i<=5;i++)q.face(i*.29,38.05,.08,.105,.36,shadow)
  })
  cap(f,50.94,2.72,3.19,true)
  finial(f,54.11,.78)
}

function clock(f:Frame){
  const y=55.17,n=f.detail?32:16
  const dial=(a:number,r:number,z:number)=>f.point(Math.sin(a)*r,y+r*Math.cos(a),z)
  for(let i=0;i<n;i++){
    const a=i*2*pi/n,b=(i+1)*2*pi/n
    f.stonework.quad(dial(a,1.18,.24),dial(b,1.18,.24),dial(b,1.32,.24),dial(a,1.32,.24),white)
    if(i%2===0)f.lights.quad(dial(a,1.18,.23),dial(b,1.18,.23),dial(b+2*pi/n,1.18,.23),f.point(0,y,.23),glass)
  }
  for(let i=0;i<12;i++){
    const a=i*pi/6
    f.face(1.02*Math.sin(a),y+1.02*Math.cos(a),.28,.1,.13,gilt)
  }
  f.line([0,y,.31],[-.57,y+.34,.31],.12,.13,white)
  f.line([0,y,.31],[.59,y+.73,.31],.12,.11,white)
}

export function dome(f:Frame){
  const n=f.detail?48:24
  f.turn([[42.8,10.48,soffit],[43.64,10.48,green],[45.4,8.52,lime],
    [46,8.54,shadow],[46.37,8.54,white],[46.63,7.83,stone],
    [57.87,7.83,shadow],[58.11,8.27,lime],[58.73,8.39,stone],
    [59.94,8.4,shadow],[60.12,8.94,white],[60.57,8.99,lime],
    [60.91,8.24,lime],[63.42,8.24,white],[63.81,8.52,green],[63.85,8.09,green]],n)
  f.around(12,7.83,(q,i)=>{
    q.window(0,49.69,.04,1.98,4.59)
    q.box(0,52.74,.06,4.07,.23,.31,lime)
    if(i%3===0)clock(q)
    else q.window(0,55.19,.04,1.37,1.86)
  })
  f.around(12,7.76,q=>{
    q.post(0,46.51,0,.46,10.34,white,.37)
    q.post(0,56.83,0,.44,.91,soffit,.68)
    q.box(0,57.76,0,1.26,.24,1.29,white)
    if(q.detail)for(const s of sides)q.post(s*.34,57,.36,.15,.61,lime,.23,5)
  },pi/12)
  cap(f,63.84,8.09,8.41,false)
  f.turn([[72.1,1.79,seam],[72.48,1.77,green],[73.25,1.1,green],[74.53,.91,seam],
    [74.86,1.22,verdigris],[75.15,.75,gilt],[75.46,.65,gilt]],16)
  finial(f,75.31,1.16)
}
