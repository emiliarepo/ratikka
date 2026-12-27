import {Batch,group,paint,type Point} from '../../../render/mesh.js'

// Runeberg and Takanen, 1894. The square base in the ring of flowers is the city's own survey.
export const anchor={x:350,z:40.3,y:8.25,radius:700}
const yaw=.054,cos=Math.cos(yaw),sin=Math.sin(yaw),foot=3.2
const granite=0x84655d,polished=0x6f4f49,step=0x92796f,letters=0x44564e
const bronze=0x546a61,dark=0x41534c,pale=0x71877c

export function blocks(x:number,z:number){
  const dx=x-anchor.x,dz=z-anchor.z
  return Math.max(Math.abs(cos*dx-sin*dz),Math.abs(sin*dx+cos*dz))<foot+.2
}

type Bead=readonly [x:number,y:number,z:number,r:number,depth?:number]

/** Draws in a frame of its own. X points to the figure's left, Z the way it faces. */
class Mould {
  private readonly c:number
  private readonly s:number
  constructor(private readonly batch:Batch,private readonly sides:number,private readonly x=0,private readonly y=0,
    private readonly z=0,private readonly turn=0,private readonly size=1){
    this.c=Math.cos(turn)
    this.s=Math.sin(turn)
  }
  point([x,y,z]:Point):Point{
    const k=this.size
    return [this.x+k*(this.c*x+this.s*z),this.y+k*y,this.z+k*(this.c*z-this.s*x)]
  }
  at(x:number,y:number,z:number,turn=0,size=1){
    const p=this.point([x,y,z])
    return new Mould(this.batch,this.sides,...p,this.turn+turn,this.size*size)
  }
  quad(a:Point,b:Point,c:Point,d:Point,ink:number){
    this.batch.quad(this.point(a),this.point(b),this.point(c),this.point(d),ink)
  }
  /** A square block that narrows from `a` to `b`, half widths across and deep. */
  block(y:number,h:number,a:number,b:number,ink:number,deep=1,z=0){
    const at=(r:number,t:number,i:number):Point=>[(i===1||i===2?r:-r),t,z+(i>1?-r:r)*deep]
    for(let i=0;i<4;i++)this.quad(at(a,y,i),at(a,y,(i+1)%4),at(b,h,(i+1)%4),at(b,h,i),ink)
    this.quad(at(b,h,0),at(b,h,1),at(b,h,2),at(b,h,3),ink)
  }
  /** Level oval sections from the ground up. Folds deepen towards the hem. */
  body(rows:readonly Bead[],ink:number,folds=0){
    const n=folds?this.sides*2:this.sides
    const at=([x,y,z,r,d=r]:Bead,j:number,i:number):Point=>{
      const a=i*2*Math.PI/n,k=1+(i%2?folds:-folds)*(1-j/rows.length)
      return [x+r*k*Math.cos(a),y,z+d*k*Math.sin(a)]
    }
    for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++)
      this.quad(at(rows[j-1],j-1,i),at(rows[j],j,i),at(rows[j],j,i+1),at(rows[j-1],j-1,i+1),ink)
  }
  /** A round limb through its joints. */
  limb(beads:readonly Bead[],ink:number,n=Math.max(5,this.sides-4)){
    const rings=beads.map((bead,j)=>{
      const [ax,ay,az]=beads[Math.max(0,j-1)],[bx,by,bz]=beads[Math.min(beads.length-1,j+1)]
      const d=[bx-ax,by-ay,bz-az],l=Math.hypot(...d),[x,y,z]=d.map(v=>v/l)
      // Any direction across the limb will do. Take the one from the axis it follows least.
      const flat=Math.abs(y)<.8,u:Point=flat?[-z,0,x]:[0,z,-y],k=Math.hypot(...u)
      const p=u.map(v=>v/k),q=[y*p[2]-z*p[1],z*p[0]-x*p[2],x*p[1]-y*p[0]]
      return Array.from({length:n},(_,i):Point=>{
        const a=i*2*Math.PI/n,c=bead[3]*Math.cos(a),s=bead[3]*Math.sin(a)
        return [bead[0]+c*p[0]+s*q[0],bead[1]+c*p[1]+s*q[1],bead[2]+c*p[2]+s*q[2]]
      })
    })
    for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++)
      this.quad(rings[j-1][i],rings[j][i],rings[j][(i+1)%n],rings[j-1][(i+1)%n],ink)
  }
}

/** Head and neck of a figure one unit tall. */
function head(m:Mould,ink:number,hair:number,long=false){
  m.body([[0,.83,-.005,.036],[0,.872,0,.031],[0,.885,.012,.04,.046],[0,.92,.014,.05,.058],[0,.955,.008,.051,.06],[0,.985,0,.036,.045],[0,.997,0,.006]],ink)
  m.body([[0,.9,-.028,.044,.036],[0,.95,-.014,.056,.056],[0,.988,-.006,.043,.05],[0,1.004,-.004,.006]],hair)
  m.limb([[0,.945,.066,.007],[0,.925,.079,.011]],ink,5)
  if(long)m.body([[0,.865,-.05,.02],[0,.905,-.066,.037],[0,.95,-.058,.03],[0,.965,-.05,.006]],hair)
}

const skirt:readonly Bead[]=[[0,0,0,.15,.125],[0,.1,0,.14,.115],[0,.4,0,.115,.095],[0,.58,0,.08,.066]]
const bodice:readonly Bead[]=[[0,.57,0,.081,.067],[0,.63,.004,.088,.074],[0,.72,.012,.106,.085],[0,.79,0,.112,.064],[0,.83,-.004,.06,.05],[0,.845,-.004,.03,.03]]

function woman(m:Mould,left:readonly Bead[],right:readonly Bead[],veil=false){
  m.body(skirt,bronze,.09)
  m.body(bodice,pale)
  // The girdle, and an overfold on the hips.
  m.body([[0,.5,0,.112,.094],[0,.585,0,.088,.073],[0,.6,0,.08,.066]],dark,.06)
  m.limb(left,bronze)
  m.limb(right,bronze)
  head(m,pale,dark,!veil)
}

function labourer(m:Mould){
  for(const s of [-1,1]){
    m.body([[s*.062,0,.03,.034,.066],[s*.062,.035,.012,.036,.05],[s*.06,.26,0,.041,.044],[s*.055,.32,.006,.043,.047],[s*.05,.5,0,.056,.064]],bronze)
    m.limb([[s*.112,.795,0,.036],[s*.15,.66,-.01,.031],[s*.14,.56,.03,.027],[s*.125,.48,.06,.022],[s*.12,.44,.07,.026]],pale)
  }
  m.body([[0,.46,0,.1,.075],[0,.55,0,.09,.066],[0,.6,0,.092,.07],[0,.72,.006,.118,.082],[0,.79,0,.118,.066],[0,.83,0,.055,.05],[0,.845,0,.03,.03]],pale)
  m.body([[0,.535,0,.095,.071],[0,.56,0,.095,.071]],dark)
  head(m,pale,dark)
}

function lion(m:Mould){
  m.limb([[0,.27,-.3,.05],[0,.31,-.22,.105],[0,.33,-.05,.1],[0,.36,.12,.125],[0,.38,.2,.09]],bronze,8)
  m.limb([[0,.4,.1,.09],[0,.45,.17,.15],[0,.46,.24,.145],[0,.46,.28,.1]],dark,10)
  m.limb([[0,.47,.24,.1],[0,.465,.31,.096],[0,.445,.35,.066],[0,.42,.42,.054],[0,.415,.445,.036],[0,.415,.45,.004]],pale,8)
  m.limb([[0,.445,.425,.004],[0,.44,.44,.022],[0,.425,.456,.014]],dark,5)
  for(const s of [-1,1]){
    m.limb([[s*.045,.49,.32,.004],[s*.045,.488,.342,.017],[s*.043,.486,.352,.004]],dark,5)
    m.limb([[s*.08,.55,.22,.02],[s*.095,.59,.235,.028],[s*.1,.615,.24,.006]],bronze,5)
  }
  for(const s of [-1,1]){
    m.limb([[s*.07,.34,.14,.055],[s*.075,.16,.16,.036],[s*.075,.04,.15,.034],[s*.075,.03,.21,.034]],bronze)
    m.limb([[s*.07,.3,-.22,.065],[s*.08,.18,-.19,.042],[s*.08,.1,-.27,.03],[s*.08,.03,-.24,.034],[s*.08,.03,-.19,.03]],bronze)
  }
  m.limb([[0,.33,-.31,.022],[0,.28,-.42,.018],[0,.12,-.45,.016],[0,.06,-.38,.016],[0,.09,-.33,.03]],bronze,5)
}

function wing(m:Mould,s:number){
  for(let i=0;i<6;i++){
    const a=.35+i*.19,l=.44-.035*i,x=s*.05,y=.78-.02*i
    const tip:Point=[s*(.07+l*Math.sin(a)),y+.12+l*Math.cos(a)*.55,-.13]
    m.limb([[x,y,-.08,.03],[(x+tip[0])/2,(y+tip[1])/2+.035,-.12,.034],[...tip,.008]],i%2?bronze:pale,5)
  }
}

/** Law with her lion to the south, Light to the east, Peace to the north and Labour to the west. */
function groups(base:Mould){
  const side=(k:number)=>base.at(Math.sin(k*Math.PI/2)*1.74,2.06,Math.cos(k*Math.PI/2)*1.74,k*Math.PI/2)
  const law=side(0)
  woman(law.at(-.14,0,0,.1,2.4),[[.108,.79,0,.036],[.16,.66,.01,.03],[.15,.56,.08,.026],[.13,.5,.12,.024]],
    [[-.108,.79,0,.036],[-.15,.67,.03,.03],[-.13,.6,.11,.026],[-.09,.62,.15,.026]],true)
  // Her shield, and the pelt over her hair.
  law.at(-.14,0,0,.1,2.4).body([[-.09,.36,.13,.012,.02],[-.09,.42,.15,.075,.025],[-.09,.55,.16,.1,.03],[-.09,.66,.15,.085,.025],[-.09,.69,.14,.01]],dark)
  law.at(-.14,0,0,.1,2.4).body([[0,.7,-.07,.1,.035],[0,.84,-.045,.08,.05],[0,.92,-.02,.068,.066],[0,1,.012,.056,.07],[0,1.03,.01,.01]],dark)
  lion(law.at(.5,0,-.02,.12,1.9))
  const light=side(1).at(0,0,0,0,2.45)
  woman(light,[[.108,.79,0,.036],[.17,.84,.04,.03],[.2,.95,.07,.025],[.2,1.04,.08,.024]],
    [[-.108,.79,0,.036],[-.16,.68,.03,.03],[-.17,.6,.12,.026],[-.17,.6,.17,.026]])
  wing(light,-1)
  wing(light,1)
  const peace=side(2)
  woman(peace.at(0,0,0,0,2.4),[[.108,.79,0,.036],[.17,.74,.05,.03],[.18,.76,.14,.026],[.18,.79,.18,.024]],
    [[-.108,.79,0,.036],[-.16,.67,.02,.03],[-.14,.57,.08,.026],[-.13,.53,.1,.024]])
  // Doves at her feet, and the palm in her hand.
  for(const x of [-.55,.5,.7])peace.limb([[x,.16,-.13,.02],[x,.13,-.02,.085],[x,.19,.09,.06],[x,.27,.13,.05],[x,.27,.19,.01]],pale)
  peace.at(0,0,0,0,2.4).limb([[-.13,.5,.1,.008],[-.15,.75,.12,.03],[-.2,.98,.1,.022],[-.23,1.06,.08,.004]],dark)
  const labour=side(3)
  labourer(labour.at(-.33,0,0,.12,2.4))
  const reaper=labour.at(.34,0,.03,-.12,2.25)
  woman(reaper,[[.108,.79,0,.036],[.17,.68,.01,.03],[.17,.57,.05,.026],[.15,.5,.09,.024]],
    [[-.108,.79,0,.036],[-.15,.66,.02,.03],[-.13,.55,.08,.026],[-.12,.49,.11,.024]])
  // A sheaf under one arm and the sickle in the other hand.
  reaper.limb([[.17,.24,.05,.05],[.17,.42,.06,.026],[.17,.6,.03,.05],[.18,.68,0,.02]],pale)
  reaper.limb([[-.12,.49,.11,.01],[-.13,.42,.12,.009],[-.19,.37,.12,.01],[-.21,.31,.11,.009],[-.17,.27,.11,.003]],dark,5)
}

/** The Emperor in the uniform of the Finnish Guard, speaking at the Diet of 1863. */
function emperor(m:Mould){
  for(const [s,z] of [[-1,.035],[1,-.02]]){
    m.body([[s*.05,0,z+.03,.032,.068],[s*.05,.035,z+.012,.034,.05],[s*.05,.24,z*.8,.042,.045],[s*.048,.29,z*.7,.041,.044],[s*.045,.5,0,.056,.062]],dark)
  }
  // Tunic with its skirts, belt, collar and epaulettes.
  m.body([[0,.4,0,.108,.092],[0,.5,0,.1,.084],[0,.575,0,.082,.068],[0,.64,.005,.096,.077],[0,.73,.012,.114,.086],[0,.79,.002,.114,.066],[0,.83,0,.054,.05],[0,.862,.002,.038,.04]],bronze)
  m.body([[0,.565,0,.087,.073],[0,.592,0,.087,.073]],dark)
  m.limb([[-.09,.785,.045,.012],[0,.7,.098,.012],[.075,.6,.072,.012]],pale,5)
  for(const s of [-1,1]){
    m.body([[s*.115,.765,0,.036,.044],[s*.115,.79,0,.044,.052],[s*.1,.812,0,.034,.042],[s*.09,.818,0,.004]],pale)
    // Whiskers that join the moustache.
    m.limb([[s*.043,.935,.025,.012],[s*.043,.9,.036,.019],[s*.026,.892,.062,.012],[0,.901,.069,.008]],dark,5)
  }
  // One hand on the hilt, the other held out as he speaks.
  m.limb([[.115,.78,0,.037],[.162,.66,-.02,.032],[.15,.57,.04,.027],[.125,.52,.08,.022],[.12,.5,.095,.027]],bronze)
  m.limb([[-.115,.78,0,.037],[-.16,.66,.015,.032],[-.165,.6,.11,.026],[-.165,.6,.18,.021],[-.165,.605,.22,.024]],bronze)
  m.limb([[.12,.52,.1,.012],[.125,.35,.04,.01],[.14,.1,-.05,.008],[.145,.05,-.07,.005]],pale,5)
  head(m,bronze,dark)
}

export function createAleksanteri(quality=1){
  const root=group('Aleksanteri II'),batch=new Batch()
  const m=new Mould(batch,quality>0?12:8)
  // The height survey smoothed the steps into a mound a metre high. These cover it.
  m.block(-.6,.26,foot,foot,step)
  m.block(.26,.5,foot-.36,foot-.36,step)
  m.block(.5,.74,foot-.72,foot-.72,step)
  // Red granite with a projecting block for each group.
  m.block(.74,1.12,1.62,1.62,granite)
  m.block(1.12,2.36,1.5,1.32,granite)
  for(let k=0;k<4;k++){
    const face=m.at(0,0,0,k*Math.PI/2)
    face.block(.74,1.08,1.2,1.2,granite,.62,1.72)
    face.block(1.08,1.8,1.1,1.02,polished,.62,1.72)
    face.block(1.8,1.94,1.12,1.12,granite,.62,1.72)
    face.block(1.94,2.06,1.04,1.04,dark,.62,1.72)
  }
  m.block(2.36,2.6,1.26,1.16,granite)
  m.block(2.6,5.62,1.12,.94,polished)
  m.block(5.62,5.78,1,1.06,granite)
  m.block(5.78,5.94,1.24,1.24,granite)
  m.block(5.94,6.2,1.1,.86,granite)
  m.block(6.2,6.52,.78,.72,polished)
  m.block(6.52,6.64,.6,.6,dark)
  // The bronze band under the cornice.
  m.block(5.36,5.56,.975,.965,letters)
  groups(m)
  emperor(m.at(0,6.64,0,0,3.3))
  const material=paint()
  root.position.set(anchor.x,anchor.y,anchor.z)
  root.rotation.y=yaw
  batch.add(root,material,'Aleksanteri II',true)
  return {group:root,dispose(){
    root.removeFromParent()
    root.userData.dispose()
    material.dispose()
  }}
}
