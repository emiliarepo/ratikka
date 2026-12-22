import type {Batch,Point} from '../../parts/platforms/frame.js'

// Irregular but repeatable hanging field. The carrier, diffuser and filament
// are emitted into the station's one static batch, not 700 scene objects.
export function iceField(length:number){
  const lights:Point[]=[]
  for(let i=0;i<50;i++)for(let j=0;j<14;j++){
    const seed=i*132.73+j*47.19
    const x=6+(i+.5)*(length-12)/50+.41*Math.sin(seed)
    const z=(j-6.5)*.84+.19*Math.cos(seed*2.35)
    const y=5.72+.54*Math.sin(x*.31+z*.52)+.19*Math.sin(x*.76-z*.4)+.09*Math.sin(seed)
    lights.push([x,y,z])
  }
  return lights
}

export function icePendants(batch:Batch,length:number,roofAt:(x:number,z:number)=>number,high:boolean){
  for(const [x,y,z] of iceField(length)){
    const r=.134+.03*Math.cos(x*3+z),shade=.79+.26*Math.sin(x*1.35-z*.63)
    const n=high?8:5
    const p=(j:number,k:number,h:number):Point=>[x+r*k*Math.cos(j*2*Math.PI/n),y+h,z+r*k*Math.sin(j*2*Math.PI/n)]
    for(let i=0;i<n;i++){
      batch.quad(p(i,.4,.13),p(i+1,.4,.13),p(i+1,1,0),p(i,1,0),0xe1ecf5,[shade*.73,shade*.73,1.34,1.34])
      batch.quad(p(i,1,0),p(i+1,1,0),p(i+1,0,-.116),p(i,0,-.116),0xfff9ec,[1.34,1.34,1.21,1.21])
    }
    for(const [u,v] of [[.012,0],[0,.012]])
      batch.quad([x-u,y+.09,z-v],[x+u,y+.09,z+v],[x+u,roofAt(x+u,z+v),z+v],[x-u,roofAt(x-u,z-v),z-v],0x293443)
  }
}

// Koivusaari: staggered circular luminaires in dark ceiling drums between
// the existing rows of smaller white downlights.
export function seaBaffles(batch:Batch,length:number,roofAt:(x:number,z:number)=>number,high:boolean){
  const n=high?24:12
  for(let i=0;i<7;i++)for(let j=0;j<2;j++){
    const x=4+(i+.34+.29*Math.sin(j*2+i*.68))*(length-8)/7
    const z=(j-.5)*8.35+.44*Math.sin(i*.87+j*1.63)
    const roof=roofAt(x,z)
    const y=roof-.62-.33*(.5+.5*Math.cos(i*.32+j*5.13)),r=1.04+.34*Math.cos(i*3.1+j*2)
    const p=(k:number,h:number,t:number):Point=>[x+t*Math.cos(k*2*Math.PI/n),h,z+t*Math.sin(k*2*Math.PI/n)]
    const rim=(k:number):Point=>{const [u,,v]=p(k,0,r);return [u,roofAt(u,v),v]}
    for(let k=0;k<n;k++){
      batch.quad(p(k,y,r),p(k+1,y,r),rim(k+1),rim(k),0x29303b,[.5,.51,.89,.88])
      batch.quad(p(k,y,r),p(k+1,y,r),[x,y,z],[x,y,z],0x192331,[.88,.89,1.26,1.26])
      batch.quad(p(k,y-.013,r*.84),p(k+1,y-.013,r*.84),[x,y-.013,z],[x,y-.013,z],0xfaffff)
    }
  }
}
