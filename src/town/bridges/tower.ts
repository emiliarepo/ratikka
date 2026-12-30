import type {BridgeBatch} from './mesh.js'
import type {Point} from '../../core/route.js'
import {frame} from './mesh.js'
import {profile,pylon,type DeckProfile} from './profile.js'

type Station=[height:number,along:number,width:number,length:number]

// T6 is a longitudinal diamond. Its two legs are fore and aft of the
// centre of the foundation, both inside the southern reservation.
export function tower(b:DeckProfile,m:BridgeBatch){
  const p=frame(b,pylon(b)), axis=6.91, datum=p(0)[1]
  const at=(x:number,y:number,z:number)=>p(axis+x,y-datum,z)
  const skin=[0xc9c6ba,0xb5b3ab,0xbfc0b9,0xaaa9a1,0xcac9c1,0xbcbab1,0xd1cdc2,0xbeb9ad]
  function ring(y:number,z:number,w:number,l:number){
    const u=w*.5, v=l*.5
    return [[-.66,-1],[.66,-1],[1,-.64],[1,.64],[.66,1],[-.66,1],[-1,.64],[-1,-.64]]
      .map(([a,c])=>at(a*u,y,z+c*v))
  }
  function lift(from:Station,to:Station){
    const n=Math.ceil((to[0]-from[0])/3.9)
    for(let i=0;i<n;i++){
      const cut=(j:number,d=0)=>{
        const value=(k:number)=>from[k]+(to[k]-from[k])*j/n+(k>1?d:0)
        return ring(value(0),value(1),value(2),value(3))
      }
      m.loft(cut(i),cut(i+1),skin,'tower',false)
      const lip=cut(i+1,.022)
      m.loft(lip,lip.map(([x,y,z])=>[x,y-.044,z]),0x827f77,'tower',false)
    }
  }
  m.box(at,0,-7.25,0,18,4.5,18,0x71706c)
  m.box(at,0,-3.25,0,12,3.5,12,0x868785)
  m.loft(ring(-1.5,0,7,9),ring(5.2,0,5.6,10),skin,'tower')
  for(const sign of [-1,1]){
    const stations:Station[]=[[5,sign*2.52,5.6,5],[19.5,sign*5.25,4.2,4.45],
      [25,sign*5.38,3.92,4.21],[78,sign*2.03,3.45,3.93],[101,sign*.91,3.18,2.1]]
    for(let i=1;i<stations.length;i++)lift(stations[i-1],stations[i])
  }
  m.box(at,0,21.87,0,4.01,6.1,14.7,0xbdb9ae,'tower')
  m.box(at,-3.68,20.8,0,14.36,1.96,4.25,0xbdb9ae,'tower')
  lift([101,0,3.18,3.92],[124,0,2.88,3.52])
  lift([124,0,2.88,3.52],[135,0,2.33,2.95])
  m.box(at,0,135,0,2.27,.12,2.74,0x848786)
  m.tube(at(0,135,0),at(0,138.6,0),.069,0x606870)
  for(const side of [-1,1])m.tube(at(0,135,side),at(0,135.37,side),.19,0xff2413,8,'beacon')

  for(const dir of [-1,1])for(let i=0;i<17;i++)for(const side of [-1,1]){
    const f=i/16,s=pylon(b)+dir*(40+195*f), end=frame(b,s)
    const x=side<0?-b.left:profile(b,s).right
    const a=end(x+side*.79,-.67)
    const c=at(side*.78,101+21*f,dir*1.63)
    const point=(t:number):Point=>[
      a[0]+(c[0]-a[0])*t,
      a[1]+(c[1]-a[1])*t-(1.1+3.8*f*f)*t*(1-t),
      a[2]+(c[2]-a[2])*t]
    // Fan plates, ferrules, outer weather sleeves and the individual sheaths.
    m.box(end,x+side*.28,-1.11,0,1.31,1.44,.55,0x374957)
    m.box(end,x+side*.27,-1.84,0,1.45,.12,.76,0x586776)
    m.tube(point(-.005),point(.008),.265,0x445363)
    m.tube(point(.008),point(.011),.218,0x9ca5a9)
    m.tube(point(.011),point(.021),.164,0xc8ccca,8,'plain',.11)
    const r=.08+.0325*f
    for(let j=0;j<6;j++)m.tube(point(j/6),point((j+1)/6),r,0xedece4,6,'stay')
    m.tube(point(.995),c,.166,0x747979)
  }
}
