// The vehicle step of the flow layer. Every array is flat, so the loops
// allocate nothing and can be compared with other compilers one to one.
// Distances run along a link, a lane or a turn sampled at even spacing.
export interface Links {
  first:Int32Array      // first sample
  count:Int32Array      // number of intervals
  length:Float32Array
  x:Float32Array
  y:Float32Array
  z:Float32Array
  v:Float32Array        // speed that still allows for the bends ahead
}
export interface Cars {
  link:Int32Array       // -1 for a free slot
  s:Float64Array
  v:Float64Array
  next:Float64Array     // speed at the end of this step
  half:Float32Array     // half the length of the vehicle
  top:Float32Array      // share of the speed limit this driver keeps
  pull:Float32Array     // acceleration in the clear
  ahead:Int32Array      // vehicle in front on the same link, or -1
  cap:Float32Array      // speed limit carried back from the links ahead
  brake:Float32Array    // interaction term of anything ahead of this link
}
export const reaction=1.25,standing=2,hardest=6
const softness=2*Math.sqrt(1.6*2)

// Intelligent driver model: the square of wanted over actual space.
export function term(v:number,gap:number,lead:number){
  const want=standing+Math.max(0,v*reaction+v*(v-lead)/softness),room=gap>.1?gap:.1
  return want*want/(room*room)
}

export function drive(c:Cars,l:Links,n:number,dt:number,/** Share of their usual speed that all drivers keep. */pace=1){
  const {link,s,v,next,half,top,pull,ahead,cap,brake}=c,{first,count,length,v:limit}=l
  for(let i=0;i<n;i++){
    const k=link[i]
    if(k<0)continue
    const f=s[i]*count[k]/length[k],j=Math.min(count[k]-1,Math.max(0,Math.floor(f))),p=first[k]+j,t=f-j
    let goal=(limit[p]+(limit[p+1]-limit[p])*t)*top[i]*pace
    if(cap[i]<goal)goal=cap[i]
    if(goal<.3)goal=.3
    const q=v[i]/goal
    let press=brake[i]
    const a=ahead[i]
    if(a>=0){
      const own=term(v[i],s[a]-s[i]-half[a]-half[i],v[a])
      if(own>press)press=own
    }
    let gain=pull[i]*(1-q*q*q*q-press)
    if(gain<-hardest)gain=-hardest
    // Above the limit ease off instead of braking as if for a wall.
    if(q>1&&press<1&&gain<-2.4)gain=-2.4
    const speed=v[i]+gain*dt
    next[i]=speed>0?speed:0
  }
  for(let i=0;i<n;i++){
    if(link[i]<0)continue
    v[i]=next[i]
    s[i]+=next[i]*dt
  }
}

// Position and heading at a distance along one link: x, y, z, tx, ty, tz.
export function pose(l:Links,k:number,s:number,out:Float32Array|Float64Array,o:number){
  const f=s*l.count[k]/l.length[k],j=Math.min(l.count[k]-1,Math.max(0,Math.floor(f))),p=l.first[k]+j,t=f-j
  const {x,y,z}=l,dx=x[p+1]-x[p],dy=y[p+1]-y[p],dz=z[p+1]-z[p],d=1/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1)
  out[o]=x[p]+dx*t;out[o+1]=y[p]+dy*t;out[o+2]=z[p]+dz*t
  out[o+3]=dx*d;out[o+4]=dy*d;out[o+5]=dz*d
}
