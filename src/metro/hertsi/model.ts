import {stationName} from '../stations/wayfinding.js'
import {CanvasTexture,CylinderGeometry,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,Quaternion,SRGBColorSpace,Vector3} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {finishes} from '../stations/finishes.js'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,
  HERTSI_PORTALS,hertsiArtEdge,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from './survey.js'

const pine=0x48604b,darkPine=0x344735,ply=0xce9b51,steel=0xa7abad,
  darkSteel=0x5c6166,concrete=0x90897f,tiles=0xb3aea2,glazedBlue=0xa9bbc0,red=0xc93826,
  black=0x313435,brokenWhite=0xe6e1d6,mushroom=0x54413a,white=0xfff9e9,blue=0x31618d
const {hall,platform}=HERTSI_LEVELS, {west,east}=HERTSI_PLATFORM_ART
const maxHalf=6.17

type Surface='all'|'platform'|'AB'|'C'
type MaterialBatch=Batch

export function createHerttoniemiStudy(quality:'light'|'high',surface:Surface='all',
    fitted?:typeof hertsiArtEdge,hasCorridorRails=false){
  const high=quality==='high',group=new Group()
  const resources: (()=>void)[]=[]
  group.name='Herttoniemi · architecture study'
  const maps=finishes(),solid=new Batch(hertsiWorld),floor=new Batch(hertsiWorld,maps.floor),
    tactile=new Batch(hertsiWorld,maps.tactile),cladding=new Batch(hertsiWorld),glass=new Batch(hertsiWorld)
  const ceramic=cladding,cPlinth=new Batch(hertsiWorld)
  function horizontal(batch:MaterialBatch,a:number,b:number,y:number,c:number,d:number,color:number,reps=2,light?:number[]){
    batch.quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],color,light,Math.max((b-a)/reps,.2),Math.max((d-c)/reps,.2))
  }
  function side(batch:MaterialBatch,a:number,b:number,y0:number,y1:number,z:number,color:number,light?:number[]){
    batch.quad([a,y0,z],[b,y0,z],[b,y1,z],[a,y1,z],color,light)
  }
  function end(batch:MaterialBatch,z0:number,z1:number,y0:number,y1:number,x:number,color:number,light?:number[]){
    batch.quad([x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],color,light)
  }
  const cylinderCache=new Map<number,CylinderGeometry>(),materialCache=new Map<number,MeshBasicMaterial>()
  const fittings=new Map<string,{geometry:CylinderGeometry,material:MeshBasicMaterial,matrices:Matrix4[]}>()
  function rod(a:Point,b:Point,r:number,color:number,n=8){
    const from=new Vector3(...hertsiWorld(a)),to=new Vector3(...hertsiWorld(b)),delta=to.clone().sub(from),len=delta.length()
    if(len<.002)return
    let geometry=cylinderCache.get(n)
    if(!geometry){
      geometry=new CylinderGeometry(1,1,1,n)
      const normal=geometry.attributes.normal, rgb=[]
      for(let i=0;i<normal.count;i++){
        const a=normal.getX(i),b=normal.getY(i),c=normal.getZ(i)
        const light=.62+.28*Math.max(0,.64*a-.55*c+.33*b)+.16*Math.max(0,-a*.67-c*.71)**7
        rgb.push(light*.99,light,light*1.013)
      }
      geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
    }
    const material=materialCache.get(color)??new MeshBasicMaterial({color,vertexColors:true})
    cylinderCache.set(n,geometry);materialCache.set(color,material)
    const bucket=`${n}/${color}`
    const fittingsOfKind=fittings.get(bucket)??{geometry,material,matrices:[]}
    fittingsOfKind.matrices.push(new Matrix4().compose(
      from.clone().addScaledVector(delta,.5),
      new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.multiplyScalar(1/len)),
      new Vector3(r,len,r)))
    fittings.set(bucket,fittingsOfKind)
  }
  // Wayfinding is drawn for the game, not a raster taken from a station photo.
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=648
  const ctx=canvas.getContext('2d')!
  const messages=[
    ['Herttoniemi   Hertonäs',red,white],['A   Hiihtomäentie / Skidbacksvägen',blue,white],
    ['B   Bussit / Bussar',blue,white],['C   Hertta',blue,white],
    ['M   Laiturille / Till plattformen',red,white],
    ['←   Kivenlahti · Tapiola',blue,white],['Itäkeskus · Östra centrum   →',blue,white],
    ['Hissi / Hiss',blue,white],['Kioski / Kiosk',mushroom,white],
    ['←   B   Bussit     |     A   Hiihtomäentie   →',blue,white],['↑   C   Hertta',blue,white],
    ['↖   Laiturille / Till plattformen',red,white],
  ] as const
  const css=(c:number)=>'#'+c.toString(16).padStart(6,'0')
  ctx.textBaseline='middle'
  for(const [[title,base,fg],i] of messages.map((x,i)=>[x,i] as const)){
    if(i===0){stationName(ctx,0,52,'Herttoniemi','Hertonäs');continue}
    ctx.fillStyle=css(base); ctx.fillRect(0,i*54,1024,52)
    ctx.fillStyle=css(fg); ctx.font='600 39px sans-serif'; ctx.fillText(title,33,i*54+27,970)
  }
  const marker=new CanvasTexture(canvas); marker.colorSpace=SRGBColorSpace
  const lettering=new Batch(hertsiWorld,marker)
  function sign(a:Point,b:Point,h:number,row:number){
    lettering.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,50/648,1-(row*54+51)/648)
  }
  function lamp(a:number,b:number,y:number,z:number,w:number){
    horizontal(solid,a,b,y,z-w/2,z+w/2,white,1,[2.55,2.55,2.15,2.15])
  }
  function post(x:number,y:number,z:number,head:number){
    rod([x,y,z],[x,head,z],.138,concrete,high?14:9)
    rod([x,y,z],[x,y+1.6,z],.148,steel,high?14:9)
    for(const dy of [.15,1.58])rod([x,y+dy,z],[x,y+dy+.026,z],.151,darkSteel)
  }
  function bench(x:number,y:number,z:number,num:number,face:1|-1){
    const w=num*.54
    for(const dx of [-w*.4,w*.4]){
      solid.box(x+dx,y,z,.075,.36,.33,darkSteel)
      solid.box(x+dx,y+.32,z,.11,.08,.56,steel)
    }
    for(let i=0;i<num;i++){
      const a=x+(i-(num-1)/2)*.54
      solid.box(a,y+.394,z,.51,.055,.47,ply)
      solid.box(a,y+.48,z+face*.197,.51,.115,.06,0xcc9650)
      solid.box(a,y+.606,z+face*.227,.51,.115,.06,0xd3a267)
      solid.box(a,y+.731,z+face*.251,.51,.085,.06,0xd5a45e)
    }
  }
  function screen(x:number,y:number,z:number,along:'x'|'z',length:number,h:number){
    // Woven metal only as finer bars at High. The rail itself is solid.
    if(along==='z'){
      const half=length/2
      solid.box(x,y+.035,z,.07,.07,length,darkPine)
      solid.box(x,y+h-.056,z,.087,.055,length,pine)
      for(let f=-half;f<=half+.02;f+=(high?.145:.30))solid.box(x,y+.1,z+f,.018,h-.15,.016,darkPine)
      for(const f of [-half,0,half])solid.box(x,y,z+f,.067,h+.021,.067,pine)
    }else{
      const half=length/2
      solid.box(x,y+.035,z,length,.07,.07,darkPine)
      solid.box(x,y+h-.056,z,length,.055,.084,pine)
      for(let f=-half;f<=half+.02;f+=(high?.145:.30))solid.box(x+f,y+.1,z,.016,h-.15,.018,darkPine)
      for(const f of [-half,0,half])solid.box(x+f,y,z,.067,h+.021,.067,pine)
    }
  }
  function core(){
    const x=-3.77,z=-.15
    solid.box(x+.55,hall,z-2.17,5.08,2.60,1.86,mushroom)
    const panel=(a:number,b:number,yy:number,zz:number)=>{
      side(solid,a,b,yy,yy+.66,zz,0x674b3e,[.65,.71,1,.9])
      side(glass,a,b,yy+.08,yy+.60,zz+.001,0xb5ab9a,[.58,.74,1.14,.90])
    }
    for(const d of [-.87,.01,.89])for(let row=0;row<4;row++){
      const a=x+d-.422,b=x+d+.422,y=hall+.083+row*.742
      const zz=z+1.177
      if(row<3&&Math.abs(d)<.42)continue
      panel(a,b,y,zz)
    }
    solid.box(x,hall,z,2.42,3.55,2.34,mushroom)
    side(solid,x-.76,x+.76,hall+.025,hall+2.28,z+1.173,darkSteel)
    side(solid,x-.55,x+.55,hall+.25,hall+2.13,z+1.176,glazedBlue,[.43,.58,.48,.65])
    solid.box(x,hall+.035,z+1.186,.026,2.21,.025,steel)
    solid.box(x,hall+2.31,z+1.197,1.61,.39,.07,red)
    sign([x-.74,hall+2.349,z+1.243],[x+.74,hall+2.349,z+1.243],.29,7)
    for(const q of [-1,1])solid.box(x+q*.694,hall+.01,z+1.181,.052,2.3,.047,steel)
    const k=x+.55
    solid.box(k,hall,z+3.32,2.25,2.47,3.6,mushroom)
    end(glass,z+1.83,z+5.0,hall+.81,hall+2.25,k-1.128,0xc0ad9c)
    end(solid,z+1.83,z+5.0,hall+.81,hall+2.25,k-1.126,0x443d36)
    for(const zz of [z+1.84,z+2.81,z+3.77,z+4.99])solid.box(k-1.135,hall+.815,zz,.04,1.46,.036,steel)
    sign([k-1.14,hall+1.87,z+4.33],[k-1.14,hall+1.87,z+2.22],.32,8)
    for(let q=0;q<7;q++){
      const yy=hall+.93+q*.16
      solid.box(k-1.141,yy,z+4.67,.02,.025,.5,q%2?0xa9a39a:ply)
    }
  }
  function upper(section:'AB'|'C'){
    const {x1,x2,z1,z2,ceiling}=HERTSI_HALLS[section],ab=section==='AB'
    const cuts=HERTSI_BANKS.filter(b=>ab?b.id!=='C':b.id==='C').map(b=>b.cut)
    const doors=ab?[HERTSI_PORTALS.A,HERTSI_PORTALS.B]:[HERTSI_PORTALS.C1,HERTSI_PORTALS.C2]
    const ramps=doors.map((p,i)=>{
      const [x,y]=hertsiLocal(p.position), z=i===0?z2:z1
      const inner=z-Math.sign(z)*(ab?.82:.35)
      return {x,y,z,inner,span:[x-1.10,x+1.10,Math.min(inner,z),Math.max(inner,z)] as const}
    })
    for(const [a,b,c,d] of hertsiFloorTiles([x1,x2+(ab?0:6.1),z1,z2],[...cuts,...ramps.map(r=>r.span)])){
      horizontal(floor,a,b,hall,c,d,tiles,3.1,[.92,.98,1.03,1.06])
      horizontal(solid,a,b,hall-.23,c,d,concrete)
    }
    for(const {x,y,z,inner} of ramps){
      const near=z+Math.sign(z)*.013, join=inner-Math.sign(z)*.012
      floor.quad([x-1.10,y,near],[x+1.10,y,near],[x+1.10,hall,join],[x-1.10,hall,join],
        tiles,[1.09,1.06,.92,.97],.76,.31)
      solid.quad([x-1.10,y+.002,z],[x+1.10,y+.002,z],
        [x+1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],[x-1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],darkSteel)
    }
    horizontal(solid,x1,x2,ceiling,z1,z2,0x6a6b63)
    for(let x=x1+.19;x<x2;x+=high?.30:.6)solid.box(x,ceiling-.115,(z1+z2)/2,.049,.107,z2-z1,0xa9a9a0)
    for(const z of ab?[-5.66,0,5.72]:[-1.85,1.92]){
      solid.box((x1+x2)/2,ceiling-.83,z,x2-x1,.094,.109,pine)
      for(let x=x1+.48;x+1.86<x2;x+=1.88){
        if(high)rod([x,ceiling-.79,z],[x+.94,ceiling-.13,z],.028,pine,4)
        rod([x+.94,ceiling-.13,z],[x+1.86,ceiling-.79,z],.028,pine,4)
      }
    }
    for(let x=x1+.72;x<x2;x+=ab?4.37:2.81){
      const cross=ceiling-.79
      solid.box(x,cross,(z2+z1)/2,.106,.094,z2-z1,0xb5b6b0)
      if(high&&ab)for(let k=-8;k<8;k+=2)rod([x,cross,k],[x,ceiling-.10,k+1],.028,0xa3a59d,4)
      if(ab){post(x,hall,-4.32,cross);post(x,hall,4.36,cross)}
    }
    const halfWidth=ab?1.23:1.075
    function door(q:number,z:number,row:number){
      const q0=q-halfWidth,q1=q+halfWidth
      horizontal(solid,q-.03,q+.03,hall+.002,z-.58,z+.58,darkSteel)
      for(const x of [q0,q1])solid.box(x,hall,z,.085,2.72,.13,steel)
      solid.box(q,hall+2.47,z,halfWidth*2,.24,.14,steel)
      const inward=z>0?-.033:.033
      const [a,b]=z>0?[q1-.06,q0+.06]:[q0+.06,q1-.06]
      sign([a,hall+2.527,z+inward*3],[b,hall+2.527,z+inward*3],.29,row)
      sign([b,hall+2.527,z-inward*3],[a,hall+2.527,z-inward*3],.29,row)
      // Dark steel portal sits in the glass wall; daylight reads through
      // the actual open leaves, not a textured solid glass substitute.
      for(const x of [q0+.051,q1-.051])solid.box(x,hall+.17,z,.036,2.28,.165,darkSteel)
      solid.box(q,hall+2.38,z,halfWidth*2,.056,.22,pine)
      solid.box(q,hall+2.775,z,halfWidth*2,.052,.28,0x535e53)
      for(const x of [q0+.27,q1-.27]){
        solid.box(x,hall+2.545,z+inward*3.1,.23,.145,.045,0x368457)
        side(solid,x-.077,x+.077,hall+2.583,hall+2.602,z+inward*3.4,white,[1.15,1.15,1.15,1.15])
      }
    }
    function facade(z:number,q:number,row:number){
      for(const [a,b] of [[x1,q-halfWidth],[q+halfWidth,x2]]){
        side(glass,a,b,hall+.65,ceiling-.254,z,0x93b3b0,[.61,.74,.98,1.12])
        side(solid,a,b,hall,hall+.65,z,ab?0x536050:0x505c52)
        // The original city sheet is intentionally retained up to the
        // glazing. Lap the opaque panel and tile by 36 mm on the inside:
        // this covers the 23 mm retained rim above the slab without
        // moving the glass, the entrance or the exterior grade.
        if(!ab)cPlinth.box((a+b)/2,hall-.012,z-Math.sign(z)*.018,b-a,.120,.036,0x505c52)
        solid.box((a+b)/2,hall+1.76,z,b-a,.055,.103,pine)
        for(let x=a;x<b;x+=ab?1.86:1.25)solid.box(x,hall,z,.064,ceiling-hall,.10,pine)
      }
      side(glass,q-halfWidth,q+halfWidth,hall+2.72,ceiling-.24,z,0xaec1bb)
      door(q,z,row)
    }
    for(const [i,p] of doors.entries()){const [x]=hertsiLocal(p.position);facade(i===0?z2:z1,x,ab?i+1:3)}
    for(const x of [x1,x2])for(const [a,b] of (!ab&&x===x2?[[z1,-1.82],[2.86,z2]]:[[z1,z2]])){
      end(glass,a,b,hall+.63,ceiling-.25,x,0x9bbaaf,[.73,.79,.92,.99])
      end(solid,a,b,hall,hall+.63,x,pine)
      for(let z=a;z<b;z+=ab?1.79:1.08)solid.box(x,hall,z,.069,ceiling-hall,.062,pine)
    }
    // Main post-renovation hall: green-ended vertical bar pendants in
    // conifer-like clusters, located over the actual stairs and aisle.
    const areas=ab?[[-19,-7],[-7,2],[2,13],[13,19]]:[[-115.1,-110.9]]
    for(const [a,b] of areas)for(let i=0;i<(high?36:20);i++){
      const x=a+(b-a)*(((i*19+3)%47)/47), z=(z2-z1)*(((i*13+2)%43)/43-.5)*(ab?.62:.80)
      const drop=ab?(.67+(i*11%13)*.094):.57
      const y=ceiling-drop
      rod([x,y+.39,z],[x,ceiling-.035,z],.010,darkSteel,5)
      rod([x,y-.035,z],[x,y+.39,z],ab?.081:.061,pine)
      rod([x,y-.258,z],[x,y-.034,z],ab?.085:.063,white,high?10:7)
    }
    if(ab){
      core()
      for(const z of [-8.45,8.45])for(const x of [-10.2,11.4])bench(x,hall,z,5,z>0?1:-1)
      for(const bank of HERTSI_BANKS.filter(b=>b.id!=='C')){
        const [a,b,c,d]=bank.cut
        for(const z of [c,d])screen((a+b)/2,hall,z,'x',b-a,1.12)
        screen(bank.lower<bank.upper?a:b,hall,(c+d)/2,'z',d-c,1.12)
      }
      // Seen walking up from the west bank: the buses are left and
      // Hiihtomäentie on the right, matching the glazed thresholds.
      solid.box(-5.71,hall+2.54,.37,.11,.44,3.66,0x30414d)
      sign([-5.782,hall+2.61,-1.39],[-5.782,hall+2.61,2.13],.29,9)
      for(const [x,z] of [[-11.2,3.9],[8.49,-3.9]]){
        solid.box(x,hall+2.65,z,1.8,.56,.105,darkSteel)
        sign([x-.85,hall+2.735,z+.065],[x+.85,hall+2.735,z+.065],.33,4)
      }
      rod([-.02,hall+3.46,.08],[-.02,hall+3.46,.15],.245,brokenWhite,high?32:16)
      rod([-.02,hall+3.46,.162],[.038,hall+3.54,.162],.018,black,4)
      rod([-.02,hall+3.46,.164],[-.02,hall+3.60,.164],.013,black,4)
    }
  }
  function lower(){
    const bands=high?100:64, dx=(east-west)/bands
    const boundary=fitted??hertsiArtEdge
    function floorStrip(a:number,b:number){
      const edgeA=(side:number)=>boundary(a,side),edgeB=(side:number)=>boundary(b,side)
      floor.quad([a,platform,edgeA(-1)],[b,platform,edgeB(-1)],[b,platform,edgeB(1)],[a,platform,edgeA(1)],
        tiles,[1,.91,.94,1.05],(b-a)/2.7,(edgeA(1)-edgeA(-1))/2.7)
      for(const dir of [-1,1]){
        const ribbon=(batch:Batch,inner:number,outer:number,y:number,color:number,reps:number)=>{
          const at=edgeA(dir),end=edgeB(dir)
          batch.quad([a,y,at-dir*inner],[b,y,end-dir*inner],[b,y,end-dir*outer],[a,y,at-dir*outer],
            color,undefined,(b-a)/reps,1)
        }
        ribbon(tactile,.73,.39,platform+.003,0xccc6b3,.42)
        ribbon(solid,1.04,.992,platform+.004,0xc69e4d,1)
        solid.quad([a,platform-1.14,edgeA(dir)],[b,platform-1.14,edgeB(dir)],
          [b,platform,edgeB(dir)],[a,platform,edgeA(dir)],0x716b63,[.51,.56,1,1])
      }
    }
    for(let i=0;i<bands;i++){
      const a=west+dx*i,b=a+dx
      // Finer authored slab edges must not multiply signs, posts or wall bays.
      const n=fitted?Math.ceil(dx/.5):1
      for(let j=0;j<n;j++)floorStrip(a+j*dx/n,a+(j+1)*dx/n)
      for(const dir of [-1,1]){
        const face=dir*(maxHalf+4.4),tone=i%4<2?.92:1.04
        side(solid,a,b,platform-1.16,platform+4.41,face,0x57534f,[.53,.61,tone,tone])
        side(solid,a,b,platform+2.2,platform+2.52,face-dir*.031,red,[tone,1,1.12,.97])
        side(solid,a,b,platform+2.05,platform+2.2,face-dir*.034,brokenWhite)
        side(solid,a,b,platform+.15,platform+1.83,face-dir*.055,0x666464,[.7,.76,1,1])
        if(i%3===0)solid.box((a+b)/2,platform+.035,face-dir*.12,.063,2.03,.076,steel)
        if(i%12===2){
          const x=(a+b)/2
          sign([x+dir*1.72,platform+2.256,face-dir*.047],[x-dir*1.72,platform+2.256,face-dir*.047],.28,0)
        }
      }
    }
    // Broad square concrete coffers are an actual construction feature, not
    // a decorative flat tunnel bitmap. Omit coffers at the exposed AB wells.
    const crown=platform+4.55
    const roofBands=hertsiFloorTiles([west,east,-maxHalf-4.45,maxHalf+4.45],HERTSI_BANKS.map(b=>b.cut))
    for(const [a,b,c,d] of roofBands){
      horizontal(solid,a,b,crown,c,d,concrete,2,[.64,.74,.9,.75])
      for(let x=a+.16;x+.13<b;x+=2.76)solid.box(x,crown-.49,(c+d)/2,.24,.49,d-c,concrete)
      for(const z of [-8.38,-5.70,-2.81,0,2.81,5.70,8.38]){
        if(z>c+.11&&z<d-.11)solid.box((a+b)/2,crown-.49,z,b-a,.49,.21,concrete)
      }
      for(let x=a+.48;x+1.89<b;x+=2.76)for(const z of [-4.25,4.25]){
        if(z>c+.08&&z<d-.08)lamp(x,x+1.88,crown-.27,z,.104)
      }
    }
    for(let x=west+2.3;x<east;x+=5.82){
      if((x>-16.8&&x<9.5)||(x<-100.80&&x>-112.31))continue
      for(const z of [-1.76,1.76])post(x,platform,z,platform+4.21)
    }
    for(const x of [-91,-66.55,-47.0,-25.1,14.4])for(const dir of [-1,1])bench(x,platform,dir*.55,4,dir as 1|-1)
    for(const x of [-92,-72,-44,17])for(const dir of [-1,1]){
      const zz=dir*3.07
      solid.box(x,platform+2.65,zz,2.75,.43,.115,darkSteel)
      sign([x-dir*1.34,platform+2.735,zz+dir*.066],[x+dir*1.34,platform+2.735,zz+dir*.066],.29,dir>0?5:6)
    }
    // A render-only representation of the two straight platform tracks,
    // built along the reviewed boarding edges, not a loaded runtime railway.
    for(const dir of [-1,1]){
      const y=platform-1.1, wall=dir*(maxHalf+4.44)
      const edge=(x:number)=>hertsiArtEdge(x,dir), rail=(x:number)=>edge(x)+dir*1.68
      const x0=west-21,x1=east+18
      solid.quad([x0,y-.18,edge(x0)],[x1,y-.18,edge(x1)],[x1,y-.18,wall],[x0,y-.18,wall],
        0x423e3d,[.58,.59,.78,.62])
      if(!hasCorridorRails){
        for(let x=x0;x<x1;x+=.625)solid.box(x,y-.12,rail(x),.205,.08,2.37,0x7d7771)
        for(const side of [-.762,.762]){
          for(const [a,b] of [[x0,-110.5],[-110.5,17.42],[17.42,x1]]){
            const c=rail(a)+side,d=rail(b)+side
            solid.quad([a,y-.001,c-.038],[b,y-.001,d-.038],[b,y-.001,d+.038],[a,y-.001,c+.038],
              steel,[.81,.94,1.11,1.05])
            solid.quad([a,y-.001,c+.04],[b,y-.001,d+.04],[b,y-.081,d+.044],[a,y-.081,c+.044],darkSteel)
          }
        }
      }
      for(const finishAt of [west-15,east+14]){
        const face=wall
        solid.box(finishAt,platform+2.92,rail(finishAt),.27,.39,4.35,0x473e37)
        side(solid,Math.min(finishAt,finishAt<west?west:east),Math.max(finishAt,finishAt<west?west:east),
          platform-1.16,platform+4.45,face,0x54504b,[.62,.50,.53,.78])
        const from=finishAt<west?finishAt:finishAt-16
        horizontal(solid,from,from+16,platform+4.46,Math.min(edge(finishAt),wall),Math.max(edge(finishAt),wall),0x54504b)
      }
    }
  }
  function lowerC(){
    const [a,b]=[-102.01,-93.45],hw=2.86,roof=platform+2.87
    horizontal(floor,a,b,platform+.005,-hw,hw,tiles,2)
    horizontal(solid,a,b,roof,-hw,hw,0x726f68)
    for(const dir of [-1,1]){
      const head=-110.12
      side(solid,head,a,platform,platform+3.89,dir*hw,0x8e8b81,[.54,.64,.92,.88])
      side(solid,head,a,platform+.26,platform+2.06,dir*(hw-.05),0x92a6ad,[.66,.72,.92,.89])
      for(let x=head+.38;x<a;x+=1.36)solid.box(x,platform+.24,dir*(hw-.055),.013,1.8,.019,0x60717a)
      for(let x=a;x<b;x+=1.48){
        const e=Math.min(b,x+1.48)
        side(ceramic,x,e,platform+.087,platform+2.079,dir*hw,0x93aeb8,[.9,.86,1.03,1.1])
        for(let y=platform+.25;y<platform+2.06;y+=.21)solid.box((x+e)/2,y,dir*(hw-.015),e-x,.012,.01,0x70858d)
        for(let t=x;t<e;t+=.21)solid.box(t,platform+.128,dir*(hw-.018),.008,1.935,.012,0x78949a)
      }
      side(solid,a,b,platform+2.081,platform+2.203,dir*hw,brokenWhite)
      side(solid,a,b,platform+2.208,platform+2.46,dir*hw,red)
      sign([-101.7+dir*1.64,platform+2.224,dir*(hw-.028)],[-101.7-dir*1.64,platform+2.224,dir*(hw-.028)],.21,0)
    }
    for(let x=a+.2;x+1.7<b;x+=2.05){
      solid.box(x+.82,roof-.097,0,1.62,.077,5.17,darkSteel)
      for(let z=-2.56;z<=2.56;z+=high?.108:.285)solid.box(x+.82,roof-.128,z,1.58,.024,.016,steel)
      for(const z of [-2.49,2.49])lamp(x,x+1.63,roof-.142,z,.061)
    }
    // A lower vestibule and lift between two actual C stair lanes.
    for(const dir of [-1,1]){
      for(let i=0;i<3;i++){
        const x=-100.4+i*1.46,zz=dir*(hw-.057)
        side(solid,x,x+1.01,platform+.43,platform+1.83,zz,steel)
        side(solid,x+.036,x+.974,platform+.468,platform+1.787,zz-dir*.008,
          [0x395561,0xa88456,0x5c6564][i],[.69,.75,.93,.87])
        const k=x+.18
        for(let l=0;l<3;l++)side(solid,k,x+.79-l*.038,platform+1.54-l*.11,platform+1.568-l*.11,zz-dir*.016,brokenWhite)
      }
    }
    const k=HERTSI_LIFTS.C
    // The survey locates the actual shaft; the near reveal is a separate
    // lower landing niche. The deep sheet-metal enclosure does not move.
    const z=.43, face=k.x+.84
    solid.box(k.x,platform,z,1.52,2.77,1.39,0xc3c1b6)
    // Keep the readable stainless face and button at the corroborated
    // shaft, at the end of the C lower landing. Do not depict a second door.
    for(const d of [-1,1]){
      const zz=z+d*.617
      solid.box(face-.16,platform+.046,zz,.42,2.47,.085,steel)
    }
    end(solid,z-.62,z+.62,platform+.02,platform+2.56,face,0xc9c9bd)
    end(solid,z-.488,z+.488,platform+.037,platform+2.158,face+.008,0x646865,[.78,.85,1.16,.98])
    for(const d of [-1,1]){
      const t=z+d*.24
      end(solid,t-.239,t+.239,platform+.09,platform+2.123,face+.014,0xb6b8b8,
        d>0?[.97,.70,.90,1.20]:[.78,.99,1.19,.98])
      for(const a of [-.22,-.018,.218])end(solid,t+a,t+a+.004,platform+.12,platform+2.103,face+.016,0xaaaead,[.94,1.04,1.23,1.03])
    }
    solid.box(face+.024,platform+.98,z+.571,.024,.193,.085,black)
    solid.box(face+.041,platform+1.092,z+.571,.015,.045,.044,blue)
    sign([face+.025,platform+2.213,z+.55],[face+.025,platform+2.213,z-.55],.22,7)
    solid.box(-102.75,platform+2.26,z,.11,.44,1.17,darkSteel)
    sign([-102.682,platform+2.35,z+.545],[-102.682,platform+2.35,z-.545],.27,10)
  }
  function bank(bank:typeof HERTSI_BANKS[number]){
    const {upper,lower,lanes}=bank
    const lo=platform+.005,hi=hall,run=upper-lower
    const steps=Math.ceil((hi-lo)/.174)
    const [a,b,c,d]=bank.cut
    const cap=upper>lower?b:a, lip=upper+Math.sign(lower-upper)*.016
    horizontal(floor,Math.min(cap,lip),Math.max(cap,lip),hall,c,d,tiles)
    for(const {z,width,shape} of lanes){
      const z0=z-width/2,z1=z+width/2
      for(let i=0;i<steps;i++){
        const a=lower+run*i/steps,b=lower+run*(i+1)/steps
        const y=lo+(hi-lo)*i/steps, h=(hi-lo)/steps
        horizontal(solid,Math.min(a,b),Math.max(a,b),y,z0,z1,shape==='stairs'?0x77736b:0x586365,.7,[1.15,.88,.86,1.0])
        end(solid,z0,z1,y,y+h,b,shape==='stairs'?concrete:darkSteel)
        if(high)horizontal(solid,Math.min(a,b),Math.min(a,b)+.025,y+.001,z0,z1,shape==='stairs'?0xbbad90:steel)
      }
      for(const zz of [z0-.07,z1+.07]){
        const color=shape==='stairs'?steel:0x414844
        solid.quad([lower,lo,zz],[upper,hi,zz],[upper,hi+.87,zz],[lower,lo+.87,zz],
          shape==='stairs'?0xcec9bf:steel,[.68,.74,1.04,.94])
        rod([lower,lo+.89,zz],[upper,hi+.89,zz],.048,color,high?12:8)
        rod([lower-.48*Math.sign(run),lo+.86,zz],[lower,lo+.89,zz],.049,color)
        rod([upper+Math.sign(run)*.61,hi+.87,zz],[upper,hi+.89,zz],.049,color)
      }
    }
  }

  if(surface==='all'||surface==='platform'){lower();lowerC()}
  if(surface==='all'||surface==='AB')upper('AB')
  if(surface==='all'||surface==='C')upper('C')
  for(const b of HERTSI_BANKS)if(surface==='all'||surface==='platform'||(b.id==='C'?surface==='C':surface==='AB'))bank(b)
  for(const batch of [solid,floor,ceramic,tactile,lettering])resources.push(batch.finish(group))
  if(surface==='all'||surface==='C'){
    resources.push(cPlinth.finish(group))
    group.children.at(-1)!.name='Herttoniemi C interior glazing plinth'
  }
  resources.push(glass.finish(group))
  const glazing=group.children[group.children.length-1] as Mesh
  const g=glazing.material as MeshBasicMaterial
  g.transparent=true;g.opacity=.16;g.depthWrite=false;glazing.renderOrder=3
  for(const {geometry,material,matrices} of fittings.values()){
    const mesh=new InstancedMesh(geometry,material,matrices.length)
    for(const [i,m] of matrices.entries())mesh.setMatrixAt(i,m)
    mesh.instanceMatrix.needsUpdate=true
    mesh.computeBoundingSphere()
    group.add(mesh)
    resources.push(()=>mesh.dispose())
  }
  return {group,dispose(){
    group.removeFromParent()
    for(const resource of resources)resource()
    for(const map of Object.values(maps))map.dispose()
    marker.dispose()
    for(const mesh of cylinderCache.values())mesh.dispose()
    for(const material of materialCache.values())material.dispose()
    group.clear()
  }}
}
