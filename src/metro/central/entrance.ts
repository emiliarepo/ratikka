import type {Batch} from '../stations/frame.js'
import {isCentral} from './shaft.js'

// Shallow inserts in the existing city facades. The wall is already solid;
// put the glazing in front of it and the canopy ABOVE the bilingual sign.
export function centralPortal(b:Batch,id:string,label:string,bottom:number){
  if(!isCentral(id))return false
  const west=id==='1000102'&&label==='A',rail=id==='1000103',uni=id==='1000104'
  const half=west?3.29:2.79
  const sill=west?0x7d6956:0x687785
  const arcade=rail&&label==='B'
  const frame=rail?0x272d32:uni?0x234160:0x364243
  const trim=west?0xc2b39b:0xafb9be,top=bottom+.93
  const box=b.box.bind(b)
  const glass=(u:number,v:number,a:number,h:number,c:number)=>{
    b.quad([u,a,-.144],[v,a,-.144],[v,h,-.144],[u,h,-.144],c,[.28,.45,.97,.69])
    b.quad([u,a+(h-a)*.53,-.147],[v,a+(h-a)*.42,-.147],[v,a+(h-a)*.46,-.147],[u,a+(h-a)*.56,-.147],0xa6c1ca,[.46,.42,.55,.49])
  }
  if(arcade){
    // Fit in front of the packed arched shop windows, not behind them.
    box(0,-.29,-.46,4.46,bottom+.29,.09,0x2d3034)
    for(const k of [-1,1]){
      box(k*2.28,-.3,-.56,.45,top+.3,.31,0x453e35)
      box(k*2.28,.14,-.739,.46,.56,.11,0x786957)
      box(k*2.28,2.25,-.74,.46,.094,.1,trim)
      // Glazed leaves beneath the arched opening of the existing facade.
      for(let j=0;j<2;j++){
        const x=k*(j+.5)
        b.quad([x-.466,.1,-.519],[x+.466,.1,-.519],[x+.466,2.79,-.519],[x-.466,2.79,-.519],
          0x7d8c91,[.29,.35,.95,.61])
        box(x,.02,-.52,.97,.15,.051,trim)
        box(x,1.12,-.556,.94,.037,.04,trim)
        box(x,2.57,-.56,.72,.045,.02,0xffdeb4)
      }
      box(k*.12,.91,-.611,.051,.51,.048,trim)
      box(k*1.06,2.91,-.578,1.97,.082,.08,0xffedc1)
    }
    box(0,top-.12,-.67,5.08,.17,.54,frame)
    return true
  }
  if(rail){
    // Asema-aukio, looking south from the square. A low glass pavilion
    // with three sets of bronze doors and a dark, louvred rooftop plant.
    const rim=0x302d28,bronze=0x907450
    box(0,-.3,-.03,8.05,3.8,.135,rim)
    for(let i=-4;i<4;i++){
      const left=i+.047,right=i+.953,x=i+.5
      const end=i===3||i===-4
      b.quad([left,.08,-.115],[right,.08,-.115],[right,2.52,-.115],[left,2.52,-.115],
        end?0x393836:0x736751,[.4,.33,.79,.64])
      b.quad([left,.93,-.117],[right,1.05,-.117],[right,2.49,-.117],[left,2.49,-.117],
        0x7d8b8d,[.32,.42,.68,.44])
      box(i,.02,-.147,.092,2.58,.075,end?rim:bronze)
      box(x,-.3,-.151,1,end?.68:.49,.075,end?0x4e4b46:bronze)
      box(x,2.43,-.14,1,.12,.099,bronze)
      if(!end){
        box(x,1.08,-.145,.94,.045,.112,bronze)
        box(x+(i%2===0?-.365:.365),.95,-.206,.04,.48,.12,trim)
        box(x,2.3,-.14,.42,.021,.035,0xf5c583)
        if(i%2===0)box(x,1.54,-.14,.19,.3,.04,0xc0ad85)
      }
    }
    box(4,-.23,-.147,.086,2.9,.075,rim)
    box(0,bottom-.13,-.17,8.17,.23,.05,0x19547e)
    box(0,bottom+.45,-.58,8.39,.16,1.54,rim)
    box(0,bottom+.42,-.49,7.99,.031,.06,0xffdb9c)
    box(0,bottom+.61,.73,7.47,.85,1.83,0x141619)
    for(let i=0;i<8;i++)box(0,bottom+.64+i*.106,-.204,7.5,.034,.064,0x353433)
    for(const k of [-1,1])box(k*1.41,bottom+.6,-.219,.095,.85,.07,0x455356)
    return true
  }
  box(0,-.28,-.056,2*half,top+.28,.166,frame)
  for(const k of [-1,1]){
    const x=k*.645
    glass(x-.59,x+.59,.08,2.37,0x70858b)
    box(x,.04,-.164,1.193,.134,.045,trim)
    box(x,1.01,-.202,1.15,.058,.062,trim)
    box(k*.167,.8,-.211,.04,.57,.047,trim)
    box(k*1.29,-.21,-.162,.082,top+.21,.136,frame)
    const edge=half-(west?.76:.41)
    const side=(edge+1.33)/2,w=edge-1.33
    glass(k*side-w/2,k*side+w/2,.27,top-.12,uni?0x48677f:0x657980)
    box(k*side,-.36,-.16,w,.63,.104,sill)
    box(k*side,2.4,-.17,w,.073,.082,frame)
    const pier=(half+edge)/2
    box(k*pier,-.38,-.146,half-edge,top+.38,.196,west?0xcdc6b7:sill)
    if(west)for(let j=0;j<6;j++)box(k*(edge+.066+j*.123),.35,-.263,.043,top-.38,.05,0xf3ebdb)
  }
  box(0,.03,-.171,.077,2.35,.085,trim)
  box(0,2.38,-.154,2.54,.11,.08,frame)
  if(bottom>2.58)glass(-1.22,1.22,2.49,bottom-.044,0x6b8491)
  const awning=west?.92:.65
  box(0,top-.036,-awning/2,2*half+.26,.16,awning,frame)
  box(0,top+.065,-awning,2*half+.28,.049,.043,trim)
  box(0,top-.044,-awning+.106,2*half-.25,.017,.106,0xfff8d9)
  return true
}
