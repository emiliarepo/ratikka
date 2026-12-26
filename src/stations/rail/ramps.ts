import type {Point} from '../../render/mesh.js'
import type {StationBatch} from './station-batch.js'

/** A ramp from the edge of a platform down to the ground, along a public path of OpenStreetMap that ends there.
 * The height survey has a point every two metres and misses ramps this short.
 * The rail ends before the foot so people can step off either side. */
interface Ramp {id:string,
  /** A way of the platform. */
  deck:string,width:number,top:number,foot:number,
  /** From the platform down to the ground at its edge. */
  drop:number,
  /** No railing on the right of somebody who walks down, because a stair begins there. */
  stair?:true,line:readonly (readonly [x:number,z:number])[]}

export const ramps:readonly Ramp[]=[
  // Espoo
  {id:'w1418445316',deck:'w34007202',width:3,top:10.22,foot:9.08,drop:0.76,line:[[-16092.49,-3977.37],[-16097.55,-3990.61]]},
  {id:'w1418445319',deck:'w34007202',width:3,top:10.19,foot:9.21,drop:0.8,line:[[-16080.78,-3981.83],[-16084.99,-3993.2]]},
  {id:'w1426226804',deck:'w34007202',width:3,top:10.07,foot:9.02,drop:0.56,line:[[-16011.12,-4002.83],[-16015.37,-4015.12]]},
  {id:'w38687300',deck:'w34007202',width:3,top:10.05,foot:8.95,drop:1.08,line:[[-15976.77,-4016.5],[-15981.69,-4029.16]]},
  {id:'w1069004108',deck:'w34007202',width:2.4,top:10.01,foot:9.42,drop:0.58,line:[[-15917.54,-4039.88],[-15919.49,-4046.77]]},
  {id:'w1069004104',deck:'w34007202',width:2.4,top:9.92,foot:8.74,drop:0.7,line:[[-15858.5,-4062.92],[-15862.17,-4071.72]]},
  {id:'w778968783',deck:'w34007202',width:3,top:9.88,foot:8.88,drop:1.03,line:[[-15833.29,-4072.36],[-15833.56,-4073.12],[-15822.88,-4077.36]]},
  // Kannelmäki
  {id:'w1159111029',deck:'w22889185',width:2.4,top:24.66,foot:24.19,drop:0.76,line:[[-3752.13,-7740.89],[-3747.74,-7740.15],[-3746.33,-7739.68]]},
  // Kauklahti
  {id:'w83530216',deck:'w479450373',width:3,top:8.39,foot:7.32,drop:0.49,line:[[-19295.43,-2166.5],[-19306.68,-2159.44]]},
  // Leppävaara
  {id:'w35778578',deck:'w225975280',width:2.4,top:9.63,foot:9,drop:0.51,line:[[-7526.28,-5528.89],[-7526.43,-5527.63],[-7532.79,-5527.59]]},
  {id:'w1387163729',deck:'w225975280',width:2.4,top:9.63,foot:9.16,drop:0.44,line:[[-7477.33,-5520.48],[-7475.45,-5514.99]]},
  {id:'w1546781674',deck:'w225975280',width:3,top:9.57,foot:8.82,drop:0.75,line:[[-7270.12,-5493.68],[-7271.13,-5487.72]]},
  // Myyrmäki
  {id:'w26812273',deck:'w92714796',width:2.4,top:34.99,foot:34.77,drop:0.58,line:[[-5049.62,-10298.1],[-5052.27,-10298.2]]},
  {id:'w163425114',deck:'w92714796',width:2.4,top:34.91,foot:34.71,drop:0.61,line:[[-5048.1,-10262.27],[-5050.67,-10262.13]]},
  // Pohjois-Haaga
  {id:'w16108097',deck:'w479867388',width:2.4,top:28.81,foot:27.9,drop:0.93,line:[[-3422.26,-6837.38],[-3418.15,-6847.75]]},
  {id:'w88221982',deck:'w479867390',width:2.4,top:28.81,foot:27.92,drop:1.5,line:[[-3411.45,-6833.6],[-3406.64,-6842.77]]},
  // Tikkurila
  {id:'w30621395',deck:'w479885609',width:3,top:20.41,foot:19.47,drop:0.55,line:[[5528.01,-13849.47],[5539.31,-13847.06]]},
  {id:'w138160698',deck:'w479885609',width:3,top:19.97,foot:19.61,drop:0.79,line:[[5475.9,-13621.3],[5482.6,-13619.8]]},
  {id:'w1423819165',deck:'w479885609',width:3,top:20.05,foot:19.66,drop:0.69,line:[[5483.3,-13654],[5488.24,-13654.79]]},
  {id:'w462166782',deck:'w479885609',width:2.7,top:19.9,foot:19.44,drop:0.5,stair:true,line:[[5470.96,-13600.03],[5477.98,-13598.42]]},
]

const asphalt=0x6f7174,concrete=0xa7a39a,steel=0x434a4f
/** So far the ramp reaches under the edge of the platform, which can run at an angle. */
const UNDER=1.2
/** People need a railing where the ground lies further below. */
const LOW=.35

/** Draw the ramps at these platforms and say where people can walk on them. */
export function platformRamps(islands:readonly {ids:readonly string[],points:readonly Point[]}[],m:StationBatch){
  const {solid}=m
  const paved=(x:number,z:number)=>islands.some(({points})=>{
    let hit=false
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,,b]=points[i],[c,,d]=points[j]
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
    }
    return hit
  })
  const runs=ramps.filter(r=>islands.some(i=>i.ids.includes(r.deck))).flatMap(({id,width,top,foot,drop,stair,line})=>{
    const run=[0]
    for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
    const total=run[run.length-1],half=width/2,low=Math.min(foot,top-drop)-.4
    /** Across the line at a point, longer at a bend so that both pieces meet. */
    const side=line.map((_,i)=>{
      const way=(a:number)=>[(line[a+1][0]-line[a][0])/(run[a+1]-run[a]),(line[a+1][1]-line[a][1])/(run[a+1]-run[a])]
      const [a,b]=way(Math.max(0,i-1)),[c,d]=way(Math.min(line.length-2,i)),u=a+c,v=b+d,l=2/(u*u+v*v)
      return [-v*l*half,u*l*half]
    })
    const height=(s:number)=>top+(foot-top)*s/total
    const at=(i:number,r:number,y:number):Point=>[line[i][0]+side[i][0]*r,y,line[i][1]+side[i][1]*r]
    const fence=drop>LOW+.1?total*(1-LOW/drop):0
    return line.slice(1).map((end,i)=>{
      const start=line[i],l=run[i+1]-run[i],tx=(end[0]-start[0])/l,tz=(end[1]-start[1])/l,back=i?0:UNDER
      const corner=(k:number,r:number,y:number):Point=>{
        const [x,,z]=at(k,r,y)
        return k===i?[x-tx*back,y,z-tz*back]:[x,y,z]
      }
      // Just below the paving of the platform where both lie above each other.
      const a=height(run[i])-(i?0:.015),b=height(run[i+1])
      m.quad(corner(i,-1,a),corner(i,1,a),corner(i+1,1,b),corner(i+1,-1,b),asphalt)
      m.quad(corner(i,1,a),corner(i,1,low),corner(i+1,1,low),corner(i+1,1,b),concrete)
      m.quad(corner(i+1,-1,b),corner(i+1,-1,low),corner(i,-1,low),corner(i,-1,a),concrete)
      if(i===line.length-2)m.quad(corner(i+1,1,b),corner(i+1,1,low),corner(i+1,-1,low),corner(i+1,-1,b),concrete)
      const guarded=Math.min(1,(fence-run[i])/l)
      if(guarded>0)for(const r of stair?[-.96]:[-.96,.96]){
        const p=at(i,r,height(run[i])),q=at(i+1,r,b)
        const on=(t:number,h:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+h,p[2]+(q[2]-p[2])*t]
        // Where the ramp leaves at an angle, one side of it begins on the platform.
        // Leave room to turn in from the platform beside the stair, clear of the first post.
        let from=stair&&i===0?.35/l:0
        while(from<guarded&&paved(on(from,0)[0],on(from,0)[2]))from+=.1/l
        const rest=guarded-from,n=Math.max(1,Math.round(l*rest/1.6))
        if(l*rest<.5)continue
        for(let j=0;j<=n;j++)solid.post(on(from+rest*j/n,-.03),.03,1.03,steel)
        for(const h of [.55,1])solid.beam(on(from,h),on(guarded,h),.05,.05,steel)
      }
      return {id,x:start[0],z:start[1],tx,tz,l,half,back:back||.12,y:(s:number)=>height(run[i]+s)}
    })
  })
  return (x:number,z:number,y:number)=>{
    for(const run of runs){
      const s=(x-run.x)*run.tx+(z-run.z)*run.tz,r=(z-run.z)*run.tx-(x-run.x)*run.tz
      if(s<-run.back||s>run.l+.12||Math.abs(r)>run.half)continue
      const h=run.y(Math.max(0,Math.min(run.l,s)))
      if(Math.abs(h-y)<=.62)return {x,z,y:h,blocked:solid.meets(x,z,h),kind:'passage',id:run.id,object:run}
    }
    return null
  }
}

/** The floors of the ramps at these platforms, to keep houses and plants away. */
export const rampFloors=(platforms:ReadonlySet<string>)=>ramps.filter(r=>platforms.has(r.deck)).flatMap(({top,foot,width,line})=>
  line.slice(1).map((b,i)=>({width,from:[line[i][0],top,line[i][1]] as Point,to:[b[0],foot,b[1]] as Point})))
