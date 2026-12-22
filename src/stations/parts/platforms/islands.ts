import {icePendants,seaBaffles} from '../../metro/west/platform.js'
import type {Batch,Point,stationFrame} from './frame.js'

export type Island='ice'|'sea'|'corten'
// Photo-fitted profiles, not surveyed heights. Keep the low-lit track edge
// distinct from the main vault rather than flattening the whole chamber.
const canopy={
  ice:{crown:7.45,wall:5.75,colour:0x282e47},
  sea:{crown:7.05,wall:5.88,colour:0x292d38},
}
export function islandCanopy(theme:Exclude<Island,'corten'>,u:number){
  const {crown,wall}=canopy[theme]
  return crown-(crown-wall)*Math.min(1,Math.abs(u))**2.4
}

export function* islandCeiling(theme:Exclude<Island,'corten'>,frame:ReturnType<typeof stationFrame>,solid:Batch,rock:Batch,high:boolean){
  const {half,length}=frame
  const ice=theme==='ice',black=0x20232b,roof=canopy[theme].wall
  const box=solid.box.bind(solid)
  const sides=[-1,1]
  const roofAt=(x:number,z:number)=>islandCanopy(theme,z/(half(x)+4.7))
  if(ice)icePendants(solid,length,roofAt,high)
  else seaBaffles(solid,length,roofAt,high)
  function downlight(x:number,z:number){
    const y=4.92,r=.14,n=high?8:6
    const rim=(j:number,h:number):Point=>[x+r*Math.cos(j*2*Math.PI/n),h,z+r*Math.sin(j*2*Math.PI/n)]
    for(let i=0;i<n;i++)solid.quad(rim(i,y),rim(i+1,y),rim(i+1,y+.24),rim(i,y+.24),black)
    for(let i=0;i<n/2;i++)solid.quad(rim(i,y),rim(i+1,y),rim(-i-1,y),rim(-i,y),0xf3faff,[2,2,2,2])
    box(x,y+.24,z,.025,roofAt(x,z)-y-.24,.025,black)
  }
  for(const s of sides){
    yield
    const at=(x:number,y:number,inset:number):Point=>[x,y,s*(half(x)-inset)]
    const crown=(x:number,u:number):Point=>[x,islandCanopy(theme,u),s*(half(x)+4.7)*u]
    for(let i=0;i<8;i++){
      yield
      const u=i/8,v=(i+1)/8
      const a=crown(0,u),b=crown(length,u),c=crown(length,v),d=crown(0,v)
      const glow=(k:number)=>1-.25*k*k
      rock.quad(a,b,c,d,canopy[theme].colour,[glow(u),glow(u),glow(v),glow(v)],length/5,.32,u*2.56)
      for(const [p,q] of [[a,d],[b,c]]){
        solid.quad([p[0],4.18,p[2]],[q[0],4.18,q[2]],q,p,black)
      }
    }
    solid.quad(at(0,3,-4.66),at(length,3,-4.66),at(length,roof,-4.66),at(0,roof,-4.66),
      ice?0xe4eaff:0xa3b4c5,[1.55,1.55,.55,.55])
    solid.quad(at(0,3.04,-4.55),at(length,3.04,-4.55),at(length,3.13,-4.55),at(0,3.13,-4.55),0xffffff,[2,2,2,2])
    const count=Math.round(length/(ice?2:.52))
    for(let j=0;j<count;j++){
      yield
      const x=(j+.5)*length/count
      if(ice){
        box(x,3.14,s*(half(x)+4.63),.023,roof-3.14,.04,0xa7b0be)
        continue
      }
      // The folded tips curve out of the lit wall above the track.
      const fin=(t:number,d:number)=>at(x+d,3.14+t*(roof-3.14),-4.46+2.56*Math.sin(t*Math.PI*.58)**2)
      const steps=high?8:5
      for(let k=0;k<steps;k++){
        const a=k/steps,b=(k+1)/steps
        for(const d of [-.04,.04]){
          solid.quad(at(x+d,3.14+a*(roof-3.14),-4.68),fin(a,d),fin(b,d),at(x+d,3.14+b*(roof-3.14),-4.68),
            0xe9f3ff,[.54,1.14,1.1,.48])
        }
        solid.quad(fin(a,-.04),fin(b,-.04),fin(b,.04),fin(a,.04),0xfff9ec)
      }
    }
    // Run the roof tracks against the actual vault, not across the passenger view.
    for(const u of [.32,.53,.73]){
      yield
      for(let i=0;i<12;i++){
        const a=crown(length*i/12,u),b=crown(length*(i+1)/12,u)
        solid.quad([a[0],a[1]-.12,a[2]-.045],[b[0],b[1]-.12,b[2]-.045],
          [b[0],b[1]-.12,b[2]+.045],[a[0],a[1]-.12,a[2]+.045],0x57595e)
      }
    }
    for(let j=0;j<24;j++){
      yield
      const x=(j+.5)*length/24
      const z=s*(half(x)-3.5)
      if((j%2===0&&j>=6&&j<=18)||j===11){
        box(x,3.89,z,.07,roofAt(x,z)-3.89,.07,black)
        box(x,3.85,z,.1,.07,2.54,0x747a84)
      }
      if(ice){
        for(const d of [-.68,1.28])box(x,4.58,s*(half(x)-d),.04,roofAt(x,s*(half(x)-d))-4.58,.04,black)
        box(x,4.36,s*(half(x)-.3),length/24-.025,.22,2.6,0xcacdd3)
        solid.quad(at(x-.07,4.35,-.92),at(x+.07,4.35,-.92),at(x+.07,4.35,1.52),at(x-.07,4.35,1.52),0xffffff,[2,2,2,2])
      }else{
        downlight(x,s*(half(x)-1.24))
      }
    }
  }
}
