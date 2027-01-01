import {blend,bones,bump,Clay,complexion,drape,ease,gazing,ink,inShoe,joint,lerp,limb,shade,smile,UNIT,type Form,type Ink,type Skin,type Stuff,type XYZ} from './clay.js'
import {buildBag,dressFigure,seatedTrouser,topFabric,fabricDye,wornDenim,neckVertex,gathers,trunk,armSkin,SPREAD,handSize,shoulderOf,sleeveFolds,trunkFolds} from './figure.js'
import {buildGlasses,headPivot} from './head.js'
import {bagVertices,bagFaces,behindEar,crop,dressHair,growBeard,type Whisker,knot,napeDepth,looseHair,scalpNormal} from './locks.js'
import type {Look} from './look.js'

interface Part {
  ordinals:Uint16Array
  rest:Int16Array
  keys:{axis:number;scale:number;offset:Int8Array}[]
  triangles:Uint16Array
  groups:{name:string;start:number}[]
}
const pieces=['head','neck','brows','hair','beanie','sweater','facing','trousers','hands','shoes','scarf'] as const
type Model=Map<string,Part>

/** Millimetres in sixteenths, then zero or one signed offset per shape key.
 * Blender hands us X, up, back in game order. */
export function unpack(bytes:ArrayBuffer):Model {
  const view=new DataView(bytes),parts:Model=new Map(),decoder=new TextDecoder()
  let at=0
  const byte=()=>view.getUint8(at++)
  const word=()=>{const v=view.getUint16(at,true);at+=2;return v}
  const string=(length=byte())=>{const s=decoder.decode(new Uint8Array(bytes,at,length));at+=length;return s}
  if(string(4)!=='RAT4')throw Error('Unknown passenger mesh')
  while(at<bytes.byteLength){
    const name=string(),count=word(),faces=word()
    const groups=Array.from({length:word()},()=>({name:string(),start:word()}))
    const ordinals=Uint16Array.from({length:count},word)
    const rest=new Int16Array(count*3),triangles=new Uint16Array(faces*3),keys:Part['keys']=[]
    for(let i=0;i<rest.length;i++)rest[i]=word()
    for(let axis=0;axis<7;axis++){
      const scale=byte()/127
      if(!scale)continue
      keys.push({axis,scale,offset:new Int8Array(bytes,at,rest.length)})
      at+=rest.length
    }
    for(let i=0;i<triangles.length;i++){
      const v=word()
      if(v>=count)throw Error('Passenger vertex out of range')
      triangles[i]=v
    }
    parts.set(name,{ordinals,rest,keys,triangles,groups})
  }
  for(const name of pieces){
    if(!parts.has(name))throw Error('Missing passenger part '+name)
  }
  return parts
}

// A strip overhead sees a rounder tip than the broad daylight normal.
// Use the template landmarks in mm, so the turn stays on the same
// triangles as the nose grows. The spare signed byte holds the change
// in the upward component for this light alone.
function noseUnderStrip({rest,groups}:Part,normal:Int8Array){
  for(let v=0;v<groups[1].start;v++){
    const x=Math.abs(rest[3*v])/16,y=rest[3*v+1]/16
    if(x>23||y<58||y>123||rest[3*v+2]>-55*16)continue
    // The full downward tilt belongs in daylight. Under a ceiling
    // strip, carry the rounded tip across the underside to both wings.
    const tip=Math.max(bump(x,0,12)*bump(y,80,11),bump(x,0,17)*bump(y,73,8))
    const up=Math.min(.29,Math.max(-.25,(y-79)*.085))
    const nostril=bump(x,9,3.8)*bump(y,73,3)
    const side=bump(x,11,5)*bump(y,96,16)
    const change=(up-normal[v*4+1]/127)*tip-.23*nostril-.4*side
    normal[v*4+3]=Math.round(127*Math.max(-1,Math.min(1,change)))
  }
}

/** Rings from the crown to the shoulders. The opening narrows at the
 * brow and under the jaw. Each edge turns back towards the skin. */
function headCover(clay:Clay,look:Look,up:(x:number,y:number,z:number)=>XYZ){
  const hood=look.hat==='hood',cloth=ink(look.hatInk)
  // Height above chin, half width, depth in front and behind (mm), half opening in radians.
  const profile=[
    [237,26,22,32,0],[229,49,44,58,0],[213,67,70,89,0],[196,77,86,101,0],
    [180,82,96,112,0],[177,83,97,113,.23],[170,84,98,115,.44],[157,85,99,117,.64],
    [136,86,100,118,.77],[109,87,101,117,.83],[79,87,102,112,.79],
    [53,84,104,105,.69],[29,78,105,98,.54],[13,75,104,94,.36],
    [1,76,103,94,0],[-13,80,100,98,0],[-25,89,106,108,0],[-43,102,97,122,0],
    [-68,124,111,135,0],[-92,142,125,133,0],[-119,151,115,128,0],
  ]
  const count=26,lip:number[]=[],lining:number[]=[]
  const rows=profile.map(([h,width,front,back,gap],r)=>{
    const fall=ease((32-h)/120),peak=hood?bump(h,180,31):0,crown=hood?ease((h-170)/70):0
    const bone:Skin=h>=-43?[bones.head,bones.neck,ease((7-h)/50)]:[bones.neck,bones.torso,ease((-43-h)/61)]
    const row=Array.from({length:gap?count+1:count},(_,i)=>{
      const rim=Math.min(i,count-i),turn=gap>0&&rim===0
      const open=gap*(hood?1.13:1)
      const t=gap>0?(Math.max(1,Math.min(count-1,i))-1)/(count-2):i/count
      const a=lerp(open,2*Math.PI-open,t),c=Math.cos(a),s=Math.sin(a)
      const wrap=hood?0:Math.sin(h*.12+4*s)*ease((26-h)/35)
      const fold=hood?ease((115-h)/150)*(5*Math.sin(5*a+h*.04)+4*Math.cos(3*a-h*.076))
        :fall*(5*Math.sin(6*a+h*.072)+3*Math.cos(3*a-h*.083))+7*wrap
      const lift=(hood?8+4*ease((120-h)/60)-36*fall:0)+fold+(turn?-4:0)
      // Clear the raised back of the collar, including broad shirts.
      const nape=hood?0:bump(h,-43,43)*Math.max(0,-c)*(15+112*Math.max(0,look.girth-1))
      const x=s*(width+lift+nape)
      const z=-c*((c>0?front:back)+lift+nape)+crown*(29-14*c)-peak*22*Math.max(0,c)
      const y=h+peak*5+crown*(7-10*c)+fall*(hood?38-16*c+8*s:19*s-20*c*c)
      const light=turn?.44:gap&&rim===1?1.09:1+.027*fold-.24*fall+.1*wrap
      const v=clay.vertex(up(x*.001,y*.001,z*.001),shade(cloth,light),bone,.026*fall,.13*fall)
      // Run the lining back towards the temples. A cone to the middle
      // of the head would bring its point down over the forehead.
      if(turn||!i&&!gap&&(profile[r-1]?.[4]||profile[r+1]?.[4])){
        const inner=clay.vertex(up(x*.00055,(y+8)*.001,z*.00028),shade(cloth,.17),bone)
        if(i){lip.unshift(v);lining.unshift(inner)}
        else{lip.push(v);lining.push(inner)}
      }
      return v
    })
    if(!gap)row.push(row[0])
    return row
  })
  clay.sheet(rows,false)
  clay.sheet([lip.map(v=>clay.copy(v,shade(cloth,.44))),lining],true)
  clay.lid(lining,up(0,.085,0),shade(cloth,.12),[bones.head,bones.head,0])
  clay.lid(rows[0].slice(0,count),up(0,hood?.253:.241,hood?.042:.005),cloth,[bones.head,bones.head,0],true)
}

export function sculpt(model:Model,look:Look,seated=false,locks=true):Form|undefined{
  if(look.suit||look.age<18&&!look.legs||look.eyesClosed||look.vest||
    !['jacket','puffer','sweater','parka','coat','work','raincoat','dress','tee','shirt','hoodie'].includes(look.top)||
    !['wide','slim','jeans','work','shorts','skirt','midi'].includes(look.bottom)||
    !['none','beanie','pompom','earflaps','sunhat','cap','beret','helmet','headscarf','hood'].includes(look.hat))return
  // A knitted band needs two colours at the same seam. Share the
  // street cut, whose rings can split there without more triangles.
  const lightClothes=look.trim==='bands'||['dress','tee','shirt','hoodie'].includes(look.top)||['shorts','skirt','midi'].includes(look.bottom)
  const brim=look.hat==='cap'||look.hat==='sunhat',helmet=look.hat==='helmet'
  const covered=look.hat==='headscarf'||look.hat==='hood'
  const {face,form}=look,old=ease((look.age-23)/47),mass=Math.max(-.25,Math.min(1.38,(look.girth-.95)*3.3))
  const child=ease((17-look.age)/7.5),head=look.head,round=look.legs?ease((look.belly-.25)/.55):0
  const grown=1-child
  // The youthful jaw turns smoothly under the ear. The bony ridge
  // over the socket is shallower on the softer adult shape as well.
  const softFace=Math.max(ease((form-.25)/.66),ease((36-look.age)/18))
  const relaxed=1-ease((face.brow-.76)/.22)
  // The packed age key already changes the skull, eyelids and folds.
  // Let the softer tissue settle further in later life.
  const mature=ease((look.age-48)/27)
  const axes=[lerp(form,.62,child),old,mass,(face.width-1)*6,(face.bridge-.5)*1.1*grown,(face.cheek-.5)*1.25*grown,child]
  // Shape the lower face below the orbits. Eyes, lids and glasses keep
  // their common frame even at the two ends of the range.
  const fullness=(face.round-.54)*(1-child)*.68
  const length=(.105*(face.chin-.5)-.14*fullness-.45*(face.width-1))*(1-child)
  // The cheek, angle of the jaw and chin give a face its outline.
  // Leave the sockets together and keep the open edge of the hair fitted.
  const broad=face.width>=1,angular=face.jaw>=1
  const square=broad&&angular,roundFace=broad&&!angular,longFace=!broad&&angular
  const chinDrop=(square?.001:roundFace?-.0038:longFace?.0045:.001)*grown
  // The broader skull already carries extra width below the ears.
  // Keep the angle of the jaw inside the cheekbone on heavy builds.
  const taper=grown*ease((face.jaw-1.025)/.1)*(.047+.064*ease(mass))
  // A narrower mandible turns inward below the ear. Leave the
  // zygomatic arch and its attachment to the ear where they are.
  const narrow=grown*ease((1.015-face.jaw)/.067)*(.027+.064*softFace)
  const jawWidth=(square?.06:roundFace?.046:longFace?-.019:-.044)*grown
  const cheekWidth=(square?.027:roundFace?.04:longFace?-.021:.018)*grown
  const eyeSpacing=.017*(face.eyes-1)*(1-child)
  // The sculpt already includes both corners. Vary their separation
  // around the original width, keeping the philtrum on the midline.
  const lipWidth=lerp(1+1.2*(face.mouth-1),.84,child*.78)
  const lipHeight=lerp(face.lips*(1.09+.13*softFace-.15*old-.12*mature),1.39,child*.86)
  const eyeDrop=.0115*child,eyeSize=1.05+.105*child
  const freckled=look.beard==='none'&&face.lids>.71
  const full=look.beard==='full',trimmed=look.beard==='short'
  // Hair length is independent of the shape of the skull.
  const gathered=look.hair==='bun'||look.hair==='ponytail'||look.hair==='pigtails'
  const cropped=['short','buzz','side','thinning','undercut','receding'].includes(look.hair)
  const curls=look.hair==='afro'||look.hair==='curls'
  const long=['waves','long','braids'].includes(look.hair)
  const clay=new Clay(),skin=complexion(look.skin),top=ink(look.topInk),bottom=ink(look.bottomInk)
  // Silver hair returns a broad highlight in sunlight. Leave some room
  // for it in the pigment of both the fitted hair and the loose ends.
  const dye=ink(look.hairInk)
  const silver:Ink=[dye[0]*.46,dye[1]*.39,dye[2]*.32]
  const pale=ease((skin[0]-.36)/.27),transmission=pale*(1-ease((look.age-32)/27))
  const hair=look.hairLeft===1?dye:blend(silver,ink(look.hairBase),look.hairLeft)
  const onHead:Skin=[bones.head,bones.torso,0]
  const upper:Skin=[bones.torso,bones.neck,0]
  // The hand key includes the shoulder shift. Match the size used by the
  // rig even when a child's face and shoulders follow different curves.
  const hand=handSize(look),handForm=(1.02-hand)/.11
  let base=0
  const fibres:number[]=[]
  // The white picks up the colour of the skin around it. On a
  // pale face it needs more fill to remain distinct from the pupil.
  const white=blend(ink(0xa4968b),skin,.25),fill=.63+.16*ease((skin[1]-.06)/.24)
  const eyes:XYZ[]=[],water:XYZ[]=[],lashes:{p:XYZ;bone:Skin}[]=[]
  function part(name:typeof pieces[number],stuff:Stuff,vertex:(x:number,y:number,z:number,group:string,i:number)=>void){
    const part=model.get(name)!
    const {rest,keys,triangles,groups}=part,points=new Float32Array(rest.length)
    for(let i=0;i<rest.length;i++)points[i]=rest[i]/16
    for(const {axis,scale,offset} of keys){
      const shape=name==='hands'&&axis===0?handForm:axis===0&&(name==='head'||name==='brows')?form*grown:axes[axis]
      const amount=scale*(name==='hair'&&axis===0?(cropped?.04:long?1:form):shape)
      for(let i=0;i<rest.length;i++)points[i]+=amount*offset[i]
    }
    clay.of(stuff,()=>{
      for(let g=0;g<groups.length;g++){
        const {name,start}=groups[g],end=groups[g+1]?.start??rest.length/3
        for(let v=start;v<end;v++){
          const i=v*3
          vertex(points[i]*.001,points[i+1]*.001,points[i+2]*.001,name,part.ordinals[v])
        }
      }
    })
    for(let i=0;i<triangles.length;i+=3)clay.face(base+triangles[i],base+triangles[i+1],base+triangles[i+2])
    base+=rest.length/3
  }
  const up=(x:number,y:number,z:number):XYZ=>[head*x,headPivot[1]+y*head,headPivot[2]+z*head]
  // The blood showing through cold cheeks follows the depth of the
  // complexion. A fixed pale tint would wash out darker faces.
  const warm:Ink=[skin[0]*(1.035+.035*child),skin[1]*(1.034-.023*child),skin[2]*(1.056-.091*child)]
  const rose:Ink=[warm[0]*(1.072+.018*child),warm[1]*(.925-.015*child),warm[2]*.97]
  // The lips share the surrounding pigment, with less green in
  // the thin skin and a cooler lower lip.
  const lip:Ink=[skin[0]*(.9+.09*child),skin[1]*(.58+.14*child),skin[2]*(.76+.11*child)]
  // Short roots catch less light than the crown. Keep the grey of
  // the temples and temper the gold in pale hair with its own midtone.
  const ash=hair[1],flax=ease((ash-.09)/.28)
  const beardInk=shade(blend(hair,[ash,ash,ash],.46*flax),.83-.36*flax)
  const roots:Whisker[]=[]
  const browHair=blend(hair,ink(look.hairBase),look.hairLeft*.24)
  const browInk=blend(ink(look.browInk),browHair,.55)
  // The head is packed before the ears. Fit the folds to the width
  // of this person's temple, after shaping the cheek and jaw.
  let temple=0
  const relief=[0,.004,.006,.003,.0019,.0042,.003,.0012,.0007]
  part('head','skin',(x,y,z,group,i)=>{
    const a=Math.abs(x),ear=group.startsWith('ear')
    // The cap at 20 closes the back of the first twenty-point ring.
    const ring=ear&&i>20?1+Math.floor((i-21)/20):0
    const underHair=ear&&look.hat==='none'&&(long||look.hair==='bob')&&!behindEar(look,x)
    // Keep the root embedded and let the rim and lobe clear the
    // widened cheek. The first turn of the helix is its attachment.
    if(ear){
      const tip=ring?1:.24
      y+=(.099-y)*.1*child-.005*mature*ease((.104-y)/.046)
      x+=Math.sign(x)*.0015*mature*tip
      z+=(.002-z)*.1*child
      x+=Math.sign(x)*tip*(.007-.003*child+.004*fullness+.002*ease((.11-y)/.04))
      if(covered)x*=.82
      // Loose locks press the outer rim back, except at a tucked ear.
      if(underHair)x*=1-.126*tip
    }
    const mouth=bump(y,.048,.016)*ease((.044-a)/.017)
    const corner=ease(a/.025)
    const seam=y-.0475-.00024*corner
    const width=ease((.028-(.0004+.00025*softFace)*grown-a)/.009)
    const fullnessAtLip=lipHeight*(seam>0?face.upper:1)
    const lips=width*bump(seam,0,.0058*fullnessAtLip)
    let whiskers=0
    if(group==='skin'&&z<-.011&&look.beard!=='none'&&y<.098){
      const fringe=.0033*Math.sin(x*352+face.chin*9)+.0017*Math.cos(x*643)
      whiskers=ease((.044+.051*ease((a-.011)/.056)+fringe-y)/.024)*ease((.078-a)/.017)*ease((-.011-z)/.02)
    }
    const beard=full||trimmed?whiskers:0
    if(z<-.035)x+=Math.sign(x)*eyeSpacing*ease((a-.004)/.009)*ease((.065-a)/.012)*ease((y-.084)/.015)*ease((.144-y)/.016)
    if(group==='skin'){
      const jaw=ease((.087-y)/.064)
      const cheek=bump(y,.078,.042)*ease((a-.029)/.023)
      x*=1+jaw*(face.jaw-1)*.71*grown+(.043*(face.width-1)*6-.014*round)*cheek*grown
      // Taper into the hinge before the ear. Keep the lip corners
      // together as the jaw widens or tapers towards the chin.
      const side=ease((a-.02)/.039)
      const angle=bump(y,square?.032:.041,.048)
      x*=1+side*((jawWidth-taper)*angle+cheekWidth*cheek*ease((.11-y)/.033)-narrow*bump(y,.048,.031))
      if(square)y-=(.004*grown-.075*taper)*angle*side
      if(roundFace)z-=.003*grown*cheek
      x*=1+.17*fullness*jaw+.041*round*bump(y,.045,.027)*side
      x*=1+.041*fullness*cheek
      z-=.004*fullness*cheek
      if(mature){
        const jowl=mature*bump(a,.043,.025)*bump(y,.035,.038)*ease((.003-z)/.053)
        y-=.0046*jowl
        x+=Math.sign(x)*.0028*jowl
        z-=.002*jowl
      }
      // Full cheeks carry down towards the chin. A narrow bulge just
      // under the outer corner of each eye would leave a pointed cheek.
      if(child){
        // Shorten the chin below the lips. Raising the whole lower face
        // would squeeze the mouth flat and crowd the nose.
        y+=child*(.019*jaw-.0045*mouth)*(1-.56*side)
        // Round the angle of the shortened mandible into the cheek.
        x*=1+child*side*(.073*bump(y,.074,.035)-.043*bump(y,.041,.021))
        if(z<-.037){
          z-=.0052*child*bump(a,.038,.026)*bump(y,.069,.026)
          z+=.0046*child*bump(a,0,.013)*bump(y,.084,.012)
        }
      }
      if(z<-.055&&a<.027&&y>.058&&y<.122){
        // Keep the bridge broad as it runs into the tip. Roll the tip
        // over a short septum with a separate wing outside each nostril.
        const ridge=bump(a,0,.011)*bump(y,.099,.016)
        const tip=bump(a,0,.012)*bump(y,.081,.013)
        const bulb=bump(a,.008,.0037)*bump(y,.081,.0065)
        const wing=bump(a,.014,.006)*bump(y,.076,.007)
        const nares=bump(a,.0086,.0039)*bump(y,.073,.0026)
        const projection=.008*(face.nose-1)-.001*softFace+.0035*mature
        z+=grown*((.0032-projection)*tip-.00175*bulb-.0041*wing+.0019*nares
          -(.003+.005*(face.bridge-.5))*ridge)
        const base=bump(a,0,.021)*bump(y,.08,.019)
        x*=1+(.13+.84*(face.wings-1))*grown*base-.18*child*base
        y+=(.003*(face.wings-face.nose)*grown-.0008*mature+.002*grown+.0015*child)*base
      }
      z-=.0038*(face.cheek-.5)*cheek
      z-=.002*grown*face.brow*bump(y,.132,.011)*bump(a,.031,.023)
      z-=.007*grown*(face.chin-.5)*jaw*bump(x,0,.03)
      if(z<-.04&&mouth>.001){
        // The middle of the upper lip sits between two shallow arcs.
        // Bend the loops together so the lower lip meets both of them.
        const bow=.00072*bump(a,.008,.0055)-.00028*bump(a,.016,.005)
        x*=1+(lipWidth-1-(.013+.019*softFace)*grown)*mouth
        const turn=(.0037*child+(.0007*(1-relaxed)+.00155*mature)*grown)*bump(seam,0,.006)
        const lift=(.00065+.00115*relaxed)*grown+turn+.00081*(face.cheek-.5)*Math.sign(x)
        y+=mouth*((seam*(fullnessAtLip-1)+bow)*width+lift*corner*ease((.036-a)/.012))
        // The packed head already has both lip rolls. Set them back
        // together and carry the hollow below them into the chin.
        const centre=ease((.026-a)/.017)
        z+=centre*((.0028-.0009*(lipHeight-1))*bump(seam,0,.011)+.00085*bump(a,0,.004)*bump(seam,.011,.005))
        z-=.0046*bump(seam,-.015,.009)*bump(a,0,.022)
      }
    }
    if(group==='skin'&&grown){
      if(cropped||gathered)z=napeDepth(y,z,grown,cropped)
      if(cropped&&y>.055&&z>-.043){
        // The clipped sides share the taper of the skull. Leave room
        // for the turn of the hair over the ear and into the nape.
        const under=grown*ease((y-.055)/.037)*ease((.22-y)/.059)
        x*=1-.063*under*ease((z+.043)/.035)
        z-=.007*under*ease((z-.019)/.052)
      }
      // Fill the corners of the chin, carry the mandible back towards the ear.
      const jaw=ease((.076-y)/.058),side=ease((a-.012)/.035),cheek=bump(y,.088,.029)
      x*=1+grown*(side*((.053-.078*softFace)*jaw+.012*cheek-.018*ease((y-.109)/.061))+.073*bump(y,.009,.014))
      y-=(.0028-.0038*softFace)*grown*side*jaw
      y+=.0018*grown*bump(y,.004,.016)*bump(a,0,.026)
      if(z<-.037){
        z+=.0024*softFace*grown*bump(a,.022,.023)*bump(y,.13,.011)
        // A shallow crease keeps the upper and lower lip in contact.
        z-=.00145*grown*width*bump(seam,0,.0021)
        y+=grown*(.17-.16*mature)*seam*bump(seam,0,.009)*width
        y-=.0006*(1-relaxed)*grown*mouth*corner
      }
    }
    // Move the socket, lids and cornea together, including the shared
    // vertices at their boundaries. Ease out into the upper cheek.
    if(z<-.035&&y>.057&&y<.152){
      const outer=ease((.065-a)/.015)*ease((.152-y)/.022)
      const orbit=outer*ease((a-.004)/.009)*ease((y-.081)/.018)
      x+=(x-Math.sign(x)*.031)*(eyeSize-1)*orbit
      // Spread the drop over the whole cheek. Let the bridge carry
      // part of it so the two sides of the nose stay together.
      const cheek=outer*ease((y-.057)/.042)*ease(a/.021)
      y+=((y-.1125)*(eyeSize-1)-eyeDrop)*lerp(orbit,cheek,child)
    }
    if(mature&&group.startsWith('eye')&&i<64){
      // Thicken the fold above and the pouch below, leaving the
      // moving lid margin, corners and cornea where they were.
      const roll=mature*Math.sin(i%32*Math.PI/16)**2
      y-=(i<32?.0006:.0015)*roll
      z-=(i<32?.00045:.0014)*roll
    }
    // Seat the eyeball behind the margin of the lids. Keep the centre
    // of the cornea forwards and turn the sides back into the socket.
    if(group.startsWith('globe')||group.startsWith('eye')){
      const radius=(Math.abs(x)-.032-eyeSpacing)/.016
      const rim=group.startsWith('globe')?1:ease((Math.floor(i/32)-1)/3)
      y+=(y-.1125)*.064*rim*grown
      z+=rim*grown*(.0011+.00205*radius*radius)
    }
    const down=Math.max(0,.097-y)
    // Growth runs down at the chin and lies close at the angle of
    // the jaw. A uniform drop across the cheeks squares off the beard.
    const chin=1-ease((a-.004)/.062)
    const growth=beard*ease((.049-y)/.048)*(.12+.88*chin)
    const depth=beard*ease((.057+.025*ease(a/.061)-y)/.042)*(full?.003+.004*chin:.0018)
    if(group==='skin'&&Math.abs(z)<.021&&Math.abs(y-.098)<.026)temple=Math.max(temple,Math.abs(x))
    if(ear){
      x-=Math.sign(x)*.0015*grown
      z-=.002*grown
      if(ring&&!covered&&!underHair){
        // Keep the concha clear of the cheek and let the rim rise
        // above it. The back and root stay buried in the head.
        const back=ease((z+.004)/.018)*ease((y-.075)/.036)
        const floor=temple+relief[ring]+.003*back
        x=Math.sign(x)*Math.max(Math.abs(x),floor)
      }
    }
    const p=up(x+depth*x*7,y-down*length-chinDrop*ease((.087-y)/.071)-growth*(full?.014+.007*face.chin:.003),z-depth*ease(-z/.052))
    if(group.startsWith('globe')){
      if(i===22)eyes.push(p)
      // The whites sit under the upper lid and turn into shadow at
      // both corners. Keep the small corneal glint brighter than either.
      const centre=Math.sin((i%15+1)*Math.PI/16)
      const light=(i<15?.27:i<30?fill:fill*.86)*(.49+.51*ease(centre/.84))
      clay.of('wet',()=>clay.vertex(p,shade(white,light),onHead))
      return
    }
    const cheeks=bump(a,.043,.031)*bump(y,.078,.029)
    const nose=bump(a,0,.021)*bump(y,.08,.018)
    const orbit=bump(a,.031,.024)*bump(y,.115,.014)
    const flush=blend(warm,rose,.42*Math.max(nose*(1-.34*pale),(.64+.25*face.cheek)*cheeks))
    const line=width*(1-.45*corner)*bump(seam,0,.0014+.0006*face.parted)
    const colour=shade(blend(flush,lip,lips*(.82-.23*skin[0])*(1-.5*pale+transmission/3)),1-.27*line)
    const nostril=bump(a,.0094,.0035)*bump(y,.0722+.002*grown+.18*(a-.0089),.00265)
    const lower=bump(a,.032,.024)*bump(y,.101,.012)
    const fold=bump(a,.019+.38*(.072-y),.004)*bump(y,.06,.021)
    const hollow=bump(a,.032,.018)*bump(y,.095+12*(a-.035)**2,.0038)
    const corners=bump(a,.025,.0045)*bump(y,.047,.004)
    const philtrum=bump(a,0,.0036)*bump(y,.062,.007)
    // Ambient light reaches less of the temples under a brim, the
    // sockets under the brow and the underside of the jaw.
    const cap=(brim||helmet)?.15*ease((y-.105)/.053):0
    const jaw=ease((.045-y)/.04)
    const brow=old&&y>.135&&y<.165?old*bump(a,.016,.03)*(
      .23*bump(y,.144,.0024)+.17*bump(y,.155,.0023)):0
    const bridge=bump(a,.013,.006)*bump(y,.096,.018)
    // Keep the shallow creases in the same complexion as the hands.
    // The contact pass already darkens the hollows under the brow and nose.
    const value=1-(.14-.11*child-.054*softFace*grown)*orbit-.075*grown*bridge+.04*lower-.22*jaw-cap-brow-(.55-.19*child)*nostril-
      .20*old*fold-.12*old*hollow-(.075+.044*old)*grown*corners-.12*grown*philtrum*(1-.5*transmission)
    const front=ease((.01-z)/.079)
    let paint=shade(colour,lerp(.95-.22*jaw-cap,value,front)),bone=onHead
    if(z<.009&&!ear){
      const flush=((.23+.085*face.cheek)*cheeks+.29*nose*(1-.34*pale))*ease((-.01-z)/.044)
      const trough=grown*(.32+.23*old)*bump(y,.097,.008)*bump(a,.031,.019)
      const shadeOfBeard=look.beard==='none'||look.beard==='moustache'?0:ease((.044+.05*ease((a-.014)/.05)-y)/.033)*ease((.073-a)/.026)*(1-lips)*front
      paint=[paint[0]*(1+.114*flush-.18*trough-.061*shadeOfBeard),
             paint[1]*(1-.108*flush-.1*trough-.056*shadeOfBeard),
             paint[2]*(1-.053*flush+.08*trough-.049*shadeOfBeard)]
    }
    if(group==='skin'&&z<-.025){
      const bridge=bump(a,0,.0063)*bump(y,.102,.018)
      const plane=bump(a,.0105,.005)*bump(y,.096,.018)
      const underside=bump(y,.072+13*a*a,.0047)*bump(a,0,.013)
      const tip=bump(y,.081,.0065)*bump(a,0,.009)
      paint=shade(paint,1+grown*(.08*bridge-.063*plane-.14*underside*(1-.5*transmission)+.12*tip))
      const part=face.parted*bump(seam,.0027,.0038)*ease((.018-a)/.009)
      const arc=.26+.74*Math.min(1,(a/.0255)**2.4)
      const lift=Math.max(mouth*arc*ease((.046-a)/.021),.38*part,.38*cheeks*ease((.069-a)/.023)*ease((.107-y)/.019))
      if(lift>.001)bone=[bones.head,smile,lift*(x<0?.9:1)]
    }
    if(ear){
      // The outer helix catches light even on the side turned away
      // from the window. A second, smaller ridge crosses the bowl.
      const light=[.65,.96,1.16,.82,.61,1.02,.86,.54,.48][ring]
      const lobe=ease((.088-y)/.016)
      paint=shade(blend(skin,rose,ring===2||ring===3?.92:.52+.37*lobe),lerp(light,1.05,lobe))
    }
    if(group.startsWith('eye')){
      const layer=Math.floor(i/32),upper=i%32<=16
      if(upper&&layer>=2){
        // The corners stay put. Draw the upper lid over the whole curved
        // opening, with more slack at the crease than at the lash line.
        const arc=Math.sin((i%32)*Math.PI/16)**1.48
        bone=[bones.head,gazing.lids,arc*(layer===2?.4:layer===3?.71:1)]
      }
      if(layer===4&&upper&&i%32>=2&&i%32<=13)lashes.push({p,bone})
      if(layer===5&&!upper&&i%32>=18&&i%32<=30)water.push(p)
      if(layer===0&&!upper)paint=shade(paint,1-.225*old)
      if(layer===1)paint=shade(paint,upper?1.03:1+.08*old)
      if(layer===2)paint=shade(paint,lerp(upper?.69:.85,.97,child))
      if(layer===5)paint=upper?shade(ink(0x3c2923),.65):shade(rose,.73)
      if(layer===4&&upper)paint=shade(blend(skin,ink(look.browInk),.59),.42)
    }
    let stubble=0,bearded=false
    if(group==='skin'&&look.beard!=='none'&&z<-.011&&y<.098){
      const moustache=bump(y,.059-.006*ease(a/.028),.0058)*ease((.032-a)/.007)
      const coverage=Math.max(look.beard==='moustache'?0:whiskers,moustache)*(1-lips)
      const shaved=look.beard==='stubble'
      // A broken edge thins through stubble to skin, with the darkest
      // growth under the jaw. Keep the centre of the lips clear.
      const grain=Math.sin(x*413+y*773)*Math.cos(y*287-x*641)
      stubble=coverage*(shaved?.068:.103)
      bearded=!shaved&&coverage>.13
      const density=shaved?.023:(full?.906:.72)+.084*grain
      paint=blend(paint,shade(beardInk,.84+.4*grain),coverage*density)
      if(locks&&coverage>.17&&lips<.16)roots.push({p,bone,paint,coverage,lip:y>.046&&a<.031})
    }
    const freckles=group==='skin'&&z<-.054?Math.max((freckled?.105:0)*grown*bump(y,.084,.013),
      .065*old*bump(y,.109,.063))*ease((.065-a)/.017):0
    // Let the broad planes of a young cheek carry the light through
    // the small folds at the wing of the nose and under the eye.
    const soft=group==='skin'?front*bump(y,.079,.035)*(.51+.49*child+.19*softFace*grown-.27*old):0
    const outer=soft*ease((a-.021)/.032)
    if(soft)paint=shade(paint,1+.11*child*soft+.06*outer)
    const v=clay.vertex(p,paint,bone,Math.max(stubble,freckles),ear?.46:Math.max(nose*.38,lips*.12)+soft*.09)
    if(bearded||group.startsWith('eye')&&i>=128)fibres.push(v)
    if(group.startsWith('eye')&&i<64&&i%32>16){
      // Carry the cheek normal part way through the tear trough where
      // the narrow lower lid meets the wider triangles of the cheek.
      clay.comb(v,[x*9,-.08,-1],i<32?.52:.32)
    }else if(soft>.01){
      const bag=grown*bump(a,.029,.022)*bump(y,.094,.009)
      // The broad curve of a young cheek continues into the nose.
      // Keep the tip round without carrying a sharp fold out to the ear.
      const plane=(.46-.34*nose)*soft+.31*outer+.18*bag
      const roll=child*front*bump(y,.073,.023)
      clay.comb(v,[x*9,(y-.08)*4,-1],lerp(plane,.93-.27*nose,roll))
    }
  })
  clay.of('hard',()=>{
    for(const {p:[x,y,z],bone} of lashes){
      const base=shade(ink(look.browInk),.44)
      const l=clay.vertex([x-.00051,y,z],base,bone),r=clay.vertex([x+.00051,y,z],base,bone)
      clay.face(r,l,clay.vertex([x+.0012*Math.sign(x),y+.0011,z-.002],base,bone))
    }
    base+=3*lashes.length
  })
  // These fine ribbons lie flat against the skin. A hair highlight
  // or a gap in their coverage can erase half a pale brow in sunlight.
  const browStart=base
  part('brows','skin',(x,y,z,group,i)=>{
    const fade=ease((Math.abs(x)-.038)/.014)
    const strand=group==='strays',edge=!strand&&i%3!==1
    const fibre=blend(browInk,skin,(strand?.083:edge?.57:.22)+.1*fade+.07*child)
    // Let the tail rise with the arch, not just the inner end.
    const arch=ease((Math.abs(x)-.012)/.039)
    const rise:Skin=[bones.head,smile,(.33+.085*arch)*(x<0?.84:1)]
    // Vary the resting sweep without tipping both inner ends down.
    y+=grown*(.0013*(face.lids-.5)*arch-.0012*bump(Math.abs(x),.034,.021)-.00039*Math.sign(x))
    y+=child*(.0024*(1-arch)+.0023*bump(Math.abs(x),.036,.013)+.00074*Math.sign(x)*(face.lids-.5))
    y+=grown*(.00085*(1-arch)+.0023*softFace*bump(Math.abs(x),.036,.016)+.0016*relaxed*(1-arch))
    if(strand&&i%3===2)y+=.0009
    clay.vertex(up(x,y-eyeDrop*.69+.00015*grown*ease((.039-Math.abs(x))/.024),z-.002*face.brow*grown-.0006*child),shade(fibre,strand?.44:.8-.16*child),rise)
  })
  for(let i=browStart;i<base;i++)fibres.push(i)
  const sweep:XYZ[]=[]
  const fringe=look.hair==='fringe'?.021:look.hair==='short'?.012:look.hair==='side'?.009:look.hair==='buzz'?.012:0
  const knitted=look.hat==='beanie'||look.hat==='pompom'||look.hat==='earflaps'
  const capped=(brim||knitted)&&(cropped||curls)||brim&&look.hair==='fringe'
  const fitted=capped||look.hat==='none'&&(gathered||look.age>=17&&(cropped||curls||look.hair==='bald'))
  if(look.hat==='none'&&(long||look.hair==='bob')){
    const before=clay.freeVertices
    clay.of('hair',()=>looseHair(clay,look,hair,sweep))
    base+=before-clay.freeVertices
  }else if(!fitted&&!covered&&look.hair!=='bald')part('hair',curls?'curls':'hair',(x,y,z,group,i)=>{
    // Rotate the parting around the oval of the crown. Sliding it
    // sideways would push the temple locks through the scalp.
    if(!cropped&&!curls){
      const theta=(face.bridge-.5)*.54*ease((y-.132)/.058)*ease((.04-z)/.08)
      const c=Math.cos(theta),s=Math.sin(theta),across=x*c-.82*z*s
      z=z*c+x*s/.82
      x=across
    }
    const volume=curls?(look.hair==='afro'?.27:.1):look.hair==='buzz'?-.012:0
    const cap=ease((y-.081+.16*z-.055*x)/.052)
    const tuck=1+volume-(look.hat==='none'?0:(.12+volume)*cap)
    if(long){
      // A sweep hangs off the cheek and rolls back in at the shoulder.
      // Keep neighbouring strands together through the last turn.
      const fall=ease((.112-y)/.18),angle=Math.atan2(x,-z)
      const curl=bump(y,-.013,.071),wave=look.hair==='waves'?Math.sin(y*49+2*angle):0
      x+=Math.sin(angle)*(.021*fall+.016*curl+.008*wave*fall)
      z+=fall*(.015+.009*wave)
      y-=fall*(.055+.013*Math.cos(2*angle)+.005*Math.sin(5*angle))
    }
    // Taper the crop over the occiput. Adjacent columns finish at
    // slightly different lengths where the last locks meet the nape.
    const nape=cropped&&child?child*ease((.146-y)/.074)*ease((z-.012)/.059):0
    if(nape){
      y-=nape*(.066+.006*Math.cos(i*2.7)+.004*Math.sin(i*1.41))
      z-=.026*nape*nape
      x*=1-.09*nape
    }
    if(look.hair==='thinning'||look.hair==='receding')y+=.03*bump(y,.166,.046)*ease(-z/.08)
    const wisp=group==='wisps',column=i%40
    // Where the short locks turn back into the scalp, let the last
    // few millimetres break into strands over the temple and cheek.
    const row=wisp?4+Math.floor(i%18/3):Math.floor((i-1)/40)
    const temple=ease((Math.abs(x)-.042)/.028)*ease((.035-z)/.035)*ease((row-6)/2)
    if(temple){
      y-=temple*(wisp&&i%3===1?.01:.0035)
      x*=1+.018*temple
    }
    if(locks&&look.hat==='none'){
      const overBrow=ease((-z-.037)/.032)*ease((row-3)/5)
      const wave=Math.sin(x*92+face.bridge*6)
      // A low dome across the fan and its first rings. The long
      // sweep has fewer rows at the back than over the forehead.
      if(!wisp&&i<40){x*=1.8;z*=1.8}
      const rise=ease((y-.184)/.048)
      y=lerp(y,.24+.004*form-5.3*x*x-3.98*(z-.004)**2,rise)
      if(!wisp&&i===40)y-=.0011
      if(cropped&&look.hair==='side'){
        const recede=old*overBrow*(.012+.026*ease(Math.abs(x)/.048))
        y+=recede
        z+=recede*.58
      }
      y-=overBrow*fringe*(look.hair==='buzz'?1-.31*wave:.73+.27*wave)
      // A fringe drops along the forehead as it leaves the parting.
      // Moving it forwards with the drop makes a projecting brim.
      z+=overBrow*fringe*(look.hair==='fringe'?.61*ease((.204-y)/.035)-.38:-.38)
      // A bob or longer cut falls outside the rim of the ear.
      if(!cropped)x*=1+.105*bump(y,.105,.053)*bump(z,.005,.056)
    }
    // Nine rings of forty. Skip the fan point after the first ring.
    if(locks&&!wisp&&i<=360&&i!==40)sweep[i<40?i:i-1]=[x*tuck,y,z*tuck]
    const p=up(x*tuck,y,z*tuck)
    const edge=locks&&!wisp&&row>=7&&row<=9?ease((row-6)/2)*.38:0
    // Under the free ends keep a solid sweep against the neck.
    const fall=!cropped?ease((.121-y)/.081):0
    const parting=!wisp&&column===22&&y>.17&&z<.035
    const light=wisp?.95:.89+.145*Math.sin(column*1.41)+.082*Math.cos(column*2.2)
    const roots=look.age<45&&look.hairLeft===1?blend(hair,ink(look.hairBase),.65*ease((y-.14)/.09)):hair
    const colour=shade(roots,light*(parting?.57:1)*(1-(look.hat==='none'?0:.32*cap)))
    const root:Skin=y<0?[bones.head,bones.neck,ease(-y/.1)]:onHead
    // The last ring folds inwards. Across the dark lining, the fan
    // closing the sweep has no common grain to carry a hair highlight.
    if(!cropped&&!wisp&&i>=361){
      clay.of('cloth',()=>clay.vertex(p,shade(roots,.49),root))
      return
    }
    const v=clay.vertex(p,colour,root,wisp?i%3*.004:Math.min(column,40-column)*.012,(1-fall)*Math.max(edge,wisp?.12:.29*nape*nape,temple*(wisp?.37:.5)))
    clay.comb(v,scalpNormal(x,y,z,long))
  })
  if(look.hat!=='none'&&!helmet&&!covered)part('beanie',brim?'cloth':'knit',(x,y,z,_,i)=>{
    const row=Math.floor(i/40)
    if(look.hat==='beret'){
      const crown=ease((y-.155)/.085),flared=.26*bump(y,.205,.048)
      clay.vertex(up(x*(1+flared)+.007*crown,.156+(y-.15)*.76+.14*x,z*(1+flared)-.028*crown),
        shade(ink(look.hatInk),row<5?.67:1),onHead)
      return
    }
    if(brim){
      // Pull the slouch out of the knitted crown and flatten its cuff.
      const rise=ease((y-.155)/.112)
      clay.vertex(up(x-.017*rise,.159+(y-.146)*.78,z-.032*rise),shade(ink(look.hatInk),row<5?.74:1),onHead)
      return
    }
    const rib=row<=6?(i%2?1.13:.76):1
    const light=row<2?.58:row===6?1.21:row===7||row===8?.54:1
    const flap=look.hat==='earflaps'?ease((.204-y)/.052):0
    clay.vertex(up(x*(1+.11*flap),y,z),shade(ink(look.hatInk),light*rib),onHead)
  })
  const shell=!lightClothes&&look.age>=18&&(look.top==='jacket'||look.top==='puffer')
  if(!lightClothes)part('neck','skin',(x,y,z)=>{
    const t=ease((y+.05)/.11)
    const bone:Skin=y<-.05?[bones.torso,bones.neck,ease((y+.12)/.07)]:[bones.neck,bones.head,t]
    // The neck widens into shoulders below the collar. Keep that flare
    // inside the cloth even when the head turns away from the torso.
    const fit=(1-.17*child)*(1-.824*ease((.006-y)/.102))
    if(shell&&look.scarf===undefined)x*=1+.17*bump(y,-.031,.03)
    const throat=bump(y,-.012,.013)*ease((.029-z)/.043)
    const slack=mature*bump(y,-.008,.032)*ease(-z/.032)
    neckVertex(clay,up(x*fit,y-.003*slack,z*fit-.004*slack),warm,.77-.24*throat,bone)
  })
  const jointAt=shoulderOf(look),padded=look.top==='puffer',coat=look.top==='coat'||look.top==='parka'||look.top==='raincoat'
  const extension=look.legs?jointAt-(.153-.021*form):0
  const armDistance=(x:number,y:number)=>(Math.abs(x)-jointAt)*Math.sin(SPREAD)+(1.362-y)*Math.cos(SPREAD)
  // At a right angle the hip bone carries the cloth through half the
  // turn. Compress the material that would otherwise enter the seat.
  const sitBack=(y:number,z:number,share:number)=>{
    if(!seated||z<0||y>.94)return z
    const half=(1-share)*Math.SQRT1_2
    return Math.min(z,(.106-half*(.961-y))/(half+share))
  }
  const jacket=look.top!=='sweater'
  const wool=look.top==='coat',work=look.top==='work'
  const fastened=!wool&&(look.second>>>3)%5!==0
  const gather=gathers(look,seated)
  // Seven cross sections under the loose scarf, from hem to collar.
  // Keep the highest fold of the quilt, lapel or zip in each section.
  const chestDepth=!lightClothes&&look.scarf!==undefined?new Float32Array(14):undefined
  const buttons:{p:XYZ;bone:Skin}[]=[]
  const knit=ink(look.second),teeth=shell?blend(top,ink(0x635f5d),.63):blend(knit,ink(0x838182),.64)
  // The slider is the last part of the facing. Follow the actual depth
  // of the teeth even on a quilted front and over a full chest.
  let slideBase=0,slideTop=0
  const garment=(x:number,y:number,z:number,group:string,i:number)=>{
    let crease=0,hang=0
    const side=Math.sign(x),sleeve=group.startsWith('sleeve')
    let bone=upper,colour=top
    if(sleeve){
      x+=side*extension
      const t=armDistance(x,y)
      const arm=armSkin(side,t)
      // The first row belongs to the stitched armhole. Ease the sleeve
      // onto the arm over the next rows, especially under the armpit.
      const along=ease((i/32+.75)/5)
      bone=i<160?[bones.torso,arm[1],along*(arm[0]===bones.torso?arm[2]:.5+.5*arm[2])]:arm
      crease=.052*sleeveFolds(t)
      if(look.trim==='yoke'&&t<.11)colour=blend(top,knit,.45)
      if(t>.54)colour=shade(top,.64)
      const quilt=padded?.5+.5*Math.cos((t-.11)*67+z*9):0
      // The return of the cuff closes inside the wrist even on a bent arm.
      const add=i>=32*32?-.5:along*(padded?(.06+.22*quilt)*(1-ease((t-.50)/.04)):.07)
      x+=add*(x-side*(jointAt+t*Math.sin(SPREAD)));z*=1+add
      if(work&&t>.39&&t<.45)colour=ink(0xc9cfbc)
      if(padded)colour=shade(colour,shell?.74+.33*quilt:.59+.48*quilt)
    }else{
      if(shell&&fastened&&group.startsWith('front')){
        // Keep the teeth together up to the slider. Above it the two
        // tapes part towards the ends of the collar, even on a broad chest.
        const k=i%10,open=ease((y-1.304)/.126)
        const half=.001+.036*open
        const reach=k<3?half*k*.5:half+[0,.002,.0035,.005,.009,.014,.026][k-3]
        z-=Math.max(0,Math.abs(x)-reach)*.17
        x=side*reach
      }else if(fastened&&group.startsWith('front')){
        // Draw both edges together over the chest. Keep the width of
        // the raised seam, with room for a small opening at the throat.
        const k=i%10,open=ease((y-1.15)/.26),close=open*(1-.45*ease((y-1.362)/.051))
        const width=.076-.027*ease((y-1.34)/.08)
        const shift=Math.min(width*close,Math.max(0,Math.abs(x)-.001-.0036*Math.max(0,k-3)))
        x-=Math.sign(x)*shift
        z-=shift*(.26+.098*open)
      }
      const chest=ease((y-1.11)/.2)*ease((1.466-y)/.08)
      x+=extension*chest*x/.16
      const waist=round*bump(y,1.08,.165)
      x*=1+.105*waist
      z-=.028*waist*ease(-z/.12)
      const share=ease((1.37-y)/.13),angle=Math.atan2(x,-z)
      if(look.trim)colour=fabricDye(look,top,knit,angle,y-.961)
      // The down expands between the rows of stitching. A parka instead
      // gathers at the waist and carries the roll of a hood at the neck.
      const quilt=padded?.5+.5*Math.cos((y-.91)*69+.8*Math.cos(2*angle)):0
      const parka=look.top==='parka'
      const fold=padded?0:gather(angle,y-.961)*(coat?.45:1)
      const down=shell?.058+.096*lerp(.96,quilt,ease(Math.abs(angle)/.44)):.052+.147*quilt
      const padding=share*(padded?down:coat?.09:.015)
        +(parka?.28*ease((y-1.355)/.089)-.106*bump(y,1.08,.053):0)
        +fold/.15
      x*=1+padding;z*=1+padding
      // Roll the wool facing out over the chest. Keep its outer edge
      // buried in the coat, and turn the lapel back in at the collar.
      if(wool&&group.startsWith('front')){
        const k=i%10,roll=ease((y-1.17)/.165)*ease((1.424-y)/.056)
        x+=side*roll*Math.max(0,k-3)*.008
        z+=roll*(k<4?0:k<8?-.009:k===8?.005:.036)
      }
      const hem=ease((1.09-y)/.22)
      if(coat){
        const extra=parka?.15:.26
        // Long, heavy panels drop from the hip. The vents spread
        // over the legs and the lining follows the same hem.
        const flute=hem*hem*(.044+.061*Math.cos(angle*7+look.form*3))
        x*=1+flute;z*=1+flute
        y-=hem*extra*(seated?.12+.25*ease(-z/.12):1)
        if(seated){
          // Only the front folds across the lap. The back follows the
          // cushion below, outside the trouser waistband.
          const lap=hem*ease((.06-z)/.1)
          z*=1-.28*lap
          z-=.025*ease((Math.abs(x)-.02)/.08)*lap
        }
      }
      z=sitBack(y,z,Math.max(0,Math.min(1,(.91-y)/.082)))
      if(y<.84)bone=[z<0?drape.front:drape.back,limb(side,'thigh'),ease((Math.abs(x)-.042)/.115)]
      else if(y<.94)bone=joint(.91-y,.082,bones.pelvis,limb(side,'hip'),limb(side,'thigh'))
      else bone=joint(y-.961,.11,bones.pelvis,bones.waist,bones.torso)
      if(padded)colour=shade(colour,shell?.7+.38*quilt:.53+.55*quilt)
      if(work&&y>.999&&y<1.064)colour=ink(0xc9cfbc)
      if(look.pattern==='block'&&y>1.24&&y<1.35)colour=knit
      crease=(padded?.021:wool?.032:.061)*trunkFolds(angle,y-.961)
      hang=ease((.94-y)/.28)*.55
      colour=shade(colour,1-.28*bump(y,1.25,.094)*Math.sin(angle)**4-.16*bump(y,.892,.023)+fold*12)
      if(group.startsWith('front')){
        const k=i%10
        if(i===174)slideBase=z
        if(i===184)slideTop=z
        crease=0
        if(shell&&fastened&&k<=2)colour=shade(blend(top,knit,.19),[.54,.48,.28][k])
        else if(k<=2)colour=shade(fastened?top:knit,[.86,.75,.49][k])
        else if(wool){
          colour=shade(top,k===3?.48:k===6?1.38:.97)
          if(k===4&&[5,8,11,14].includes(Math.floor(i/10))&&(x>0||look.second%2)){
            buttons.push({p:[x+side*.022,y,z-.003],bone})
          }
        }
        else if(k===4||k===5)colour=shade(teeth,k===4?.96:.61)
        else colour=shade(top,k===3||k===6?.44:k===7?1.55:1)
      }
      if(group.startsWith('welt'))colour=shade(top,[.55,.79,.16,1.62,.92,.6][i%6])
      if(group==='slider'){
        if(shell&&fastened){
          const tip=i<3
          x=side*(tip?.004:.006)
          y=tip?1.293:1.316
          z=tip?slideBase-.004:slideTop-.001
          colour=ink(tip?0x555252:0xaaa49c)
        }else colour=ink(i%3===1?0xb7b4af:0x787777)
      }
      if(group==='collar')colour=shade(top,.72)
      if(group==='lining')colour=shade(top,.21)
    }
    if(y>1.19){
      // Shape both sides of the stitched seam together.
      const slope=ease((Math.abs(x)-.055)/.119)*ease((y-1.19)/.17)
      x+=side*.016*grown*slope
      y+=.019*grown*slope
      if(shell){
        // The shoulder rises over the joint before rounding into the sleeve.
        const cap=bump(Math.abs(x),jointAt+.016,.052)*ease((y-1.265)/.112)
        y+=.014*cap-.005*slope
        x*=1-.022*slope
        const seam=bump(Math.abs(x),jointAt-.008,.01)*ease((y-1.24)/.11)
        colour=shade(colour,1-.21*seam-.25*bump(y,1.255,.067)*bump(Math.abs(x),jointAt+.005,.04))
      }else{
        y-=(.013-.007*bump(Math.abs(x),.147,.026))*slope
        x*=1-.063*slope
      }
    }
    if(chestDepth&&x>=0&&x<.112&&z<-.06&&!sleeve){
      const section=Math.round((y-1.10)/.045)
      // Separate the raised fastening from the cloth beside it.
      const k=section*2+Number(x>.046)
      if(k>=0&&k<chestDepth.length)chestDepth[k]=Math.max(chestDepth[k],-z)
    }
    const sheen=group==='sweater'||sleeve||group.startsWith('welt')?1.32:1
    // The edge rolls into the lining. Keep the outside normal facing
    // out instead of averaging it with the underside of the coat.
    const edge=(group==='sweater'||group==='lining')&&i<40
    const v=clay.vertex([x,y,z],shade(colour,edge?.6:sheen),bone,crease,hang)
    if(edge)clay.comb(v,[x*5,-.16,z*8])
  }
  if(!lightClothes){
    part('sweater',work?'shell':topFabric(look),garment)
    if(jacket)part('facing',wool?'wool':'cloth',garment)
  }
  if(!lightClothes)part('trousers',look.bottom==='jeans'?'denim':'cloth',(x,y,z)=>{
    const side=Math.sign(x),down=.961-y
    const tuck=look.shoes==='boots'?ease((.267-y)/.082):ease((.22-y)/.062)
    x-=tuck*.49*(x-side*.092)
    z*=1-.48*tuck
    const tucked=seated?ease((y-.786)/.097):ease((y-(coat?.729:.83))/(coat?.119:.085))
    if(seated&&y>.75){
      // The seam slackens underneath the pelvis and the seat flattens the back.
      z=sitBack(y,z,Math.max(0,Math.min(1,(down-.05)/.1)))
      y+=.028*ease((.04-Math.abs(x))/.04)*bump(y,.81,.051)
    }
    // Tuck the waistband after flattening the seat, or both layers
    // end up on the same plane. The bent hip needs more clearance
    // and even a long coat now ends just above the thigh.
    const clearance=seated?.075:0
    x*=1-(.16+.045*form+clearance)*tucked
    z*=1-(.21+.08*form+clearance)*tucked
    const bone:Skin=down>.3?joint(down-.44,.075,limb(side,'thigh'),limb(side,'knee'),limb(side,'shin')):
      Math.abs(x)<.023&&down<.11?[limb(-1,'hip'),limb(1,'hip'),ease((x+.023)/.046)]:
      joint(down-.05,.10,bones.pelvis,limb(side,'hip'),limb(side,'thigh'))
    const washed=look.wash&&look.bottom==='jeans'?wornDenim(bottom,look.wash,down,z):bottom
    const dye=shade(washed,.96-.18*ease((y-.76)/.15))
    const slack=.018+.06*bump(y,.53,.077)+.075*bump(y,.15,.07)
    if(seated)seatedTrouser(clay,side,[x,y,z],dye,bone,slack,look.shoes==='boots')
    else clay.vertex([x,y,z],dye,bone,slack)
  })
  const gloves=look.gloves!==undefined
  const handStart=base,pad=blend(skin,rose,.24)
  // Less pigment on the inside of a hand, most visible on darker skin.
  const palm=blend(skin,ink(0xd8ae92),.033+.118*(1-ease(skin[0]/.5)))
  part('hands',gloves?'knit':'skin',(x,y,z,group,i)=>{
    const side=Math.sign(x),thumb=group.startsWith('thumb'),finger=group.startsWith('finger')
    x+=side*(jointAt-(.153-.021*handForm))
    const t=(armDistance(x,y)-.577)/hand
    const bone:Skin=thumb?[limb(side,'hand'),limb(side,'thumb'),ease((t-.015)/.034)]:
      finger?joint(t-.096,.023,limb(side,'hand'),limb(side,'fingers'),limb(side,'tips')):
      [limb(side,'fore'),limb(side,'hand'),ease((t+.03)/.038)]
    // Warm pads and a crease at the middle joint.
    const tip=finger||thumb,back=tip&&i>6&&(i-1)%6<3
    const out=(Math.abs(x)-jointAt)*Math.cos(SPREAD)+(y-1.362)*Math.sin(SPREAD)
    const inner=ease((-out+.004)/.019)*ease((t-.008)/.042)
    const knuckle=ease((out+.003)/.012)*(bump(t,.072,.013)+.77*bump(t,.11,.008))
    const pigment=shade(blend(tip&&!back&&t>.026?pad:skin,palm,inner),1-.18*knuckle)
    const crease=finger?.055*bump(t,.11,.008):0
    // Padding sits on the back of the hand. The palm and fingers keep
    // their grip on the rail and the inside of a pocket stays clear.
    if(gloves){
      const pad=.0035*ease(out/.015)*ease((t+.02)/.046)*ease((.15-t)/.064)
      x+=side*pad*Math.cos(SPREAD)
      y+=pad*Math.sin(SPREAD)
    }
    const yarn=gloves?shade(ink(look.gloves!),.78+.22*ease((t-.012)/.02)-.14*inner):undefined
    const v=clay.vertex([x,y,z],yarn??shade(pigment,.99-crease),bone,0,tip?.07:0)
    // Let the highlight flow across the webs into each finger.
    if(tip?t<(thumb?.053:.104):t>.058){
      const normal=Math.tanh((out+.004)/.007)
      const share=thumb?.78*ease((.053-t)/.025):finger?.92*ease((.104-t)/.02):.85*ease((t-.058)/.022)
      clay.comb(v,[side*normal*Math.cos(SPREAD),normal*Math.sin(SPREAD),z*14],share)
    }
  })
  if(!lightClothes&&look.shoes==='boots')part('shoes','hard',(x,y,z,group,i)=>{
    const leather=ink(look.shoeInk),side=Math.sign(x)
    const lace=group.startsWith('lace'),row=Math.floor(i/18)
    const sole=blend(leather,ink(0x161717),.82)
    const colour=lace?blend(leather,ink(0xc3b499),.54):row<=4?sole:row===5?shade(leather,1.52):
      row===6||row>=21?shade(leather,.44):row===20?shade(leather,1.27):leather
    const shaft=ease((y-.096)/.064)
    // Extend the shaft above the laces. Its rolled top turns with the shin.
    y+=.049*ease((y-.14)/.016)
    clay.vertex([x,y,z],colour,shaft?[limb(side,'foot'),limb(side,'shin'),shaft]:inShoe(side,z))
  })
  if(chestDepth&&look.scarf!==undefined){
    const scarf=blend(ink(look.scarf),ink(0x777e89),.055)
    part('scarf','knit',(x,y,z,group,i)=>{
      const fringe=group==='fringe',end=group==='end'||fringe,row=Math.floor((i-1)/16)
      const colour=fringe?shade(scarf,.78+.22*(i%2)):end&&(row===2||row===4)?blend(scarf,knit,.54):scarf
      const weight=end?.38*ease((y-1.355)/.07):.38
      if(end){
        // Lay the end over the outer cloth, preserving the packed
        // folds and thickness. Blend back into the turn at the neck.
        const level=Math.max(0,Math.min(6,(y-1.10)/.045)),j=Math.min(5,Math.floor(level))
        const inside=lerp(chestDepth[2*j],chestDepth[2*j+2],level-j)
        const outside=lerp(chestDepth[2*j+1],chestDepth[2*j+3],level-j)
        const depth=lerp(inside,outside,ease((x-.013)/.041))
        const rest=.159+.007*bump(y,1.25,.05)-.029*ease((y-1.26)/.132)
        z+=(rest-depth-.008+.22*(.052-x))*ease((1.408-y)/.046)
      }
      if(!end){
        const edge=ease((Math.abs(x)-.073)/.043)
        x*=1-.12*edge
        y-=edge*.014
      }
      const fold=end?.96+.072*Math.sin(y*173):[.7,.77,1.15,.88,.62,.65,1.07,1.14,1,.76,.62][Math.floor(i/32)]
      const ridge=Math.sin(y*135+x*39+z*13)
      z+=.0025*ridge
      clay.vertex([x,y,z],shade(colour,fold*(1+.14*ridge)),[bones.torso,bones.neck,weight],.024,end?.27:0)
    })
  }
  if(lightClothes||look.shoes!=='boots')dressFigure(clay,look,seated,lightClothes?'clothes':'shoes',side=>
    handStart+model.get('hands')!.groups.find(g=>g.name==='palm '+side)!.start)
  if(!lightClothes&&look.scarf===undefined)clay.of('knit',()=>{
    if(shell){
      // A folded stand, open over the placket. The return is darker
      // where it turns away from the lamps and runs inside the coat.
      const rows=[[1.398,.07,.057,.56],[1.477,.084,.085,1.07],[1.479,.073,.075,1.4],[1.424,.055,.057,.31]].map(([h,w,d,light],j)=>
        Array.from({length:15},(_,i)=>{
          const end=Math.min(i,14-i),a=.39+(2*Math.PI-.78)*i/14
          const c=Math.cos(a),tip=end===0
          const y=h-.024*c-(tip?.008:0)
          return clay.vertex([w*Math.sin(a),y,-.014-d*c],shade(look.trim&&j>1?knit:top,light*(tip?.72:1)),[bones.torso,bones.neck,j===0?0:.15])
        }))
      for(const i of [0,14]){
        const [a,b,c,d]=rows.map(r=>r[i])
        if(i){clay.face(a,b,c);clay.face(a,c,d)}
        else{clay.face(a,c,b);clay.face(a,d,c)}
      }
      clay.sheet(rows.reverse(),false)
      // The inner layer closes the neckline when the head turns.
      const neck=[1.436,1.421].map((h,j)=>Array.from({length:5},(_,i)=>{
        const a=i*2*Math.PI/5
        return clay.vertex([.062*Math.sin(a),h-.015*Math.cos(a),-.021-.066*Math.cos(a)],shade(look.trim?knit:top,j?.46:.59),upper)
      }))
      clay.sheet(neck,true)
      clay.lid(neck[0],[0,1.428,-.02],shade(top,.27),upper,true)
      return
    }
    const rows=[[1.414,.078,.062,.92],[1.45,.063,.059,1.03],[1.457,.059,.058,1.15],[1.45,.043,.041,.59]].map(([h,w,d,light])=>
      Array.from({length:18},(_,i)=>{
        const a=i*Math.PI/9
        return clay.vertex([w*Math.sin(a),h-.017*Math.cos(a),-.014-d*Math.cos(a)],shade(top,light),[bones.torso,bones.neck,.17])
      }))
    clay.sheet(rows.reverse(),true)
  })
  clay.of('hard',()=>{
    for(const {p:[x,y,z],bone} of buttons){
      // Sew the shank into the coat so that, from the side, a button
      // does not float a few millimetres in front of the placket.
      const ring=(r:number,back:number,c:Ink)=>Array.from({length:8},(_,i)=>
        clay.vertex([x+r*Math.sin(i*Math.PI/4),y+r*Math.cos(i*Math.PI/4),z+back],c,bone))
      const face=ring(.010,0,ink(0x53463c)),shank=ring(.005,.021,ink(0x211d1a))
      clay.sheet([shank,face],true)
      clay.lid(face,[x,y,z-.003],ink(0x27212a),bone)
      clay.lid(shank,[x,y,z+.022],ink(0x211d1a),bone,true)
    }
    buildGlasses(clay,look,2,([x,y,z])=>up(x,y-eyeDrop,z-.005))
  })
  if(brim)clay.of('cloth',()=>{
    const cap=look.hat==='cap',cloth=ink(look.hatInk),n=cap?16:28
    const rows=[0,.92,1,.98,0].map((t,j)=>Array.from({length:cap?n+1:n},(_,i)=>{
      const a=(2*i/n-1)*(cap?.99:Math.PI),c=Math.cos(a)
      const reach=t*(cap?.069*(1-.88*Math.sin(a)**2):.056)
      const x=(.085+reach)*Math.sin(a),z=.006-(.095+reach)*c
      const y=.161+.015*c-.32*reach-(j>=3?.004:0)+(cap?-.016*Math.sin(a)**2:.007*Math.sin(3*a)*t)
      return clay.vertex(up(x,y,z),shade(cloth,[.62,1,1.3,.52,.33][j]),onHead)
    }))
    clay.sheet(rows,!cap)
  })
  if(helmet)clay.of('hard',()=>{
    // Lower the rim by 12 mm at the temples and brow, keeping the
    // crown clear of the hair and the vents recessed into the shell.
    const shell=ink(look.hatInk),foam=ink(0x282b30)
    const rows=[[.14,.25],[.34,.248],[.56,.239],[.78,.218],[.93,.19],[.99,.164],[1,.139],[1,.135],[.72,.135]]
    const cap=rows.map(([radius,h],row)=>Array.from({length:32},(_,i)=>{
      const a=i*Math.PI/16,front=Math.cos(a),s=Math.sin(a)
      const vent=i%4===2&&row>=1&&row<=4
      const r=radius-(vent?.066:0),rise=radius*radius*(.029*front-.011)
      const p=up(.097*r*s,h+rise-(vent?.01:0),.015-.118*r*front)
      return clay.vertex(p,vent||row>=7?foam:shade(shell,row===6?.66:1),onHead)
    }))
    clay.sheet(cap,true)
    clay.lid(cap[0],up(0,.251,.015),shell,onHead,true)
  })
  if(helmet||look.hat==='earflaps')clay.of(helmet?'shell':'knit',()=>{
    for(const side of [-1,1]){
      const strap=helmet?ink(0x313135):ink(look.hatInk)
      const path=helmet?[[.09,.159,-.035,.007],[.09,.092,-.041,.006],[.075,.045,-.048,.006],[.051,.012,-.051,.006],[.026,-.003,-.05,.006],[0,-.006,-.05,.006]]:
        [[.099,.162,0,.047],[.108,.114,-.002,.048],[.106,.074,-.005,.038],[.098,.047,-.008,.019]]
      clay.sheet(path.map(([x,y,z,w])=>[-1,0,1].map(u=>
        clay.vertex(up(side*(x+(u?0:.003)),y,z+w*u*side),shade(strap,u?.68:1),onHead)
      )),false)
    }
  })
  if(look.hat==='pompom')clay.of('knit',()=>{
    const cap=ink(look.hatInk)
    const rows=Array.from({length:6},(_,j)=>{
      const h=Math.PI*(j+.16)/5.32
      return Array.from({length:10},(_,i)=>{
        const a=i*Math.PI/5,r=.036*Math.sin(h)*(.97+.08*Math.sin(13*i+7*j))
        return clay.vertex(up(.018+r*Math.sin(a),.288-.033*Math.cos(h),.041-r*Math.cos(a)),shade(cap,1.3),onHead)
      })
    })
    clay.sheet(rows.reverse(),true)
  })
  if(covered)clay.of(look.hat==='headscarf'?'cloth':look.top==='raincoat'?'shell':'knit',()=>headCover(clay,look,up))
  if(fitted)clay.of(curls?'curls':'hair',()=>{
    crop(clay,look,hair,sweep,grown,locks)
    if(gathered)knot(clay,look,hair)
  })
  // The finest eyes and brows take 286 points and 194 triangles.
  // Leave the largest school bag and its straps their full allowance.
  const fine=clay.freeVertices>=bagVertices+286&&clay.freeFaces>=bagFaces+194
  // A thin tear meniscus catches the light along the lower lid.
  if(fine&&look.age>=17)clay.of('wet',()=>{
    for(let i=0;i<water.length;i+=13){
      const strips=water.slice(i,i+13).map(([x,y,z])=>[-1,1].map(t=>
        clay.vertex([x,y+.00038*t,z-.00048],shade(ink(0xb68b7c),t>0?1.06:.71),onHead)))
      clay.sheet(water[i][0]>0?strips:strips.reverse(),false)
    }
  })
  if(fine&&look.age>=17)clay.of('skin',()=>{
    for(let i=0;i<40;i++){
      const side=i<20?-1:1,t=(i%20+.36)/20
      const u=Math.min(9,Math.floor(t*10)),f=t*10-u
      const j=browStart+(side<0?0:33)+u*3
      const foot=clay.place(j),next=clay.place(j+3),top=clay.place(j+2),tip=clay.place(j+5)
      const noise=.5+.5*Math.sin(i*49.7)
      const pigment=shade(blend(browInk,skin,.09*softFace),.56+.52*noise)
      const bone:Skin=[bones.head,smile,.35]
      const v=(a:XYZ,b:XYZ,dx:number,dy:number)=>clay.vertex([lerp(a[0],b[0],f)+dx,lerp(a[1],b[1],f)+dy,lerp(a[2],b[2],f)-.00079],pigment,bone)
      const l=v(foot,next,-.00039,-.0007*noise),r=v(foot,next,.00039,-.0007*noise)
      const p=v(top,tip,side*(.00032+.0029*t),.0014*noise-.001*t)
      fibres.push(l,r,p)
      clay.face(r,l,p)
    }
  })
  // A spherical iris and one small reflection follow the gaze bone.
  for(const [x,y,z] of eyes)clay.of('wet',()=>{
    const side=Math.sign(x),bone:Skin=[gazing.eyes,bones.head,0]
    const disc=(cx:number,cy:number,r:number,d:number,ink0:Ink,n:number)=>{
      const put=(u:number,v:number)=>{
        const dx=(cx+u-side*.00035)*head*eyeSize,dy=(cy+v-.00028)*head*eyeSize
        const height=z+.31*side*dx/eyeSize+(27*dx*dx+28*dy*dy)/(head*eyeSize*eyeSize)-d*head
        return clay.vertex([x+dx,y+dy,height],shade(ink0,1-.71*ease((dy+.0016)/.005)),bone)
      }
      const c=put(0,0),ring=Array.from({length:n},(_,i)=>put(r*Math.sin(2*Math.PI*i/n),r*Math.cos(2*Math.PI*i/n)))
      for(let i=0;i<n;i++)clay.face(c,ring[i],ring[(i+1)%n])
    }
    disc(0,0,.00575+.00041*child,.00088,shade(ink(look.iris),fine?.34:.63),fine?20:16)
    if(fine)disc(0,0,.00492+.00026*child,.00105,shade(ink(look.iris),1.07),14)
    disc(0,0,.00275,.00116,ink(0x100d0b),10)
    disc(.00162,.00132,.00084,.00156,ink(0xf8faff),fine?9:6)
  })
  // The nail arches between the two outer edges of the last joint.
  // Both ends ride on that joint even when the fingertip curls.
  if(!gloves&&clay.freeVertices>=bagVertices+60&&clay.freeFaces>=bagFaces+40)clay.of('skin',()=>{
    const nail=blend(skin,ink(0xf1c8b7),.14)
    for(const {name,start} of model.get('hands')!.groups){
      if(name.startsWith('palm'))continue
      const thumb=name.startsWith('thumb'),side=Math.sign(clay.place(handStart+start)[0])
      const end=limb(side,thumb?'thumb':'tips'),bone:Skin=[end,end,0]
      const rows=[3,4].map(row=>{
        const i=handStart+start+1+row*6
        const a=clay.place(i+1),b=clay.place(i+2)
        return [-1,0,1].map(k=>{
          const u=.5+k*side*(row===3?.4:.45),r=k?.0002:.00095
          const d=thumb?.5*r:r,edge=k?(row===3?-.0013:.00085):0
          return clay.vertex([lerp(a[0],b[0],u)+side*(d*Math.cos(SPREAD)-edge*Math.sin(SPREAD)),lerp(a[1],b[1],u)+d*Math.sin(SPREAD)+edge*Math.cos(SPREAD),
            lerp(a[2],b[2],u)-(thumb?.87*r:0)],shade(nail,row===3?.96:1.045),bone)
        })
      })
      clay.sheet(rows,false)
    }
  })
  if(roots.length)growBeard(clay,look,roots,beardInk)
  if(locks&&!capped&&sweep.length)dressHair(clay,look,sweep,fitted?0:fringe,hair)
  // A paper cup and a rolled lid take less room than a lap bag. Build
  // both in the hand frame so they follow the wrist without another draw.
  if(seated&&look.cup&&look.bag==='none')clay.of('shell',()=>{
    const right=limb(1,'hand'),bone:Skin=[right,right,0]
    const paper=ink(0xb57840),lid=ink(0x443c35),rim=ink(0x63564a),band=ink(0x23595a)
    const put=(x:number,y:number,z:number):XYZ=>{
      const along=.577+(.077+z)*hand,out=(x-.055)*hand
      return [jointAt+along*Math.sin(SPREAD)+out*Math.cos(SPREAD),
        1.362-along*Math.cos(SPREAD)+out*Math.sin(SPREAD),-y*hand]
    }
    const rows=([[.06,.029,lid],[.064,.032,rim],[.064,.036,rim],[.06,.04,lid],[.05,.041,lid],[.048,.038,paper],[.034,.037,band],
      [-.031,.032,band],[-.034,.032,paper],[-.05,.031,paper]] as const).map(([y,r,colour])=>
      Array.from({length:16},(_,i)=>clay.vertex(put(r*Math.sin(i*Math.PI/8),y,r*Math.cos(i*Math.PI/8)),colour,bone)))
    clay.sheet(rows,true)
    clay.lid(rows[0],put(0,.06,0),lid,bone,true)
    clay.lid(rows[rows.length-1],put(0,-.05,0),paper,bone)
  })
  let strap:XYZ|undefined
  if(look.bag!=='none')clay.of('shell',()=>buildBag(clay,look,1,seated,(a,y,lift)=>{
    // The rolled shoulder of the coat is higher than the plain trunk.
    // Keep the strap clear of the hip until it reaches its fastening.
    const extra=look.bag==='crossbody'?.016*ease((.15-y)/.08):0
    const point=trunk(look,a,y,lift+extra+(lightClothes?.015:padded?.042:.032))
    if(look.bag==='backpack'){
      // Tuck the return inside the sleeve. The shoulder arches
      // over the armhole, but the strap lies flat against the chest.
      point[0]*=1-(lightClothes?.113:.06)*ease((.29-y)/.11)*Math.abs(Math.sin(a))**4
      const chest=ease((y-.19)/.15)*ease((.458-y)/.049)*ease(-point[2]/.08)
      const inset=(lightClothes?.013:padded?.007:.024)*chest
      point[0]-=inset*Math.sin(a)
      point[2]+=inset*Math.cos(a)
      // The webbing turns over the shoulder sooner on a thin shirt.
      // Pull its front bend down and back to the shoulder seam.
      if(lightClothes){
        const bend=ease((y-.39)/.054)*ease((1.6-Math.abs(a))/.67)
        point[1]-=.013*bend+.005*ease((y-.425)/.053)
        point[2]+=.014*bend
      }
    }
    // A child's shoulder is narrower than the adult outerwear cut.
    // Bring the webbing in over the chest, clear of the collar.
    if(child&&look.bag==='school'&&!lightClothes){
      const chest=child*ease((y-.24)/.16)*ease((.476-y)/.043)*ease((.02-point[2])/.073)
      point[0]*=1-.095*chest
      point[2]+=.022*chest
    }
    point[1]-=(lightClothes?.022:.006)*ease((y-.403)/.069)
    point[1]+=.021*grown*ease((y-.33)/.103)*ease((Math.abs(point[0])-.051)/.105)
    if((look.bag==='backpack'||look.bag==='school')&&a>0&&Math.abs(y-.32)<.001)strap=[point[0],y,point[2]]
    return point
  },true))

  const result=clay.form(ink(look.skin)[0],transmission)
  if(seated)noseUnderStrip(model.get('head')!,result.normal)
  // A brow and the roots of a beard lie on skin triangles. Keep
  // their own response to light, including the silver in a grey beard.
  for(const i of fibres)result.position[i*4+3]*=-1
  // The cut trousers have a higher crown than the fitted summer
  // clothes. Leave room for the pads of the fingers as the wrist
  // tilts down. A child's shorter hand needs less of that clearance.
  const padHeight=coat?1:lightClothes?0:grown
  let lap=.086*(1+.11*mass-.06*form)+.011*padHeight
  // A skirt spans both legs above the trousers. Measure the front
  // panel where the wrist will rest, before the seated pose turns it up.
  if(seated&&(look.top==='dress'||look.bottom==='skirt'||look.bottom==='midi')){
    const {position,skin}=result
    for(let i=0;i<position.length;i+=4){
      if(skin[i]!==drape.front)continue
      const x=Math.abs(position[i])/UNIT,y=position[i+1]/UNIT
      if(y>.57&&y<.77&&x<.116)lap=Math.max(lap,-position[i+2]/UNIT-(look.top==='dress'?.013:.004))
    }
  }
  result.fit={strap,eyePivot:.022*head,blink:(.0123+.0012*child)*head*eyeSize,blinkOut:(.0058+.0041*child)*head,
    lap}
  return result
}

export const loadSculptor=async()=>{
  const response=await fetch(new URL('../../../people.mesh',import.meta.url))
  if(!response.ok)throw Error('Missing close passenger model')
  const model=unpack(await response.arrayBuffer())
  return (look:Look,seated:boolean,locks=true)=>sculpt(model,look,seated,locks)
}
