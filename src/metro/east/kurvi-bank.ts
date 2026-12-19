import {BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3} from 'three'
import type { FlightSpan, TicketHall } from '../passage/hall.js'
import type { Batch } from '../stations/frame.js'

const steel=0x9ca5a6, ink=0x23272e, guide=0x403b40
const paper=0xfffaeb, light=[1.54,1.54,1.54,1.54]
const basalt=0x544943, limestone=0xa79d91, soffit=0xbfb8ab
const yellow=0xf5ae13,orange=0xe54628

// The diagonal fare line, three-lane metal bank and the warm platform
// approach are seen as a single composition. No extra narrowing bulkhead.
export function kurviGallery(h:TicketHall,f:FlightSpan,end:number,plain:Batch,tiles:Batch) {
  const box=plain.box.bind(plain), w=h.halfWidth, y=h.ceiling
  const top=f.s, bottom=top+f.run
  const sides=[-1,1]
  function strip(x:number,u:number,t:number,l:number,r:number,c:number,lit=false) {
    plain.quad([x,t,l],[x,t,r],[u,t,r],[u,t,l],c,lit?light:undefined)
  }
  // Faceted turn. Subdivide every surface on the same stations so the
  // analytic centreline and the outside edge cannot drift apart.
  function section(start:number,stop:number,kind:'turn'|'shaft'|'approach'){
    const turn=kind==='turn', shaft=kind==='shaft'
    const count=Math.ceil((stop-start)/(turn?.196:.42)), step=(stop-start)/count
    for(let i=0;i<count;i++){
      const x=start+i*step,u=x+step
      const shade=(a:number)=>(shaft?.57:.97)-.19*Math.sin(a*Math.PI/3.52)**2
      const l=shade(x),r=shade(u)
      const floor=turn?0x777579:0xafa9a4
      if(shaft)strip(x,u,-.25,-w,w,ink)
      else tiles.quad([x,0,-w],[x,0,w],[u,0,w],[u,0,-w],floor,[l,l,r,r],w/2.4,step/4.8,x/4.8)
      if(turn&&u<top-2)strip(x,u,.004,-.14,.14,guide)
      plain.quad([x,y,-w],[x,y,w],[u,y,w],[u,y,-w],turn?soffit:0x444348,[l,l,r,r])
      for(const s of sides){
        const z=w*s
        function face(t:number,b:number,c:number,shade:number){
          plain.quad([x,t,z],[u,t,z],[u,b,z],[x,b,z],c,[l*shade,r*shade,r,l])
        }
        if(turn){
          face(0,y,s<0?limestone:basalt,.61)
          if(i%7===0)plain.quad([x,0,z-s*.016],[x+.017,0,z-s*.016],
            [x+.017,y,z-s*.016],[x,y,z-s*.016],0x383435)
        }else if(shaft){
          face(-.31,y,0x35414b,.45)
          const d=s*(w-.61)
          plain.quad([x,.11,d],[u,.11,d],[u,2.81,d],[x,2.81,d],0x55646a,[.26,.27,.87,.81])
          strip(x,u,.41,d-.055,d+.055,steel)
          strip(x,u,2.62,d-.055,d+.055,steel)
          if(i%3===0)box(x,.12,d,.052,2.71,.085,steel)
        }else{
          face(0,.41,0x686467,.47)
          face(.41,2.63,yellow,.66)
          face(2.63,2.82,paper,.88)
          face(2.82,3.04,orange,.93)
          face(3.04,y,ink,.73)
          for(const t of [.41,1.15,1.89,2.63])plain.quad([x,t,z-s*.01],[u,t,z-s*.01],
            [u,t+.023,z-s*.01],[x,t+.023,z-s*.01],0x65452e)
          if(i%4===0)box(x,.41,z-s*.01,.019,2.22,.034,0x5b4839)
        }
      }
    }
    const bays=Math.round((stop-start)/3.3)
    for(let i=0;i<bays;i++){
      const x=start+(stop-start)*(i+.48)/bays
      const beam=turn?.32:.54
      box(x,y-beam,0,.24,beam,w*2,turn?0xaba9a6:0x4c494b)
      strip(x-.07,x+.07,y-beam-.01,-w+.17,w-.17,paper,true)
    }
  }
  section(h.end,top,'turn')
  section(top,bottom,'shaft')
  section(bottom,end,'approach')
  strip(h.end+.42,h.end+.515,.006,-w,w,0xecc152)
  strip(top-1.9,top-1.4,.009,-3.62,2.37,0xadaaa1)
  for(let i=0;i<7;i++){
    const x=bottom+1.23+i*.96
    strip(x,x+.22,.006,-w+.25,w-.25,guide)
  }

  // The left and right inclined-lift fronts sit beside the long bank,
  // not in the ticket hall's dark run of flush service doors.
  for(const [x,dir] of [[top,-1],[bottom,1]]){
    const shift=-.9
    for(const side of sides){
      const offset=shift+2.7*side
      const width=w-Math.abs(offset), z=side*w-side*width/2
      box(x,0,z,.21,y,width,x===top?0x3e4449:yellow)
      box(x+dir*.112,2.88,z,.04,.16,width,orange)
      box(x+dir*.112,2.69,z,.04,.19,width,paper)
      const u=x+dir*.114,d=offset+side*.69
      box(u,.01,d,.045,2.55,1.37,steel)
      for(const s of sides){
        box(u+.032*dir,.043,d+s*.281,.033,2.29,.53,0x373f43)
        box(u+.05*dir,.29,d+s*.28,.033,1.89,.32,0x232832)
      }
      plain.quad([u+.08*dir,2.41,d-.62],[u+.08*dir,2.41,d+.62],
        [u+.08*dir,2.63,d+.62],[u+.08*dir,2.63,d-.62],paper,light)
      box(u+.045*dir,2.63,d,.065,.19,1.26,orange)
    }
    for(const z of [-2.7,-.9,.9]){
      const head=x+dir*.38
      box(head,2.75,z,.16,.29,.62,ink)
      for(const side of sides){
        box(head,3.03,z+side*.19,.035,y-3.03,.035,steel)
        const v=z+side*.175,a=head+dir*.088
        plain.quad([a,2.84,v-.058],[a,2.84,v+.058],[a,2.954,v+.058],[a,2.954,v-.058],
          (z>0)===(x===top)?0x1afdb2:0xff3120,light)
      }
    }
  }
  // Thin clock case and hands over the fare line.
  const x=top-3.9,z=1.48
  box(x,3.11,z,.043,y-3.11,.043,steel)
  for(let i=0;i<24;i++){
    const a=2*i*Math.PI/24,b=2*(i+1)*Math.PI/24
    for(const [r,d,c] of [[.346,0,ink],[.305,-.014,paper]]){
      const u=x+d
      plain.quad([u,2.88,z],[u,2.88+Math.sin(a)*r,z+Math.cos(a)*r],
        [u,2.88+Math.sin(b)*r,z+Math.cos(b)*r],[u,2.88,z],c)
    }
    if(i%2===0)box(x-.022,2.87+Math.sin(a)*.265,z+Math.cos(a)*.265,.015,.028,.021,ink)
  }
  for(const side of sides){
    const l=side*1.8,z=side*w
    plain.quad([end,0,l],[end,0,z],[end,y,z],[end,y,l],yellow)
  }
  plain.quad([end,3.51,-1.8],[end,3.51,1.8],[end,y,1.8],[end,y,-1.8],ink)
}

// Use the simulation clock, not the host timezone. One instanced draw for
// the two hands; only upload their transforms when the minute changes.
export function kurviClock(f:FlightSpan,sample:(s:number,d:number)=>{x:number;y:number;z:number;bearing:number}){
  const pos=sample(f.s-3.94,1.48)
  return clockHands(pos)
}
export function clockHands(pos:{x:number;y:number;z:number;bearing:number}){
  const hands=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({color:ink}),2)
  hands.position.set(pos.x,pos.y+2.88,pos.z)
  hands.rotation.y=-pos.bearing
  const transform=new Matrix4(),scale=new Vector3()
  let minute=-1
  function hand(index:number,length:number,width:number,angle:number){
    const t=-Math.PI*2*angle
    transform.makeRotationZ(t).scale(scale.set(width,length,.016))
    transform.setPosition(-length*.5*Math.sin(t),length*.5*Math.cos(t),index*.012)
    hands.setMatrixAt(index,transform)
  }
  return {hands,update(seconds:number){
    const now=Math.floor(seconds/60)
    if(now===minute)return
    minute=now
    hand(0,.15,.029,minute/720)
    hand(1,.223,.019,minute/60)
    hands.instanceMatrix.needsUpdate=true
  },dispose(){
    hands.dispose()
    hands.material.dispose()
    hands.geometry.dispose()
  }}
}
