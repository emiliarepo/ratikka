import {BackSide,type Object3D,type Scene} from 'three'
import {Batch,paint,xyz,lerp3} from '../view/mesh.js'
import {rail} from './rail.js'
import {eastLine,type EastDirection} from './east.js'
import {eastTrackOwnership} from '../metro/east/track-bounds.js'
import {mix} from '../core/route.js'
import {readMetro,type Section,type Pier,type Approach} from './data.js'

const limestone=0xbcb8af, concrete=0xa7a49b, bevel=0x8c8a83, shade=0x686b67
const iron=0x414c50, zinc=0x90a1a1
const throatDepth=6, throatHalf=2.16, throatHeight=4.66
const stone=0x605e5a, dark=0x373f42

// Coordinates are offsets on the compiled normal, heights above the north rail.
type Edge=[across:number,height:number]
function face(m:Batch,a:Section,b:Section,p:Edge,q:Edge,r:Edge,s:Edge,color:number){
  m.quad(xyz(a,...p),xyz(a,...q),xyz(b,...s),xyz(b,...r),color)
}

function deck(m:Batch,a:Section,b:Section){
  // Wide fascia, sloping cantilevers, twin box girders and recessed soffit.
  face(m,a,b,[a.left,-.29],[a.right,-.29],[b.left,-.29],[b.right,-.29],limestone)
  m.stripe(b,a,-.78,.78,-1.11,shade)
  for(const sign of [-1,1]){
    const edge=(p:Section)=>sign<0?p.left:p.right
    const l=edge(a),r=edge(b)
    face(m,a,b,[l,-.29],[l,-.88],[r,-.29],[r,-.88],concrete)
    face(m,a,b,[l,-.88],[3.32*sign,-1.19],[r,-.88],[3.32*sign,-1.19],bevel)
    for(const [x,y,z,h,c] of [
      [3.32,-1.19,3.05,-1.7,shade],[3.05,-1.7,1.04,-1.7,bevel],[1.04,-1.7,.78,-1.11,shade]
    ])m.stripe(a,b,sign*x,sign*z,y,c,h)
    // Raised kerb with a shadow reveal and a light drip edge.
    const inset=sign*.33
    for(const [x,y,z,h,c] of [[-inset,-.29,-inset,.13,bevel],[-inset,.13,0,.13,limestone],
      [0,.13,0,-.29,limestone],[sign*.018,-.63,sign*.018,-.76,shade]]){
      face(m,a,b,[l+x,y],[l+z,h],[r+x,y],[r+z,h],c)
    }
  }
}

function edgeProtection(m:Batch,a:Section,b:Section){
  for(const sign of [-1,1]){
    const left=(sign<0?a.left:a.right)-sign*.15,right=(sign<0?b.left:b.right)-sign*.15
    for(const y of [.57,1.16])m.wire(xyz(a,left,y),xyz(b,right,y),.04,zinc)
    m.axis(a,left,.635,0,.093,1.06,.1,iron)
    m.beam(lerp3(xyz(a,left,.13),xyz(b,right,.13),.5),
      lerp3(xyz(a,left,1.15),xyz(b,right,1.15),.5),.084,.084,iron)
    // Folded steel brackets carry the outer maintenance ledge.
    m.beam(xyz(a,sign*3.13,-1.54),xyz(a,left,-.84),.185,.18,shade)
  }
}

function pier(m:Batch,p:Section,{offset,radius,foot}:Pier){
  const wet=foot<0
  const bottom=foot-p.y-.46
  const top=-2.72
  m.post(xyz(p,offset,bottom),radius,top-bottom,concrete,radius*.92,12)
  m.post(xyz(p,offset,bottom),radius+.065,wet?2.93:.92,wet?0x655f57:bevel,radius+.065,12)
  m.post(xyz(p,offset,top-.69),radius*.94,.8,bevel,radius*1.31,12)
  m.axis(p,0,-2.36,0,6.99,.74,2.1,concrete)
  m.axis(p,0,-2.04,0,7.14,.18,2.19,limestone)
  for(const sign of [-1,1]){
    const x=sign*2.08
    m.axis(p,x,-1.83,0,1.34,.27,1.43,iron)
    m.axis(p,x,-1.725,0,1.55,.09,1.57,shade)
    m.beam(xyz(p,offset,-3.18),xyz(p,sign*2.95,-2.47),1.69,.55,bevel)
  }
}

// A real vertical face hides the metre-grid transition between rail beds.
// Carry the coping back into the bank and break up the pour at each joint.
function retaining(m:Batch,fine:Batch,a:Section,b:Section,cut:boolean,i:number){
  function wall(l:number,r:number,lo:number,low:number,hi:number,high:number,returnWidth:number){
    const c=i%4===0?0x99978f:i%3===0?0x9d9c94:0xa5a39b
    face(m,a,b,[l,lo],[l,hi],[r,low],[r,high],c)
    face(m,a,b,[l,hi],[l+returnWidth,hi],[r,high],[r+returnWidth,high],concrete)
    face(m,a,b,[l+returnWidth,hi],[l+returnWidth,lo],[r+returnWidth,high],[r+returnWidth,low],bevel)
    const lip=Math.sign(returnWidth)*.025
    face(m,a,b,[l-lip,lo],[l-lip,lo+.51],[r-lip,low],[r-lip,low+.51],shade)
    fine.beam(xyz(a,l,hi),xyz(b,r,high),.29,.21,limestone)
    fine.beam(xyz(a,l-lip,lo+.46),xyz(a,l-lip,hi-.07),.06,.06,shade)
  }
  if(!cut){
    if(a.crest>3.6&&b.crest>3.6)wall(a.side,b.side,3.18-a.y,3.18-b.y,a.crest-a.y,b.crest-b.y,1.66)
    return
  }
  if(a.rise>0){
    // Leave room for the drainage path on the low side of the cutting.
    const u=-a.half-2.67,v=-b.half-2.67
    wall(u,v,-.72,-.72,a.rise,b.rise,-1.68)
    fine.beam(xyz(a,u+.13,-.07),xyz(b,v+.13,-.07),.13,.14,iron)
  }
  const ha=a.south-a.y,hb=b.south-b.y
  wall(a.side,b.side,ha-.56,hb-.56,a.crest-a.y,b.crest-b.y,1.65)
  const l=-Math.min(1.38,a.half-1.96),r=-Math.min(1.38,b.half-1.96)
  wall(l,r,-.54,-.54,ha+.03,hb+.03,Math.min(2.42,-r*2))
  if(ha>.8){
    fine.axis(a,l+.16,ha+.49,0,.079,1,.079,iron)
    for(const dy of [.53,1.01])fine.beam(xyz(a,l+.16,ha+dy),xyz(b,r+.16,hb+dy),.068,.068,zinc)
  }
}

function joint(m:Batch,fine:Batch,p:Section,west:boolean){
  // The station ends are open rectangular slabs. Close the spaces
  // between the flared cantilevers and the station's full-width soffit.
  const centre=(p.left+p.right)*.5,width=p.right-p.left
  m.axis(p,centre,-1.34,0,width,.75,.34,bevel)
  m.axis(p,centre,-1.75,0,width,.12,.43,shade)
  m.axis(p,centre,-.92,0,width,.21,.38,concrete)
  if(!west){
    // Only the bare east apron receives sleepers. REDI already owns
    // both track beds, all four rails and the sleepers up to u=21.
    for(const sign of [-1,1]){
      const x=sign*p.half
      for(let d=-.32;d> -186;d-=.64){
        fine.quad(xyz(p,x-1.22,-.118,d-.115),xyz(p,x+1.22,-.118,d-.115),
          xyz(p,x+1.22,-.118,d+.115),xyz(p,x-1.22,-.118,d+.115),0x827d72)
      }
    }
    return
  }
  for(const x of [p.left+.14,p.right-.14])m.axis(p,x,.64,0,.1,1.09,.1,iron)
  // End the undercroft facing against the neighbouring road abutment.
  for(let i=0;i<5;i++){
    m.axis(p,p.side+.61,-5.15,2+i*4,1.22,7.14,4,concrete)
    fine.axis(p,p.side,-5.15,4+i*4,.08,7.1,.07,shade)
  }
  m.beam(xyz(p,p.side,-5.15,20),xyz(p,8.925,-5.15,21.6),.32,7.14,bevel)
}

// Recess the black end plane into the bank. A stepped headwall, inset
// lining and returns conceal the DEM transition behind the mouth.
function portal(m:Batch,p:Section,west:boolean,open:boolean){
  const dir=west?1:-1
  const roof=west?13.27:9.11
  const top=roof-p.y
  const outside=west?p.half+2.55:4.85
  const count=west?2:1
  for(let i=0;i<7;i++){
    const x=(i-3)*outside*.28
    m.axis(p,x,top+.51,dir*.94,.065,.91,.065,iron)
  }
  for(const dy of [.59,.98])m.axis(p,0,top+dy,dir*.94,outside*1.72,.059,.059,zinc)
  if(west){
    // Joints in the broad cast panel between the unequal openings.
    for(const x of [-1.96,0,1.96])m.axis(p,x,top*.49,1.675,.055,top,.048,bevel)
    for(const y of [2.4,5.15,7.44])m.axis(p,0,y,1.68,6.21,.04,.05,bevel)
    m.axis(p,0,1.07,1.775,1.44,2.4,.28,iron)
    m.axis(p,0,1.02,1.945,1.27,2.3,.11,0x617171)
    for(let i=0;i<8;i++)m.axis(p,0,1.35+.062*i,2.02,.92,.026,.067,iron)
    m.axis(p,0,2.58,1.94,.97,.15,.25,0xf5ddb7)
    for(const x of [-2.4,2.4])m.axis(p,x,top*.48,1.85,.12,top,.12,zinc)
  }
  for(let i=0;i<count;i++){
    const c=west?(i===0?-p.half:p.half):0
    const floor=i===0?0:p.south-p.y
    const width=west?throatHalf:4.13
    const h=floor+(west?throatHeight:4.44)
    const y=(h+floor-.46)/2
    if(!open)m.axis(p,c,y,-dir*1.09,width*2+.06,h-floor+.46,.12,0x070b0e)
    m.axis(p,c,(top+h)/2,dir*.15,width*2,top-h,2.99,concrete)
    m.axis(p,c,h+.29,dir*1.76,width*2+.85,.57,.32,limestone)
    // Extend the returns into the bank. Close the annulus against the
    // wider, arched bore so daylight cannot leak around the reveal.
    const back=-throatDepth
    if(open){
      m.axis(p,c,h+.44,back+.1,6.4,1.06,.2,dark)
      for(const sign of [-1,1])m.axis(p,c+sign*(width+.5),y,back+.1,1.06,h-floor+.46,.2,iron)
      m.axis(p,c,floor-.51,(back+1.68)/2,width*2,.28,1.68-back,stone)
    }
    m.axis(p,c,h-.09,open?(1.755+back)/2:dir*.35,width*2,.18,open?1.755-back:2.81,dark)
    for(const sign of [-1,1]){
      const x=c+sign*width
      m.axis(p,x-sign*.11,y,open?(1.795+back)/2:dir*.37,.22,h-floor+.46,open?1.795-back:2.85,iron)
      m.axis(p,x+sign*.17,y,dir*1.72,.34,h-floor+.46,.38,bevel)
      m.axis(p,x-sign*.11,floor+1.23,dir*1.83,.16,.51,.06,0xdda441)
      m.beam(xyz(p,x-sign*.1,h-.62,dir*1.71),xyz(p,x-sign*.67,h-.09,dir*1.71),.22,.19,shade)
    }
    if(open)continue
    for(const sign of [-1,1]){
      const offset=c+sign*p.half*(west?0:1)
      if(west&&sign>0)continue
      m.axis(p,offset,floor-.31,-dir*.56,3.06,.34,1.14,stone)
      for(const rail of [-.76,.76])m.axis(p,offset+rail,floor-.07,-dir*.56,.09,.14,1.14,dark)
    }
  }
  if(west)m.axis(p,0,(top-.56)*.5,dir*.15,(p.half-throatHalf)*2,top+.56,3,concrete)
  for(const sign of [-1,1]){
    const inner=west?p.half+throatHalf:4.13
    m.axis(p,sign*(inner+outside)/2,(top-.56)*.5,dir*.15,outside-inner,top+.56,3,concrete)
    m.axis(p,sign*(outside-.2),top*.48,dir*3,.4,top*1.04,4.2,bevel)
  }
  m.axis(p,0,top+.08,dir*.33,outside*2+.38,.22,3.53,limestone)
  m.axis(p,0,top-.21,dir*1.67,outside*2,.18,.1,shade)
}

function build(root:Object3D,{west,rows,piers,landing}:Approach,mat:ReturnType<typeof paint>,daylight:boolean,east:boolean){
  const structure=new Batch(),detail=new Batch()
  let at=0
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1],bridge=west?i>=landing:i<landing
    if(bridge){
      deck(structure,a,b)
      edgeProtection(detail,a,b)
    }
    if(west)retaining(structure,detail,a,b,!bridge,i)
    const length=Math.hypot(b.x-a.x,b.z-a.z)
    for(const sign of [-1,1]){
      const track=(p:Section)=>({x:p.x-p.tz*p.half*sign,z:p.z+p.tx*p.half*sign,
        tx:p.tx,tz:p.tz,y:sign<0?p.y:p.south})
      rail(structure,detail,track(a),track(b),sign,bridge?'bridge':'cut',at,length)
    }
    at+=length
  }
  for(const support of piers)pier(structure,rows[support.station],support)
  joint(structure,detail,west?rows[rows.length-1]:rows[0],west)
  const abutment=rows[landing]
  const width=abutment.right-abutment.left
  if(west){
    structure.axis(abutment,0,-4.21,1.75,width,5.51,4.78,concrete)
    structure.axis(abutment,0,-1.47,1.75,width+.11,.47,4.9,bevel)
    for(const x of [-4,-2,0,2,4])detail.axis(abutment,x,-4.21,4.15,.048,5.51,.055,shade)
    structure.axis(abutment,0,-5.65,4.15,width,1.23,.19,bevel)
  }else structure.axis(abutment,0,-3.49,0,width,6.39,1.4,bevel)
  if(west||!east)portal(structure,west?rows[0]:rows[rows.length-1],west,west&&daylight)
  const name=west?'Sörnäisten metrosilta':'Kulosaaren metrosilta'
  const main=structure.add(root,mat,name,true),fine=detail.add(root,mat,name+' – kaiteet')
  if(!main||!fine)throw Error('Missing approach mesh')
  if(west){
    const cleanup=main.userData.dispose
    main.userData.dispose=()=>{cleanup();mat.dispose()}
  }
  const start=rows[0],end=rows[rows.length-1]
  return {parts:Object.freeze([main,fine]),update(x:number,z:number){
    const t=Math.max(0,Math.min(1,(x-start.x)/(end.x-start.x)))
    const d=Math.hypot(x-mix(start.x,end.x,t),z-mix(start.z,end.z,t))
    main.visible=d<2300
    main.castShadow=d<190
    fine.visible=d<435
  }}
}

const sornApproachOwners=new WeakMap<object,{directions:readonly EastDirection[];packedApproaches:unknown;
  root:Object3D;parts:readonly Object3D[]}>()
export function originalEastSornApproach(subject:object,directions:readonly EastDirection[],packedApproaches:unknown,
  scene:Scene,root:Object3D,direction:0|1){
  if(direction===0)return retainedSornApproach(subject,directions,packedApproaches,scene,root)
}
export function originalWestSornApproach(subject:object,directions:readonly EastDirection[],packedApproaches:unknown,
  scene:Scene,root:Object3D,direction:0|1){
  if(direction===1&&directions[1]?.id===1)
    return retainedSornApproach(subject,directions,packedApproaches,scene,root)
}
// A direction still needs its own measured span. Both rail pairs
// already live in this one approach batch under the original Crossings.
function retainedSornApproach(subject:object,directions:readonly EastDirection[],packedApproaches:unknown,
  scene:Scene,root:Object3D){
  const ref=sornApproachOwners.get(subject)
  if(!ref||root!==ref.root||directions!==ref.directions||packedApproaches!==ref.packedApproaches)return
  let mounted=false
  for(let p:Object3D|null=root;p;p=p.parent)if(p===scene){mounted=true;break}
  if(!mounted||ref.parts.some(o=>o.parent!==root))return
  const names=new Set(ref.parts.map(p=>p.name))
  let duplicate=false
  scene.traverse(p=>{if(names.has(p.name)&&!ref.parts.includes(p))duplicate=true})
  if(!duplicate)return ref.parts
}

const westCutOwners=new WeakMap<object,{directions:readonly EastDirection[];packedApproaches:unknown;
  root:Object3D;parts:readonly Object3D[];first:number;last:number}>()
export function originalWestKulosaariCut(subject:object,directions:readonly EastDirection[],packedApproaches:unknown,
  scene:Scene,root:Object3D,direction:0|1,s:number){
  const ref=westCutOwners.get(subject)
  if(!ref||root!==ref.root||directions!==ref.directions||packedApproaches!==ref.packedApproaches||
     direction!==1||!Number.isFinite(s)||s<ref.first||s>=ref.last)return
  let mounted=false
  for(let p:Object3D|null=root;p;p=p.parent)if(p===scene){mounted=true;break}
  if(!mounted||ref.parts.some(o=>o.parent!==root))return
  const sameNames=new Set(ref.parts.map(p=>p.name))
  let twins=0
  scene.traverse(p=>{if(sameNames.has(p.name)&&!ref.parts.includes(p))twins++})
  if(twins)return
  return ref.parts
}

type RetainedKulosaariStructure=Readonly<{
  directions:readonly EastDirection[];packedApproaches:unknown;root:Object3D
  bridge:readonly Object3D[];cut:readonly Object3D[]
}>
const kulosaariBridgeOwners=new WeakMap<object,RetainedKulosaariStructure>()

// These are the existing directional-pair batches under City's Crossings
// and not another track renderer. The neighbor cut supplies a seam role
// only here; its long route still has its own qualifications.
export function originalKulosaariBridge(subject:object,directions:readonly EastDirection[],packedApproaches:unknown,
  scene:Scene,root:Object3D){
  const owner=kulosaariBridgeOwners.get(subject)
  if(!owner||owner.root!==root||owner.directions!==directions||owner.packedApproaches!==packedApproaches)return
  let mounted=false
  for(let p:Object3D|null=root;p;p=p.parent)if(p===scene){mounted=true;break}
  if(!mounted)return
  const parts=[...owner.bridge,...owner.cut]
  if(parts.some(p=>p.parent!==root))return
  const names=new Set(parts.map(p=>p.name))
  let duplicate=false
  scene.traverse(p=>{if(names.has(p.name)&&!parts.includes(p))duplicate=true})
  if(!duplicate)return owner
}

export function createMetrosilta(root:Object3D,data:unknown,daylight=false,directions?:readonly EastDirection[],kulosaariA=false){
  if(data===undefined||data===null)return
  const approaches=readMetro(data)
  const mat=paint()
  mat.shadowSide=BackSide
  const east=daylight&&directions?eastLine(approaches[1].rows.at(-1)!,directions,kulosaariA):undefined
  const original=approaches.map(model=>build(root,model,mat,daylight,!!east))
  const spans=original.map(s=>s.update)
  const eastern=east?.build(root,mat)
  if(eastern)spans.push(eastern.update)
  const mouth=approaches[0].rows[0]
  const result={terrainCut:daylight?portalCut(mouth,east?.cut):undefined,update({x,z}:{x:number,z:number}){for(const update of spans)update(x,z)}}
  if(daylight&&directions&&directions[0]?.id===0)
    sornApproachOwners.set(result,{directions,packedApproaches:data,root,parts:original[0].parts})
  const line=directions?.[1],join=line&&eastTrackOwnership(line)?.joining,last=line?.underpass?.[1]
  if(eastern&&kulosaariA&&directions?.length===2&&directions[0].id===0&&line?.id===1)
    kulosaariBridgeOwners.set(result,Object.freeze({root,directions,packedApproaches:data,
      bridge:original[1].parts,cut:eastern.parts}))
  if(eastern&&kulosaariA&&directions&&line?.id===1&&join===4699.41611&&last===5844.54628)
    westCutOwners.set(result,{root,directions,packedApproaches:data,parts:eastern.parts,first:join,last})
  return result
}

// The ramp crosses both openings between grid vertices. Keep each
// cut inside the concrete lining, including the rail bed and soffit.
function portalCut(p:Section,east?:(x:number,z:number,size:number)=>string){
  return (x:number,z:number,size:number)=>{
    if(x>p.x+10||x+size<p.x-10||z>p.z+10||z+size<p.z-10)return east?.(x,z,size)??''
    return `
      vec2 bank=worldPos.xz-vec2(${p.x},${p.z});
      vec2 axis=vec2(${p.tx},${p.tz});
      float u=dot(bank,axis), v=dot(bank,vec2(-axis.y,axis.x));
      float h=worldPos.y-(v<0.?float(${p.y}):float(${p.south}));
      if(u> -${throatDepth}. && u<1.75 && abs(abs(v)-float(${p.half}))<${throatHalf}-.11 && h>-.42 && h<${throatHeight}-.09)discard;
    `
  }
}
