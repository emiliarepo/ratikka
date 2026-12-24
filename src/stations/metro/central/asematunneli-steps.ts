import type {Group} from 'three'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {asemaLevel,edgeWest,piers,ramps,steps,UPPER,type XY} from './asematunneli-plan.js'

const tread=0xada79c,riser=0x6d675f,nosing=0xcdc6b8,brass=0x96704a,joint=0x1e130a,dark=0x2a211a
type Place=(at:XY,height?:number)=>Point

/** The brass wall between the steps and a ramp: round at both ends, with upright bars where the steps begin. */
function pier(g:Batch,metal:Batch,p:Place,[west,east]:XY,outside:-1|1,low:number,high:number){
  const r=(east-west)/2,x=(west+east)/2,round=22
  const side=(s:number):XY[]=>[[x+s*r,piers.north+r],[x+s*r,piers.south-r]]
  const end=(z:number,s:number)=>Array.from({length:round+1},(_,i):XY=>{
    const a=Math.PI*i/round
    return [x-s*r*Math.cos(a),z+s*r*Math.sin(a)]
  })
  const [[,,],b]=[side(-1),side(1)]
  // From the north-west corner round the south end and back over the north one.
  const ring=[...side(-1).flatMap(([u,v],i,[a,c])=>i?[[u,v] as XY]:Array.from({length:12},(_,k):XY=>[u,a[1]+(c[1]-a[1])*k/12])),
    ...end(piers.south-r,1).slice(1,-1),...b.slice().reverse().flatMap(([u,v],i,[a,c])=>i?[[u,v] as XY]:Array.from({length:12},(_,k):XY=>[u,a[1]+(c[1]-a[1])*k/12])),
    ...end(piers.north+r,-1).slice(1,-1)]
  const away=([u,v]:XY,by:number):XY=>{
    const cz=Math.max(piers.north+r,Math.min(piers.south-r,v)),dx=u-x,dz=v-cz,n=Math.hypot(dx,dz)
    return [u+dx/n*by,v+dz/n*by]
  }
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length],z=(a[1]+b[1])/2,top=z<steps.north?high:low
    const base=z<steps.north?UPPER:0,face=(from:number,to:number,by=0)=>
      metal.quad(p(away(a,by),from),p(away(b,by),from),p(away(b,by),to),p(away(a,by),to),brass,[.8,.8,1,1])
    if(z<222){
      g.quad(p(a,base),p(b,base),p(b,top),p(a,top),dark,[.7,.7,.9,.9])
      const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.1))
      for(let k=0;k<n;k++){
        const at=(t:number,by:number):XY=>away([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],by)
        metal.quad(p(at((k+.2)/n,.45),base),p(at((k+.62)/n,.45),base),p(at((k+.62)/n,.45),top),p(at((k+.2)/n,.45),top),brass)
      }
      continue
    }
    face(base,.14,.3)
    metal.quad(p(away(a,.3),.14),p(away(b,.3),.14),p(b,.14),p(a,.14),brass)
    face(.14,top)
  }
  // Broad sheets with flat joints: along both sides, where they begin to turn and in the middle of the round end.
  const seam=([u,v]:XY,tx:number,tz:number)=>{
    const q=(t:number):XY=>away([u+tx*t,v+tz*t],.05)
    g.quad(p(q(-.08),.14),p(q(.08),.14),p(q(.08),low),p(q(-.08),low),joint)
  }
  for(const s of [-1,1])for(const z of [222.1,230.2,piers.south-r])seam([x+s*r,z],0,1)
  seam([x,piers.south],1,0)
  // A wide brass band to hold on to, beside the steps and round the end.
  const hold=(z:number)=>Math.max(0,Math.min(UPPER,UPPER*(steps.south-z)/(steps.south-steps.north)))+.94
  const along=[...side(outside).flatMap(([u,v],i,[a,c])=>i?[[u,v] as XY]:Array.from({length:8},(_,k):XY=>[u,a[1]+4+(c[1]-a[1]-4)*k/8])),
    ...(outside<0?end(piers.south-r,1).slice(1):end(piers.south-r,1).reverse().slice(1))]
  for(const [i,a] of along.slice(0,-1).entries()){
    const b=along[i+1],u=away(a,.9),v=away(b,.9),h=hold(a[1]),k=hold(b[1])
    metal.quad(p(u,h-.16),p(v,k-.16),p(v,k),p(u,h),0xb08a5e)
    metal.quad(p(a,h),p(b,k),p(v,k),p(u,h),0xc29a6a)
    g.quad(p(a,h-.16),p(b,k-.16),p(v,k-.16),p(u,h-.16),0x3a2614)
  }
}

/** The broad steps and the ramps up to the higher floor, with the brass walls between them. */
export function drawAscent(g:Batch,metal:Batch,p:Place,low:number,high:number){
  for(const [a,b] of steps.flights){
    const n=Math.ceil((b-a)/16),at=(i:number)=>a+(b-a)*i/n
    for(let i=0;i<steps.risers;i++){
      const z=steps.north+i*steps.tread,top=UPPER-i*steps.rise,foot=top-steps.rise
      for(let k=0;k<n;k++){
        const l=at(k),r=at(k+1),worn=.9+.08*Math.sin(k*2.7+i*1.3)
        g.quad(p([l,z],foot),p([r,z],foot),p([r,z],top),p([l,z],top),riser,[.62,.62,.95,.95])
        g.quad(p([l,z-.42],top+.004),p([r,z-.42],top+.004),p([r,z],top+.004),p([l,z],top+.004),nosing)
        if(i<steps.risers-1)g.quad(p([l,z],foot),p([r,z],foot),p([r,z+steps.tread],foot),p([l,z+steps.tread],foot),tread,[.72*worn,.72*worn,worn,worn])
      }
    }
  }
  for(const [i,[a,b]] of ramps.lanes.entries()){
    const n=8,z=(k:number)=>steps.north+(ramps.south-steps.north)*k/n
    for(let k=0;k<n;k++)g.quad(p([a,z(k)],asemaLevel(a,z(k))),p([b,z(k)],asemaLevel(b,z(k))),
      p([b,z(k+1)],Math.max(0,asemaLevel(b,z(k+1)-1e-6))),p([a,z(k+1)],Math.max(0,asemaLevel(a,z(k+1)-1e-6))),k%2?0x7c7871:0x827d76)
    // A dark railing from the brass wall down to the foot of the ramp.
    const x=i?b:a,h=(v:number)=>asemaLevel(x,v-1e-6),from=piers.south-5,to=ramps.south-1.2
    g.quad(p([x,from],0),p([x,to],0),p([x,to],h(to)+.86),p([x,from],h(from)+.86),0x25262a,[.7,.7,1,1])
    for(const [lift,colour] of [[.86,0x8f9496],[.95,0xb9bdbe]] as const)
      g.quad(p([x-.4,from],h(from)+lift),p([x+.4,from],h(from)+lift),p([x+.4,to],h(to)+lift),p([x-.4,to],h(to)+lift),colour)
  }
  // The floor goes on round the ends of the brass walls.
  for(const [a,b] of piers.sides)for(const [from,to,y,colour] of [[piers.north,steps.north,UPPER,0x9c968c],[steps.south,piers.south,0,0x5b5a5b]] as const)
    g.quad(p([a,from],y),p([b,from],y),p([b,to],y),p([a,to],y),colour)
  pier(g,metal,p,piers.sides[0],-1,low,high)
  pier(g,metal,p,piers.sides[1],1,low,high)
  // The ceiling over the higher floor begins above a beam along the first step.
  for(const [z,from,to,shade] of [[steps.north,low-.14,high,.78],[steps.north+4,low-.14,low,1]] as const)
    g.quad(p([edgeWest,z],from),p([703,z],from),p([703,z],to),p([edgeWest,z],to),0xd9d4ca,[shade,shade,shade,shade])
  g.quad(p([edgeWest,steps.north],low-.14),p([703,steps.north],low-.14),p([703,steps.north+4],low-.14),p([edgeWest,steps.north+4],low-.14),0xb9b4aa,[.8,.8,.8,.8])
}

/** Round lit pictures on the brass walls. The drawings are the game's own: mitten, tram, fish, moon and cup. */
const pictures:readonly ((c:CanvasRenderingContext2D)=>void)[]=[
  c=>{
    c.fillStyle='#ffb25a'
    c.beginPath();c.ellipse(-4,-6,17,25,0,0,7);c.ellipse(17,2,7,14,.6,0,7);c.fill()
    c.fillStyle='#fff3da';c.fillRect(-22,20,36,12)
  },
  c=>{
    c.fillStyle='#7fe08a'
    c.beginPath();c.roundRect(-34,-16,68,34,7);c.fill()
    c.fillStyle='#17181b';for(const x of [-28,-9,10])c.fillRect(x,-10,16,13)
    c.fillStyle='#7fe08a';for(const x of [-18,18]){c.beginPath();c.arc(x,22,6,0,7);c.fill()}
    c.fillRect(-2,-28,4,14);c.fillRect(-14,-30,28,4)
  },
  c=>{
    c.fillStyle='#8fd6ff'
    c.beginPath();c.ellipse(-6,0,26,14,0,0,7);c.moveTo(16,0);c.lineTo(36,-15);c.lineTo(36,15);c.fill()
    c.fillStyle='#17181b';c.beginPath();c.arc(-20,-3,3,0,7);c.fill()
  },
  c=>{
    c.fillStyle='#ffe27a';c.beginPath();c.arc(0,0,29,0,7);c.fill()
    c.fillStyle='#17181b';c.beginPath();c.arc(13,-8,25,0,7);c.fill()
  },
  c=>{
    c.fillStyle='#fff3da';c.beginPath();c.roundRect(-24,-10,38,34,8);c.fill()
    c.strokeStyle='#fff3da';c.lineWidth=5;c.beginPath();c.arc(16,5,10,-1.4,1.4);c.stroke()
    c.lineWidth=4;for(const x of [-14,0]){c.beginPath();c.moveTo(x,-17);c.quadraticCurveTo(x+8,-24,x,-32);c.stroke()}
  },
]
export function ascentPictures(metal:Batch,group:Group,p:Place){
  if(typeof document==='undefined')return ()=>{}
  const map=batchArtwork(pictures.length*128,128,c=>{
    c.fillStyle='#17181b'
    c.fillRect(0,0,pictures.length*128,128)
    for(const [i,draw] of pictures.entries()){
      c.save()
      c.translate(i*128+64,64)
      draw(c)
      c.restore()
    }
  })
  const lit=new Batch(q=>q,map),r=.21,wide=.096,n=40
  for(const [x,out] of [[piers.sides[0][0],-1],[piers.sides[1][1],1]] as const)for(const i of pictures.keys()){
    const z=223.6+i*4.5,h=2.42,front=x+out*1.45
    const at=(u:number,k:number):Point=>p([u,z+r/wide*Math.cos(k*2*Math.PI/n)],h+r*Math.sin(k*2*Math.PI/n))
    for(let k=0;k<n;k++){
      const light=.75+.4*Math.sin(k*2*Math.PI/n)
      metal.quad(at(x,k),at(x,k+1),at(front,k+1),at(front,k),0x9c7850,[light,light,light*1.15,light*1.15])
    }
    const corner=(a:number,b:number)=>p([front+out*.05,z+a*r*.72/wide],h+b*r*.72)
    for(let k=0;k<n;k++)lit.quad(at(front,k),at(front,k+1),p([front,z],h),p([front,z],h),0xffffff,[1.15,1.15,1.15,1.15],.004,0,.02,.002)
    lit.quad(corner(out,-1),corner(-out,-1),corner(-out,1),corner(out,1),0xffffff,[1.15,1.15,1.15,1.15],(i+1)/pictures.length,1,0,i/pictures.length)
  }
  const release=lit.finish(group)
  return ()=>{release();map.dispose()}
}
