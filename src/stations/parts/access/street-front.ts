import type {Batch,Point} from '../platforms/frame.js'

type Plan=readonly [number,number]
type Tints=readonly number[]
interface Strip {from:number;to:number;y:number;height:number;depth?:number}

/** Shallow finishes along one mapped wall. The packed ring runs clockwise,
 * so the street lies to the left of a wall drawn from a to b. `wall` stands in the light of the street, and `art` glows. */
export function streetFront(art:Batch,wall:Batch,glass:Batch,a:Plan,b:Plan){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
  const at=(along:number,y:number,out=0):Point=>
    [a[0]+(dx*along+dz*out)/length,y,a[1]+(dz*along-dx*out)/length]
  /** Distance along the wall of the point nearest to a door. */
  const along=(x:number,z:number)=>((x-a[0])*dx+(z-a[1])*dz)/length

  function slab(from:number,to:number,y:number,height:number,back:number,front:number,tint:number,on=wall){
    const top=y+height
    on.quad(at(from,y,front),at(to,y,front),at(to,top,front),at(from,top,front),tint,[.86,.86,1,1])
    for(const end of [from,to])
      on.quad(at(end,y,back),at(end,y,front),at(end,top,front),at(end,top,back),tint,[.62,.62,.82,.82])
    on.quad(at(from,top,back),at(to,top,back),at(to,top,front),at(from,top,front),tint)
    on.quad(at(from,y,back),at(to,y,back),at(to,y,front),at(from,y,front),tint,[.46,.46,.46,.46])
  }

  /** Alternating sheet widths standing clear of the wall. */
  function panels({from,to,y,height,depth=.1}:Strip,pitch:number,tints:Tints){
    const count=Math.max(1,Math.round((to-from)/pitch))
    for(let i=0;i<count;i++){
      const l=from+(to-from)*i/count,r=from+(to-from)*(i+1)/count
      const out=(n:number)=>depth*(n%2?1:.45)
      wall.quad(at(l,y,out(i)),at(r,y,out(i+1)),at(r,y+height,out(i+1)),at(l,y+height,out(i)),
        tints[i*7%tints.length],i%2?[.8,.88,1,.92]:[.88,.8,.92,1])
    }
    for(const end of [from,to])
      wall.quad(at(end,y),at(end,y,depth),at(end,y+height,depth),at(end,y+height),tints[0],[.6,.6,.7,.7])
    wall.quad(at(from,y),at(to,y),at(to,y,depth),at(from,y,depth),tints[0],[.4,.4,.4,.4])
    wall.quad(at(from,y+height),at(to,y+height),at(to,y+height,depth),at(from,y+height,depth),tints[0])
  }

  /** Continuous dark glazing with a plinth, transom and lit ceiling line. */
  function windows({from,to,y,height,depth=.12}:Strip,bay:number,tint:number,lit=0xe9dcc0){
    slab(from,to,y,height,0,depth*.3,0x1f2a31)
    const count=Math.max(1,Math.round((to-from)/bay)),face=depth*.75
    for(let i=0;i<count;i++){
      const l=from+(to-from)*i/count,r=from+(to-from)*(i+1)/count
      const pane=(end:number,h:number)=>at(end,y+h,face)
      // Display backs keep long rows from reading as one dark band.
      art.quad(at(l,y+.3,depth*.4),at(r,y+.3,depth*.4),at(r,y+height*.86,depth*.4),at(l,y+height*.86,depth*.4),
        [0x24323a,0x463f38,0x2c3d42,0x34373b,0x54483a][(i*7+(i>>2))%5],[.75,.75,1.25,1.25])
      art.quad(at(l,y+height*.86,depth*.45),at(r,y+height*.86,depth*.45),at(r,y+height*.93,depth*.45),
        at(l,y+height*.93,depth*.45),lit)
      glass.quad(pane(l,.3),pane(r,.3),pane(r,height-.1),pane(l,height-.1),tint,[.62,.72,1.25,1.05])
      slab(l-.03,l+.03,y,height,0,depth,0x39434a)
    }
    slab(to-.03,to+.03,y,height,0,depth,0x39434a)
    slab(from,to,y,.3,0,depth*1.1,0x4b5257)
    slab(from,to,y+height-.12,.12,0,depth*1.1,0x39434a)
  }

  return {length,at,along,slab,panels,windows}
}
