/** One upright block: its middle, the direction of its length, half its length
 * and width, and the heights between which it is solid. */
export const BLOCK=8
const CELL=1,MOST=6
/** Blocks stay this far inside the surface that is drawn, in metres. */
const TRIM=.1

/** Upright blocks that lie wholly inside a closed house. A line of sight through
 * one of them has to cross the surface of the house. Passages, courtyards and
 * whatever has no roof are left out. Triangles are in centimetres. */
export function blocksOf(tri:ArrayLike<number>,x0=0,z0=0){
  // The house's own direction, from the lengths of its walls.
  let c4=0,s4=0
  const count=tri.length/9,steep=new Uint8Array(count)
  for(let t=0;t<count;t++){
    const q=t*9
    const ux=tri[q+3]-tri[q],uy=tri[q+4]-tri[q+1],uz=tri[q+5]-tri[q+2]
    const vx=tri[q+6]-tri[q],vy=tri[q+7]-tri[q+1],vz=tri[q+8]-tri[q+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,flat=Math.hypot(nx,nz)
    if(Math.abs(ny)>.05*flat)continue
    steep[t]=1
    if(!flat)continue
    const c=nx/flat,s=nz/flat,c2=c*c-s*s,s2=2*c*s
    c4+=(c2*c2-s2*s2)*flat;s4+=2*c2*s2*flat
  }
  const angle=Math.atan2(s4,c4)/4,ax=Math.cos(angle),az=Math.sin(angle)
  const u=new Float64Array(count*3),w=new Float64Array(count*3)
  let u0=Infinity,u1=-Infinity,w0=Infinity,w1=-Infinity
  for(let i=0;i<u.length;i++){
    const x=tri[i*3]*.01,z=tri[i*3+2]*.01,a=u[i]=x*ax+z*az,b=w[i]=z*ax-x*az
    if(a<u0)u0=a
    if(a>u1)u1=a
    if(b<w0)w0=b
    if(b>w1)w1=b
  }
  const long=Math.max(u1-u0,w1-w0),blocks:number[]=[]
  if(!(long>4)||long>400)return blocks
  const size=Math.max(CELL,long/120),nu=Math.ceil((u1-u0)/size),nw=Math.ceil((w1-w0)/size)
  const floor=new Float32Array(nu*nw).fill(-Infinity),roof=new Float32Array(nu*nw).fill(Infinity)
  let floored=false
  for(let t=0;t<count;t++){
    const q=t*9,i=t*3
    const au=u[i],aw=w[i],bu=u[i+1]-au,bw=w[i+1]-aw,cu=u[i+2]-au,cw=w[i+2]-aw,ay=tri[q+1]*.01,by=tri[q+4]*.01-ay,cy=tri[q+7]*.01-ay
    const least=Math.min(0,by,cy)+ay,most=Math.max(0,by,cy)+ay,area=bu*cw-bw*cu
    // Turning the plan leaves the side on which a triangle faces up.
    const up=area<0,gu=area?(by*cw-cy*bw)/area:0,gw=area?(cy*bu-by*cu)/area:0
    const i0=Math.max(0,Math.floor((Math.min(0,bu,cu)+au-u0)/size-.01)),i1=Math.min(nu-1,Math.floor((Math.max(0,bu,cu)+au-u0)/size+.01))
    const k0=Math.max(0,Math.floor((Math.min(0,bw,cw)+aw-w0)/size-.01)),k1=Math.min(nw-1,Math.floor((Math.max(0,bw,cw)+aw-w0)/size+.01))
    const half=size*.51
    for(let k=k0;k<=k1;k++)for(let j=i0;j<=i1;j++){
      const pu=u0+(j+.5)*size-au,pw=w0+(k+.5)*size-aw
      if(apart(pu,pw,half,0,0,bu,bw,cu,cw)||apart(pu,pw,half,bu,bw,cu,cw,0,0)||apart(pu,pw,half,cu,cw,0,0,bu,bw))continue
      const n=k*nu+j
      // A wall, or an edge on, goes through this cell. One that starts at the foot of the house leaves nothing of it. That of a chimney or a
      // dormer starts at the roof, and the house below it is as solid as ever.
      if(steep[t]||!area){roof[n]=Math.min(roof[n],least);continue}
      const y=ay+gu*pu+gw*pw,slope=(Math.abs(gu)+Math.abs(gw))*half
      if(up)roof[n]=Math.min(roof[n],Math.max(least,y-slope))
      else{floored=true;floor[n]=Math.max(floor[n],Math.min(most,y+slope))}
    }
  }
  // Plain extrusions have no floor. Their walls reach the ground, so a line of
  // sight could only come in below them through it. Stay a metre clear.
  if(!floored){
    let foot=Infinity
    for(let i=1;i<tri.length;i+=3)if(tri[i]<foot)foot=tri[i]
    foot=foot*.01+1
    for(let n=0;n<floor.length;n++)if(floor[n]===-Infinity)floor[n]=foot
  }
  const solid=(n:number,lo:number,hi:number)=>floor[n]<=lo&&floor[n]>-Infinity&&roof[n]>=hi&&roof[n]<Infinity
  const left=new Uint8Array(nu*nw)
  const tops:number[]=[],feet:number[]=[]
  for(let n=0;n<left.length;n++)if(floor[n]>-Infinity&&roof[n]<Infinity&&roof[n]-floor[n]>=3){left[n]=1;tops.push(roof[n]);feet.push(floor[n])}
  if(tops.length<9)return blocks
  tops.sort((a,b)=>a-b);feet.sort((a,b)=>a-b)
  const pick=(a:number[],f:number)=>a[Math.floor((a.length-1)*f)]
  const lows=[...new Set([pick(feet,.1),pick(feet,.9)].map(y=>y+.05))],highs=[...new Set([.05,.4,.8].map(f=>pick(tops,f)-.05))]
  const run=new Int32Array(nu)
  for(let turn=0;turn<MOST;turn++){
    let best=0,at:number[]|undefined
    for(const lo of lows)for(const hi of highs){
      if(hi-lo<3)continue
      // The largest rectangle of cells not yet in a block.
      run.fill(0)
      for(let k=0;k<nw;k++){
        for(let j=0;j<nu;j++)run[j]=left[k*nu+j]&&solid(k*nu+j,lo,hi)?run[j]+1:0
        for(let j=0;j<nu;j++){
          if(!run[j]||j+1<nu&&run[j+1]>=run[j])continue
          for(let least=run[j],e=j;e>=0&&run[e];e--){
            if(run[e]<least)least=run[e]
            const wide=j-e+1,score=(wide*least)**.5*(wide+least)*(hi-lo)
            if(wide>=3&&least>=3&&score>best){best=score;at=[e,j,k-least+1,k,lo,hi]}
          }
        }
      }
    }
    if(!at)break
    let [j0,j1,k0,k1]=at
    const lo=at[4],hi=at[5]
    // Reach into the neighbouring blocks, so that no seam stays open.
    const row=(k:number)=>{if(k<0||k>=nw)return false;for(let j=j0;j<=j1;j++)if(!solid(k*nu+j,lo,hi))return false;return true}
    const column=(j:number)=>{if(j<0||j>=nu)return false;for(let k=k0;k<=k1;k++)if(!solid(k*nu+j,lo,hi))return false;return true}
    while(row(k0-1))k0--
    while(row(k1+1))k1++
    while(column(j0-1))j0--
    while(column(j1+1))j1++
    for(let k=k0;k<=k1;k++)left.fill(0,k*nu+j0,k*nu+j1+1)
    const mu=u0+(j0+j1+1)/2*size,mw=w0+(k0+k1+1)/2*size
    blocks.push(mu*ax-mw*az+x0,mu*az+mw*ax+z0,ax,az,(j1-j0+1)/2*size-TRIM,(k1-k0+1)/2*size-TRIM,lo+TRIM,hi-TRIM)
  }
  return blocks
}

/** Whether edge a–b of a triangle, whose third corner is c, keeps a square wholly on its other side. */
function apart(x:number,y:number,half:number,ax:number,ay:number,bx:number,by:number,cx:number,cy:number){
  let nx=ay-by,ny=bx-ax
  if(!nx&&!ny)return false
  const inner=nx*(cx-ax)+ny*(cy-ay)
  // Three corners in line have two outer sides.
  if(Math.abs(inner)<1e-9)return Math.abs(nx*(x-ax)+ny*(y-ay))>(Math.abs(nx)+Math.abs(ny))*half
  if(inner<0){nx=-nx;ny=-ny}
  return nx*(x-ax)+ny*(y-ay)<-(Math.abs(nx)+Math.abs(ny))*half
}
