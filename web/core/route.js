// Engine-free path math. Distances are horizontal metres from the start of the
// extended geometry. A tram's reference position is its longitudinal centre.
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
export const mix=(a,b,t)=>a+(b-a)*t
export const mod=(a,n)=>((a%n)+n)%n
export const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t))
export const approach=(v,t,step)=>v+clamp(t-v,-step,step)
export const TAU=Math.PI*2
export const angle=(a,b)=>mod(b-a+Math.PI,TAU)-Math.PI
export const kmh=speed=>Math.abs(speed)*3.6
export const pad=n=>String(Math.floor(n)).padStart(2,'0')
export const clock=sec=>pad(mod(Math.floor(sec/3600),24))+':'+pad(mod(Math.floor(sec/60),60))

export class Route {
  constructor(key,data,bridges=[]){
    Object.assign(this,data)
    this.key=key
    this.step=this.length/(this.points.length-1)
    this.serviceCount=data.serviceCount??this.stops.length
    this.bridgeRanges=bridges.flatMap(bridge=>{
      const [a,b]=bridge.ranges?.[key]??(key==='12-0'?[bridge.s0,bridge.s1]:key==='12-1'?[bridge.r0,bridge.r1]:[])
      return Number.isFinite(a)&&Number.isFinite(b)?[{...bridge,a,b}]:[]
    }).sort((a,b)=>a.a-b.a)
    this.bearings=new Float64Array(this.points.length)
    this.grades=new Float64Array(this.points.length)
    this.curves=new Float64Array(this.points.length)
    for(let i=0;i<this.points.length;i++){
      const lo=Math.max(0,i-2),hi=Math.min(this.points.length-1,i+2),a=this.points[lo],b=this.points[hi]
      this.bearings[i]=Math.atan2(b[0]-a[0],-(b[2]-a[2]))
      this.grades[i]=(b[1]-a[1])/((hi-lo)*this.step)
    }
    for(let i=0;i<this.points.length;i++){
      const lo=Math.max(0,i-3),hi=Math.min(this.points.length-1,i+3)
      this.curves[i]=angle(this.bearings[lo],this.bearings[hi])/((hi-lo)*this.step)
    }
  }

  pose(s,lateral=0){
    const t=clamp(s/this.step,0,this.points.length-1)
    const i=Math.min(Math.floor(t),this.points.length-2),j=i+1,u=t-i
    const a=this.points[i],b=this.points[j]
    const bearing=this.bearings[i]+angle(this.bearings[i],this.bearings[j])*u
    const tx=Math.sin(bearing),tz=-Math.cos(bearing)
    const over=s-t*this.step
    const grade=mix(this.grades[i],this.grades[j],u)
    return {
      x:mix(a[0],b[0],u)-tz*lateral+tx*over,y:mix(a[1],b[1],u)+over*grade,z:mix(a[2],b[2],u)+tx*lateral+tz*over,
      tx,tz,bearing,grade,curvature:mix(this.curves[i],this.curves[j],u),limit:this.speed[Math.round(t)]
    }
  }

  nearest(x,z,lo=0,hi=this.length){
    const first=Math.max(0,Math.floor(lo/this.step)),last=Math.min(this.points.length-1,Math.ceil(hi/this.step))
    let dst=Infinity,s=lo
    for(let i=first;i<last;i++){
      const [ax,,az]=this.points[i],b=this.points[i+1],dx=b[0]-ax,dz=b[2]-az
      const u=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1)
      const d=(ax+dx*u-x)**2+(az+dz*u-z)**2
      if(d<dst){dst=d;s=(i+u)*this.step}
    }
    const p=this.pose(s)
    return {...p,s,distance:Math.sqrt(dst),lateral:(x-p.x)*(-p.tz)+(z-p.z)*p.tx}
  }

  bridgeAt(s){
    return this.bridgeRanges.find(b=>s>=b.a && s<=b.b)
  }

  atStop(s,radius=5.5){
    return this.stops.findIndex(stop=>Math.abs(stop.s-s)<radius)
  }

  next(s,direction=1){
    if(direction<0){
      for(let i=this.stops.length-1;i>=0;i--)if(this.stops[i].s<s-3)return i
      return 0
    }
    const n=this.stops.findIndex(p=>p.s>s+3)
    return n<0?this.stops.length-1:n
  }

  sections(s,lengths){
    // Use end-to-end chords, keeping every articulation coincident on bends.
    let at=s+lengths.reduce((sum,n)=>sum+n,0)*.5
    let nose=this.pose(at)
    const result=[]
    for(const len of lengths){
      let step=len,tail
      for(let j=0;j<3;j++){
        tail=this.pose(at-step)
        step+=len-Math.hypot(nose.x-tail.x,nose.y-tail.y,nose.z-tail.z)
      }
      const dx=nose.x-tail.x,dz=nose.z-tail.z
      result.push({x:(nose.x+tail.x)*.5,y:(nose.y+tail.y)*.5,z:(nose.z+tail.z)*.5,
        yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(nose.y-tail.y,Math.hypot(dx,dz))})
      at-=step
      nose=tail
    }
    return result
  }
}

export function routesFrom(data){
  if(data.version!==1)throw Error('Unsupported city path version')
  return Object.fromEntries(Object.entries(data.routes).map(([k,r])=>[k,new Route(k,data.turns?.[k]?.connector?{...r,serviceCount:r.stops.length-1}:r,data.bridges)]))
}
