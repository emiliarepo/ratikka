import {CanvasTexture,Group,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'

const ink=0x232b30,steel=0xa7acaa,glass=0xa3bdbe
const light=[1.43,1.43,1.43,1.43]

// Photo study of B looking out to Sammonsilta. The plane follows the
// mapped deck's tangent. Its caller supplies a study height, never DEM.
export function sammonsilta(door:Point,next:Point){
  const length=Math.hypot(next[0]-door[0],next[2]-door[2])
  const tx=(next[0]-door[0])/length,tz=(next[2]-door[2])/length
  const transform=([x,y,z]:Point):Point=>[door[0]+x*tx-z*tz,door[1]+y,door[2]+x*tz+z*tx]
  const group=new Group(),b=new Batch(transform),box=b.box.bind(b)
  const width=2.57,depth=5.1,up=3.48
  box((depth-.18)/2,-.18,0,depth+.19,.18,width*2,0xc0ad8e)
  box(2.94,.008,0,2.4,.021,3.54,0x444440)
  box(0,.01,0,.37,.025,3.31,steel)
  box(depth/2,up,0,depth,.117,width*2,ink)
  for(const s of [-1,1]){
    const z=s*width
    b.quad([0,0,z],[depth,0,z],[depth,up,z],[0,up,z],glass,[.64,.52,.86,.92])
    const edge=z-s*.014
    for(let i=1;i<=5;i++)box(i*depth/6,0,z-s*.016,.021,up,.049,steel)
    box(depth/2,.006,z-s*.026,depth,.091,.073,0x756d61)
    box(depth/2,2.67,z-s*.03,depth,.062,.047,ink)
    b.quad([.56,2.51,edge],[depth,2.51,edge],[depth,2.54,edge],[.56,2.54,edge],0xb8c6c6,[.43,.74,.58,.67])
    for(let j=0;j<20;j++)box(depth/2,up-.052,z-s*.021*j,depth,.041,.016,0x566268)
    box(.116,.013,s*1.065,.149,2.79,.084,steel)
    box(.104,.025,s*.524,.087,2.614,.043,steel)
    // Keep an open leaf next to a shallow reflected sidelight.
    const a=1.073*s,c=2.48*s
    b.quad([.015,.082,a],[.015,.082,c],[.015,2.72,c],[.015,2.72,a],0x769ca3,[.45,.29,1.13,.94])
    b.quad([.044,.33,a],[.044,.33,a+.16*s],[.044,2.63,c-.19*s],[.044,2.63,c-.35*s],0xc9d8d6)
    box(.006,1.04,s*.598,.045,.04,.47,steel)
  }
  for(const x of [.78,2.52,4.36])b.quad([x-.052,up-.066,-2.36],[x+.052,up-.066,-2.36],
    [x+.052,up-.066,2.36],[x-.052,up-.066,2.36],0xf1eddc,light)
  // Don't seal the view behind the doors with a fake tunnel wall.
  // A bounded fragment of the photographed bridge screen sits to each
  // side of the open view (not an assertion of its surveyed footprint).
  box(-2.39,-.11,0,4.52,.11,3.05,0x899e9b)
  for(const s of [-1,1]){
    const z=s*1.548
    box(-2.36,.017,z,4.38,.092,.073,steel)
    box(-2.36,1.473,z,4.38,.065,.09,steel)
    for(let i=0;i<7;i++){
      const n=-.42-i*.57
      box(n,.094,z,.065,1.38,.082,steel)
      for(let j=0;j<3;j++){
        const y=.18+.417*j,r=.14
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4,d=(k+1)*Math.PI/4
          const p=(a:number,r:number):Point=>[n+r*Math.cos(a),y+r*Math.sin(a),z]
          const rim=(a:number)=>.277/Math.max(Math.abs(Math.cos(a)),.99*Math.abs(Math.sin(a)))
          b.quad(p(a,r),p(d,r),p(d,rim(d)),p(a,rim(a)),
            (i+j)%3===0?0x637b5d:0x537a68,[.82,.77,1.03,1.1])
        }
      }
    }
  }
  box(.074,2.77,0,.241,.494,3.38,ink)
  for(const s of [-1,1])box(.075,3.264,s*1.22,.041,up-3.264,.043,steel)
  const placard=document.createElement('canvas')
  placard.width=1024;placard.height=176
  const c=placard.getContext('2d')!
  c.fillStyle='#0077bb';c.fillRect(0,0,1024,176)
  c.fillStyle='#e6f4fb';c.fillRect(0,31,1024,3)
  c.fillStyle='#fff'
  c.font='bold 92px Arial';c.fillText('↑',45,126,133)
  c.font='bold 53px Arial';c.fillText('Ulos B    Sammonsilta',193,91,799)
  c.font='40px Arial';c.fillText('Utgång     Sampobron',195,142,789)
  const texture=new CanvasTexture(placard);texture.colorSpace=SRGBColorSpace
  const label=new Batch(transform,texture), x=.201
  label.quad([x,2.805,1.64],[x,2.805,-1.64],[x,3.23,-1.64],[x,3.23,1.64],0xffffff)
  const release=[b.finish(group),label.finish(group)]
  return {group,dispose(){for(const f of release)f();texture.dispose();group.clear()}}
}
