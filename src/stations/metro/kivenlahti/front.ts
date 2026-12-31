import type {Steps} from '../../../core/works.js'
import {planTriangles} from '../../parts/hall/deck.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import {black,steel,stone,white} from './finish.js'
import {apronEnd,apronHeight,apronWidth,canopyDepth,facade,entrance,halfWidth,vestibule,hall,roof} from './plan.js'

export interface Exterior {outline:[number,number][];tip:[number,number]}

/** The glazed doors and their vestibule. Outside also the paving, the roof and the tall screens. */
export function* kivenlahtiFront({solid,walls,glass,ceiling,screens,ballast}:Record<'solid'|'walls'|'glass'|'ceiling'|'screens'|'ballast',Batch>,
  boards:{face(a:Point,b:Point,h:number,plate:'entry'|'street'):void},exterior?:Exterior):Steps<void>{
  function door(d:number,l:number,h:number):Point{
    const [u,v]=entrance(d,l)
    return [u,apronHeight(d)+h,v]
  }
  function panel(batch:Batch,d:number,a:number,b:number,low:number,high:number,color:number){
    batch.quad(door(d,a,low),door(d,b,low),door(d,b,high),door(d,a,high),color)
  }
  for(const d of [0,-vestibule]){
    yield
    panel(glass,d,-halfWidth,halfWidth,3.2,roof,0x829eaa)
    panel(solid,d,-apronWidth,apronWidth,2.55,3.2,black)
    // One board faces the street and one faces the hall. Both screens are glass, so a second pair would show through.
    if(d===0)boards.face(door(d+.045,3,2.59),door(d+.045,-3,2.59),.57,'entry')
    else boards.face(door(d-.045,-3,2.59),door(d-.045,3,2.59),.57,'street')
    for(const side of [-1,1]){
      yield
      const a=side*halfWidth,b=side*apronWidth
      if(d!==0)panel(glass,d,a,b,0,roof,0x829eaa)
      for(const l of [a,b]){
        panel(solid,d+.02,l-.055,l+.055,0,2.55,steel)
        panel(solid,d+.02,l-.055,l+.055,3.2,roof,steel)
      }
      panel(solid,d+.02,a,b,0,.12,black)
      for(let j=1;j<16;j++)for(const h of [1.01,1.08]){
        const l=a+(b-a)*j/16
        panel(solid,d+.035,l-.018,l+.018,h,h+.036,white)
      }
    }
  }
  for(const side of [-1,1]){
    yield
    const l=side*apronWidth
    glass.quad(door(0,l,0),door(-vestibule,l,0),door(-vestibule,l,roof),door(0,l,roof),0x92afb4)
    for(const h of [0,1.01,2.55])solid.quad(door(0,l,h),door(-vestibule,l,h),
      door(-vestibule,l,h+.065),door(0,l,h+.065),steel)
  }
  if(!exterior){
    panel(glass,0,-halfWidth,halfWidth,0,2.55,0x829eaa)
    panel(solid,-.02,-.04,.04,0,2.55,steel)
    for(const h of [1.01,1.08])panel(solid,-.02,-halfWidth,halfWidth,h,h+.03,white)
  }
  function paving(a:number,b:number,l:number,r:number,h:number,color:number){
    solid.quad(door(a,l,h),door(a,r,h),door(b,r,h),door(b,l,h),color)
  }
  paving(-vestibule,0,-apronWidth,apronWidth,.006,0x55595a)
  for(let i=0;i<24;i++)paving(-.1*i-.06,-.1*i-.04,-3,3,.009,steel)
  if(exterior){
    for(let i=0;i<12;i++){
      const a=i*apronEnd/12,b=(i+1)*apronEnd/12
      for(let j=-2;j<2;j++)paving(a,b,j*1.6,(j+1)*1.6,0,(i+j)%2?0xaca9a3:0xb1afaa)
      paving(a,a+.018,-apronWidth,apronWidth,.003,steel)
    }
    for(const l of [-apronWidth,apronWidth]){
      solid.quad(door(0,l,0),door(apronEnd,l,0),door(apronEnd,l,-.5),door(0,l,-.5),stone)
      paving(0,apronEnd,l,l-Math.sign(l)*.12,.004,white)
    }
    // The triangular roof projects farther than the paving at its western tip.
    const tip=canopyDepth,[left,right]=facade
    for(const edge of facade){
      const inner=Math.sign(edge)*apronWidth
      for(let i=0;i<4;i++){
        const a=inner+(edge-inner)*i/4,b=inner+(edge-inner)*(i+1)/4
        paving(0,tip,a,b,0,i%2?0xaca9a3:0xb1afaa)
      }
      panel(solid,tip,inner,edge,-1,0,stone)
      solid.quad(door(0,edge,0),door(tip,edge,0),door(tip,edge,-1),door(0,edge,-1),stone)
    }
    const rim=[...exterior.outline,exterior.tip]
    const at=(i:number,y:number):Point=>[rim[i][0],y,rim[i][1]]
    const top=15.05
    for(const [a,b,c] of planTriangles(exterior.outline))
      ballast.quad(at(a,top),at(b,top),at(c,top),at(c,top),0xbcbebc)
    ballast.quad(at(0,top),at(1,top),at(8,top),at(8,top),0xbcbebc)
    // A pressed metal kerb closes the roof edge, including the canopy tip.
    for(const [i,j] of [[1,2],[2,3],[6,7],[7,0],[0,8],[8,1]]){
      const a=at(i,top),b=at(j,top),length=Math.hypot(b[0]-a[0],b[2]-a[2])
      const side=(p:Point,out:number,h:number):Point=>[p[0]-(b[2]-a[2])/length*out,p[1]+h,p[2]+(b[0]-a[0])/length*out]
      for(const out of [-.17,.17])walls.quad(side(a,out,-.04),side(b,out,-.04),side(b,out,.3),side(a,out,.3),0xb9bab5,[.8,.8,1,1])
      walls.quad(side(a,-.17,.3),side(b,-.17,.3),side(b,.17,.3),side(a,.17,.3),0xd4d5d0)
    }
    ceiling.quad(at(0,hall+roof),at(1,hall+roof),at(8,hall+roof),at(8,hall+roof),white)
    for(const [i,j] of [[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[0,8],[8,1]]){
      const base=i===8||j===8?hall+roof:9.33
      const p=at(i,0),q=at(j,0),bays=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[2]-p[2])/2.9))
      const wall=(k:number,y:number):Point=>[p[0]+(q[0]-p[0])*k/bays,y,p[2]+(q[2]-p[2])*k/bays]
      for(let k=0;k<bays;k++)walls.quad(wall(k,base),wall(k+1,base),wall(k+1,top),wall(k,top),[0xcdcec9,0xd3d4cf,0xc8c9c4][k%3],[.72,.72,1,1])
    }
    for(const [i,l] of [[0,right],[1,left]]){
      walls.quad(at(i,9.33),door(0,l,-1.01),door(0,l,roof),at(i,hall+roof),stone)
    }
    // ALA's long section sets the tall screened plant back from the low entrance.
    const screen=[2,3,4,5,6,7]
    for(const [a,b,c] of planTriangles(screen.map(i=>rim[i])))
      walls.quad(at(screen[a],21.93),at(screen[b],21.93),at(screen[c],21.93),at(screen[c],21.93),steel)
    for(const [i,a] of screen.entries()){
      const b=screen[(i+1)%screen.length]
      const p=at(a,0),q=at(b,0),width=Math.hypot(q[0]-p[0],q[2]-p[2])/14.4
      screens.quad(at(a,top),at(b,top),at(b,21.93),at(a,21.93),0xffffff,[.86,.86,1,1],width)
    }
  }
}
