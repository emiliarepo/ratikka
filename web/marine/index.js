import * as T from 'three'
import {vessel} from './models.js'

/** @typedef {{id:string,kind:'ferry'|'launch'|'sloop',speed:number,segments:number[][]}} Route */
/** @typedef {{x:number,z:number,heading:number,phase:number}} Pose */
/** @typedef {{time:number,clock?:number,hour:number,weather:string,season:string,night:number}} Context */

const {sin,cos,PI}=Math
/** @param {number} v @param {number} n */
const wrap=(v,n)=>v-n*Math.floor(v/n)

// Invert distance with a small monotonic table, then evaluate the actual
// checked cubic and its analytic tangent. No tile-local clocks or integrators.
/** @param {Route} route @returns {(clock:number,out:Pose)=>void} */
export function navigation({segments,speed}) {
  const count=segments.length*128
  const distance=new Float64Array(count+1)
  /** @param {number} t @param {Pose} out */
  function sample(t,out) {
    const [a,b,c,d,e,f,g,h]=segments[Math.floor(t)%segments.length]
    const u=t%1
    out.x=((a*u+c)*u+e)*u+g
    out.z=((b*u+d)*u+f)*u+h
    out.heading=-Math.atan2((3*b*u+2*d)*u+f,(3*a*u+2*c)*u+e)
  }
  const p={x:0,z:0,heading:0,phase:0}
  sample(0,p)
  for(let i=1;i<=count;i++) {
    const {x,z}=p
    sample(i/128,p)
    distance[i]=distance[i-1]+Math.hypot(p.x-x,p.z-z)
  }
  const length=distance[count]
  // Whole circuits per day so wrapped simulation clocks join at midnight.
  const rate=length*Math.round(86400*speed/length)/86400
  return (clock,out)=>{
    const t=wrap(clock,86400), tide=2*PI*t/43200
    const s=wrap(rate*t+11*sin(tide*9)+3*sin(tide*43),length)
    let i=0,j=count
    while(j-i>1) {
      const m=(i+j)>>1
      if(distance[m]<=s)i=m
      else j=m
    }
    sample((i+(s-distance[i])/(distance[j]-distance[i]))/128,out)
    const drift=.55*sin(tide*7+out.x*.007+out.z*.002)
    out.x+=sin(out.heading)*drift
    out.z+=cos(out.heading)*drift
    out.phase=t*2*PI/86400
  }
}

// Flat translucent foam just above the mirror. Vertex alpha fades to zero
// at both edges and at the tail. No displacement, depth writes or shadow.
/** @param {number} length @param {number} beam @param {T.Material} material */
function wash(length,beam,material) {
  const xyz=[],rgba=[],index=[]
  for(const side of [-2,-1,0,1,2]) {
    const crest=Math.abs(side)===2
    const base=xyz.length/3
    for(let i=0;i<=12;i++) {
      const u=i/12
      const x=length*(crest?.445-.68*u:(side?.28:-.46)-u*(side?1.32:.83))
      const z=crest?Math.sign(side)*beam*(.13+.44*(1-(1-u)**4)+.015*sin(i*3)):
        side*beam*(.39+.72*u+.024*sin(i*7))
      const width=beam*(crest?.038+.055*u:side?.04+.14*u:.14+.19*u)
      for(let j=-1;j<=1;j++) {
        xyz.push(x,crest?.045*(1-u):0,z+j*width)
        rgba.push(.73,.88,.84,j?0:Math.min(1,6*u)*(1-u)*(crest?.96:.64+.2*cos(i*4)))
      }
      if(i)for(let k=0;k<2;k++) {
        const a=base+(i-1)*3+k
        index.push(a,a+1,a+3,a+1,a+4,a+3)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  g.setIndex(index)
  const mesh=new T.Mesh(g,material)
  mesh.renderOrder=5001
  return mesh
}

/** @param {{version:number,sea:number,routes:Route[]}|undefined} data */
export function createMarine(data) {
  if(data && (data.version!==1 || !Number.isFinite(data.sea) || !Array.isArray(data.routes)))
    throw new Error('Unsupported marine data')
  for(const route of data?.routes??[]) {
    if(!['ferry','launch','sloop'].includes(route.kind) ||
       !Number.isFinite(route.speed) || route.speed<=0 ||
       !Array.isArray(route.segments) || route.segments.length<3 ||
       !route.segments.every(row=>Array.isArray(row) && row.length===8 && row.every(Number.isFinite)
         && row.slice(0,6).some(value=>value!==0)))throw new Error('Invalid marine route')
  }
  const group=new T.Group()
  group.name='Vesiliikenne'
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const foam=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide})
  foam.forceSinglePass=true
  const sea=data?.sea??0
  const boats=(data?.routes??[]).map((route,i)=>{
    const {hull,length,beam,detail}=vessel(route.kind,i,paint,light)
    const trail=wash(length,beam,foam)
    const root=new T.Group()
    root.name=route.id
    root.add(hull,trail)
    group.add(root)
    trail.position.y=.045
    return {root,hull,trail,detail,route,locate:navigation(route),pose:{x:0,z:0,heading:0,phase:0}}
  })
  /** @param {Context} ctx @param {T.Vector3} eye */
  function update(ctx,eye) {
    group.visible=ctx.season!=='winter'
    if(!group.visible)return
    const night=ctx.night??0
    const rough=ctx.weather==='rain'||ctx.weather==='snow'
    foam.opacity=(rough?.55:.82)*(1-.9*night)
    light.color.setRGB(.018+night*1.6,.062+night*1.54,.12+night*1.42)
    for(const {root,hull,trail,detail,route,locate,pose} of boats) {
      locate(ctx.clock??ctx.time,pose)
      const d2=(pose.x-eye.x)**2+(pose.z-eye.z)**2
      const sail=route.kind==='sloop', ferry=route.kind==='ferry'
      root.visible=d2<(ferry?2100:1250)**2 && !(sail&&(rough||ctx.hour<6||ctx.hour>=22))
      if(!root.visible)continue
      detail(d2<(ferry?340:170)**2)
      root.position.set(pose.x,sea,pose.z)
      root.rotation.y=pose.heading
      const phase=pose.phase*17441+pose.x*.019+pose.z*.01
      const chop=(rough?1.48:1)*(ferry?.57:1)
      hull.position.y=.038*chop*sin(phase)
      hull.rotation.x=.021*chop*sin(pose.phase*13711+pose.z*.02)+(sail?.074:0)
      hull.rotation.z=.008*chop*cos(phase)
      trail.visible=d2<640**2
      trail.scale.z=1+.037*sin(phase)
    }
  }
  function dispose() {
    group.removeFromParent()
    group.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose()})
    group.clear()
    paint.dispose()
    light.dispose()
    foam.dispose()
  }
  return {group,update,dispose}
}
