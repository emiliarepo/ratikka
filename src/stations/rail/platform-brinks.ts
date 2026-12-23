import type {Point} from '../../render/mesh.js'

/** From one point of the rim to another. */
type Brink=readonly [x:number,z:number,u:number,v:number]

/** Where the ends and backs of the coast line platforms need a fence: nobody can step down there, and the ground lies
 * 0.7 m or more below some part of it. `tests/station-grass.test.mts` finds these places in a city and names those
 * without a fence. Each platform goes by one of its ways. */
export const brinks:Readonly<Record<string,readonly Brink[]>>={
  w125828512:[[-3740.7,-5819.1,-3741.1,-5829.7],[-4019.5,-5808.3,-4019.2,-5802]],
  w125828479:[[-4861.4,-5983.8,-4861.5,-5982.8],[-4559.7,-5899.5,-4560.2,-5901.5],[-4559.1,-5906.1,-4558.8,-5908.2],[-4566.3,-5910.4,-4567,-5910.2],
    [-4577.4,-5908.9,-4621.1,-5920.9],[-4629.5,-5927.5,-4629.3,-5928.5],[-4893.5,-5999.5,-4888.3,-5994.2]],
  w461400195:[[-5594.7,-5809.6,-5595.7,-5810.2],[-5599.7,-5815,-5600.1,-5816.9],[-5776.6,-5670.7,-5806.9,-5642.1]],
  r21301390:[[-7143.1,-5516.5,-7126.7,-5518.3],[-7130.1,-5521.2,-7133,-5521.5],[-7133.5,-5521.6,-7141.3,-5522.4],[-7141.8,-5522.5,-7148.2,-5523.3],
    [-7180,-5529.2,-7200.9,-5535.7],[-7415.1,-5555.7,-7416.3,-5554]],
  r21301391:[[-7125,-5496.4,-7125.7,-5497.5],[-7125.7,-5499.3,-7132.6,-5503.2],[-7133,-5503.3,-7134.2,-5504.6],[-7499.6,-5550,-7500.1,-5541.1]],
  w225975280:[[-7304.2,-5499.5,-7125.9,-5480.3],[-7125.7,-5482.3,-7124.4,-5486.1],[-7526.3,-5534.8,-7517.4,-5527.8]],
  w479462514:[[-9191.6,-5348.5,-9191.4,-5347.6],[-8964,-5396.9,-8964.2,-5397.9],[-8991.1,-5396.9,-9008.8,-5393.1],[-9009.2,-5393,-9051.8,-5383.8]],
  w5380921:[[-8966,-5386.7,-8966.2,-5387.7],[-9193.4,-5338.2,-9188.5,-5334.1]],
  w36842337:[[-10652.4,-5170.3,-10651.8,-5169.8],[-10649.8,-5166.2,-10648.4,-5161.5],[-10432,-5246.1,-10435,-5256.3],
    [-10653.6,-5170.9,-10653.1,-5170]],
  w27443519:[[-11902.1,-4721.2,-11904.1,-4726.2],[-11988.2,-4708.5,-11995.6,-4708.7],[-12001.4,-4706.4,-12002,-4706.3],
    [-12058.9,-4696.5,-12065.7,-4693.8],[-12169.1,-4676.3,-12169.1,-4670.9]],
  w1310745967:[[-11900.8,-4708.9,-11900.6,-4712.9],[-12128.5,-4670,-12125.9,-4666.8]],
  w132925890:[[-13412.3,-4135.5,-13412.4,-4136.6],[-13412.9,-4137.5,-13411.8,-4142.3],[-13411.4,-4144.7,-13410.1,-4146.3],
    [-13635.9,-4200.1,-13635.5,-4197.3],[-13635.9,-4195.4,-13638.1,-4190]],
  w34248970:[[-14572,-4060.8,-14571.6,-4071.3],[-14796.6,-4121.4,-14800.3,-4113.2]],
  w34007202:[[-15819.4,-4072.4,-15819,-4073.3],[-15820,-4073,-15820.3,-4073.6],[-15821.6,-4076.9,-15955.7,-4024.8],
    [-15956.2,-4024.6,-15994.8,-4009.3],[-15995.2,-4009.1,-16012.8,-4002.2],[-16065.9,-3986.3,-16150.5,-3944.1]],
  w34007203:[[-16139.3,-3933.3,-16085.7,-3949.3],[-16084.8,-3949.7,-16063.5,-3957.5],[-16062.6,-3957.9,-16061.6,-3958.2],
    [-16004.7,-3980,-15866.5,-4035.7],[-15868.9,-4041.6,-15868.5,-4043.6],[-16142.2,-3938.3,-16140.5,-3936.5]],
  w82662880:[[-19071.2,-2320.7,-19096.3,-2309.4],[-19233.6,-2213.6,-19294.9,-2164.2]],
  w461441829:[[-18949.1,-2386,-18950.8,-2386.9],[-18952.9,-2389.8,-18953.3,-2392.2],[-19174.8,-2237.2,-19173,-2236.3]],
}

/** Metres that a fence stands inside the edge, and before the corner beside a track. */
const INSIDE=.12,CORNER=.15

/** The pieces of a fence that follows the rim of a platform the short way between two points. */
export function alongRim(points:readonly Point[],[x,z,u,v]:Brink):[Point,Point][]{
  const run=[0]
  let area=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    run.push(run[i-1]+Math.hypot(b[0]-a[0],b[2]-a[2]))
    area+=a[0]*b[2]-b[0]*a[2]
  }
  const all=run[run.length-1],turn=Math.sign(area)
  const place=(x:number,z:number)=>{
    let best=Infinity,at=0
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2]
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)
      if(d<best){best=d;at=run[i-1]+t*(run[i]-run[i-1])}
    }
    return at
  }
  let from=place(x,z),to=place(u,v)
  if((to-from+all)%all>all/2)[from,to]=[to,from]
  if(to<from)to+=all
  from+=CORNER;to-=CORNER
  const found:[Point,Point][]=[]
  // The rim begins again after its last point.
  for(const lap of [0,all])for(let i=1;i<points.length;i++){
    const l=run[i]-run[i-1],s=Math.max(from,run[i-1]+lap),e=Math.min(to,run[i]+lap)
    if(e-s<.05)continue
    const a=points[i-1],b=points[i],dx=(b[0]-a[0])/l,dz=(b[2]-a[2])/l
    const at=(k:number):Point=>{
      const t=k-lap-run[i-1]
      return [a[0]+dx*t-turn*dz*INSIDE,a[1]+(b[1]-a[1])*t/l,a[2]+dz*t+turn*dx*INSIDE]
    }
    found.push([at(s),at(e)])
  }
  return found
}
