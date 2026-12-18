import {CanvasTexture,DataTexture,Group,LinearMipmapLinearFilter,RepeatWrapping,RGBAFormat,SRGBColorSpace} from 'three'
import {createEscalator} from '../escalator/index.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {finishes} from '../stations/finishes.js'
import {KEILA_F,type KeilaSample} from './geometry.js'
import {keilaBankWidth,keilaColours,keilaHallTop,keilaLanes,type KeilaFit} from './plan.js'

function enamel(){
  const n=96,data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const grout=x===0||y===0
    const stripe=(1-Math.abs(x/n-.43)*.45)
    const v=Math.floor((grout?191:221+Math.round(y*.24))*stripe),i=4*(y*n+x)
    data.set([v,v,v,255],i)
  }
  const map=new DataTexture(data,n,n,RGBAFormat)
  map.wrapS=map.wrapT=RepeatWrapping;map.colorSpace=SRGBColorSpace
  map.generateMipmaps=true;map.minFilter=LinearMipmapLinearFilter;map.anisotropy=4;map.needsUpdate=true
  return map
}
function ceilingGrid(high:boolean){
  const n=96,data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const hole=high&&(x%12-5)**2+(y%12-5)**2<5
    const v=x===0||y===0?161:hole?162:217
    data.set([v,v,v,255],4*(y*n+x))
  }
  const map=new DataTexture(data,n,n,RGBAFormat)
  map.wrapS=map.wrapT=RepeatWrapping;map.colorSpace=SRGBColorSpace
  map.generateMipmaps=true;map.minFilter=LinearMipmapLinearFilter;map.anisotropy=4;map.needsUpdate=true
  return map
}

// F's photographed white slatted ceiling is continuous along the passage,
// unlike the station's patterned ceiling panels. Texture-only: no soffit
// moves, new rails, floor seams, or physical connection changes.
function fCeilingBands(){
  const n=64, data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const tooth=y%16, value=tooth===0?208:tooth===1?228:244-tooth*.25
    const i=4*(y*n+x)
    data.set([value,value-1,value-4,255],i)
  }
  const map=new DataTexture(data,n,n,RGBAFormat)
  map.name='F continuous off-white ceiling ribs'
  map.wrapS=map.wrapT=RepeatWrapping;map.colorSpace=SRGBColorSpace
  map.generateMipmaps=true;map.minFilter=LinearMipmapLinearFilter;map.anisotropy=4
  map.needsUpdate=true
  return map
}

function boards(station:Station,fit:KeilaFit){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=768
  const c=canvas.getContext('2d')!
  const main=fit.link.street(fit.link.a).label,side=fit.link.street(fit.link.b).label
  const exits=[main,side]
  const street=[main==='A'?'Keilaniementori':'Keilaportti',side==='F'?'Keilasatama':'Keilaranta']
  const sw=[main==='A'?'Kägeluddstorget':'Kägelporten',side==='F'?'Kägelhamnen':'Kägelstranden']
  function row(at:number,left:string,subtitle:string,arrow:string,orange=true){
    c.fillStyle='#15303a';c.fillRect(0,at,1024,192)
    c.fillStyle=orange?'#d94425':'#274f59';c.fillRect(0,at,1024,77)
    c.font='bold 58px Arial';c.fillStyle='#fff9ef';c.fillText(left,21,at+58,963)
    c.fillStyle='#f1f0e2';c.fillRect(0,at+88,1024,104)
    c.font='bold 46px Arial';c.fillStyle='#23363d';c.fillText(subtitle,22,at+154,860)
    c.font='bold 64px Arial';c.fillText(arrow,925,at+163,84)
  }
  row(0,station.fi+'   '+station.sv,'Laitureille   Till plattformarna','↑')
  row(192,'Ulos '+main+'   '+street[0],'Utgång   '+sw[0],'↑')
  row(384,'Ulos '+side+'   '+street[1],'Utgång   '+sw[1],fit.link.sign>0?'→':'←')
  row(576,'Ulos '+exits.join(' · ')+'   Utgång','Lippuhalli   Biljetthall','↑')
  const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;map.anisotropy=4
  return map
}

export function drawKeilaPassage(fit:KeilaFit,station:Station,quality:'light'|'high',fPhotoFinish=false){
  const group=new Group(),high=quality==='high'
  group.name='Keilaniemi '+fit.hall.exits.join('/')
  const maps=finishes(),blue=enamel(),grid=ceilingGrid(high),signs=boards(station,fit)
  const {link,hall,flights}=fit
  const fGrid=fPhotoFinish&&fit.door.id===KEILA_F?fCeilingBands():undefined
  const steel=0x9ca5a6,frame=0x27343d,dark=0x252b30,salt=0xe7e5d9
  const disposers:(()=>void)[]=[]
  const banks=flights.map(f=>{
    const foot=fit.sample(f.s+f.run)
    const e=createEscalator({run:f.run,rise:-f.rise,width:keilaBankWidth,lanes:keilaLanes,quality})
    e.group.position.set(foot.x,foot.y,foot.z)
    e.group.rotation.y=-Math.PI/2-foot.bearing
    group.add(e.group)
    return e
  })
  function build(sample:KeilaSample,forks:readonly number[],secondary:boolean){
    const W=([s,h,d]:Point):Point=>{
      const p=sample(s,d)
      return [p.x,p.y+h,p.z]
    }
    const fSide=secondary&&!!fGrid
    const solid=new Batch(W),wall=new Batch(W,blue),floor=new Batch(W,maps.floor),
      ceiling=new Batch(W,fSide?fGrid:grid),letter=new Batch(W,signs)
    const gray=secondary?0x888d90:0x858d92
    const l=secondary?link.sideLength:fit.length
    const stairs=secondary?link.stairs:[]
    const mouth0=link.gateS-link.gateHalf,mouth1=link.gateS+link.gateHalf
    const gridCuts=[...forks,...(secondary?[]:[mouth0,mouth1,hall.start,hall.end])]
      .filter(s=>s>=0&&s<=l).sort((a,b)=>a-b)
    const overhead=(s:number)=>{
      if(secondary)return s<1.6?2.73:s<19.7?3.06:3.18
      if(s>hall.start-.31&&s<hall.end+.31)return keilaHallTop
      if(s<fit.breaks[3])return 4.6-.81*Math.max(0,1-s/fit.breaks[3])
      return s<fit.breaks[8]?4.16:3.58
    }
    for(let k=1;k<gridCuts.length;k++){
      const lo=gridCuts[k-1],hi=gridCuts[k],span=hi-lo
      if(span<.001)continue
      const mid=(lo+hi)/2
      const stair=stairs.find(f=>mid>f.s&&mid<f.s+f.run)
      const belt=!secondary&&flights.find(f=>mid>f.s&&mid<f.s+f.run)
      const count=Math.ceil(span/(belt?.67:high?.53:.75))
      for(let j=0;j<count;j++){
        const a=lo+span*j/count,b=lo+span*(j+1)/count
        const hs=overhead(a),ht=overhead(b)
        const wa=secondary?sample(a).half:fit.halfAt(a,false),wb=secondary?sample(b).half:fit.halfAt(b,false)
        const lit=.8+.24*Math.cos((a+b)*.89)
        const glazing=!secondary&&(b<=fit.breaks[3]&&a>=1.4||belt&&dGlazing(mid))
        const paint=secondary?0x8a9ba4:keilaColours.wall
        // Dated F underpass views show pale panels to the left and deep
        // blue to the right when facing the hall. Don't infer a blue
        // stair/well treatment where the pictures only show the underpass.
        const fUnderpass=fSide&&a>=link.sideBreaks[6]-.001
        function dGlazing(s:number){return s<fit.breaks[4]||s>hall.start}
        const light=high?lit:.97
        if(!belt&&!stair)floor.quad([a,0,-wa],[b,0,-wb],[b,0,wb],[a,0,wa],gray,
          [light,light,.87,1.08],(b-a)/3,(wa+wb)/3,a/3)
        if(belt)for(const d of [-1,1]){
          floor.quad([a,-.065,d*2.15],[b,-.065,d*2.15],[b,-.065,d*wb],[a,-.065,d*wa],0x52636c,
            [.88,.88,1.13,1.13],(b-a)/3,1,a/3)
        }
        const lightwell=!secondary&&!belt&&a>hall.start+1.1&&b<hall.start+4.4
        if(lightwell){
          for(const d of [-1,1]){
            ceiling.quad([a,hs,d*wa],[b,ht,d*wb],[b,ht,d*1.77],[a,hs,d*1.77],0x54636e,
              [1,1,1.02,1.04],(b-a)*.54,2.1,a*.54)
            solid.quad([a,hs,d*1.77],[b,ht,d*1.77],[b,ht+.95,d*1.44],[a,hs+.95,d*1.44],
              0x879ead,[.92,.98,1.35,1.43])
          }
          solid.quad([a,hs+.97,-1.44],[b,ht+.97,-1.44],[b,ht+.97,1.44],[a,hs+.97,1.44],0xcdd9e0,
            [1.71,1.58,1.71,1.58])
        }else ceiling.quad([a,hs,-wa],[b,ht,-wb],[b,ht,wb],[a,hs,wa],
          fSide?0xf0eee7:0x879296,fSide?[.93,.98,.98,.93]:[.96,1.06,1.06,.96],
          (b-a)*.61,(wa+wb)*.45,fSide?0:a*.61)
        for(const d of [-1,1]){
          const A=d*wa,B=d*wb
          const aperture=!secondary&&d===link.sign&&a>=mouth0-.001&&b<=mouth1+.001
          const bottom=aperture?3.14:.16
          if(!aperture)solid.quad([a,-.13,A],[b,-.13,B],[b,.16,B],[a,.16,A],frame,
            [.58,.71,.99,1.18])
          if(hs>bottom&&ht>bottom)wall.quad([a,bottom,A],[b,bottom,B],[b,ht,B],[a,hs,A],
            fUnderpass?(d<0?0xe4e7dc:0x1d426e):glazing&&d<0?0x9aafba:paint,
            fUnderpass?[.93,.97,1.07,1.05]:[light,light,1.38,1.50],(b-a)*.49,Math.max(.025,(hs-bottom)*.44),a*.49)
          if(glazing&&d<0&&!aperture){
            const rimB=hs-1.11,rimT=ht-1.1
            solid.quad([a,1.0,A-d*.022],[b,2.32,B-d*.022],[b,2.38,B-d*.022],
              [a,1.054,A-d*.022],0x81949b,[.8,.97,1.2,1.06])
            solid.quad([a,rimB,A-d*.019],[b,rimT,B-d*.019],[b,rimT+.044,B-d*.019],
              [a,rimB+.044,A-d*.019],0x96a7ad)
          }
          if(!aperture&&d>0){
            // Reflected strip in glazed blue enamel, broken at seams and
            // faded along the shaft. Never painted across the mouth.
            solid.quad([a,2.62,A-d*.015],[b,2.62,B-d*.015],[b,2.66,B-d*.015],[a,2.66,A-d*.015],
              fUnderpass?0x406485:secondary?0x82919b:0x658db8,[.48,.78,.62,.85])
          }
          if(secondary&&stair){
            solid.quad([a,.858,A-d*.083],[b,.858,B-d*.083],[b,.905,B-d*.083],[a,.905,A-d*.083],
              steel,[.69,.75,.98,1.12])
          }
        }
      }
      if(stair){
        const steps=Math.ceil(Math.abs(stair.rise)/.169),p=stair.run/steps
        const ds=Math.abs(stair.rise)/steps
        for(let i=0;i<steps;i++){
          const a=lo+i*p,b=a+p
          const wa=sample(a).half-.07,wb=sample(b).half-.07
          floor.quad([a,0,-wa],[b,ds,-wb],[b,ds,wb],[a,0,wa],0xa7acac,
            [.93,1.03,1.05,1],p/2,1,a/2)
          solid.quad([b,ds,-wb],[b,0,-wb],[b,0,wb],[b,ds,wb],0x49545a)
          solid.quad([b-.038,ds-.02,-wb],[b,ds+.006,-wb],[b,ds+.006,wb],[b-.038,ds-.02,wb],
            0xd2c7a6)
        }
      }
    }
    for(let s=1.8;s<l-.9;s+=secondary?4.3:3.07){
      const h=overhead(s)-.067
      if(!secondary&&s>hall.start+1&&s<hall.start+4.75)continue
      const w=secondary?.97:flights.some(f=>s>f.s&&s<f.s+f.run)?2.84:2.08
      for(const d of [-1,1]){
        const mid=d*w
        solid.box(s,h,mid,.98,.054,.096,0x29343b)
        solid.quad([s-.39,h-.002,mid-.031],[s+.39,h-.002,mid-.031],[s+.39,h-.002,mid+.031],
          [s-.39,h-.002,mid+.031],salt,[1.8,1.8,1.8,1.8])
      }
    }
    function sign(s:number,d:number,width:number,level:number,row:number,reverse=false){
      const w=width/2,sg=reverse?-1:1
      solid.box(s,level-.045,d,.136,.48,width+.11,frame)
      letter.quad([s-.075*sg,level,d-sg*w],[s-.075*sg,level,d+sg*w],
        [s-.075*sg,level+.377,d+sg*w],[s-.075*sg,level+.377,d-sg*w],0xffffff,
        [1.1,1.1,1.1,1.1],1,.246,.75-.25*row)
    }
    if(!secondary){
      const g=link.sign*link.gateD
      // Jamb framing keeps the chosen public direction readable above eye level.
      for(const k of [-1,1]){
        solid.box(link.gateS+k*link.gateHalf,.006,g,.092,3.15,.187,steel)
      }
      const q=link.gateS, w=link.sign*(link.gateHalf-.05),face=g-link.sign*.084
      letter.quad([q+w,2.74,face],[q-w,2.74,face],[q-w,3.12,face],[q+w,3.12,face],
        0xffffff,[1.16,1.16,1.16,1.16],1,.246,.25)
      for(const [i,o] of hall.obstacles.entries()){
        if(i<2){
          solid.box(o.s,.0,o.offset,o.halfS*2,keilaHallTop,o.halfOffset*2,0xa5aaa7)
          solid.box(o.s,.01,o.offset,o.halfS*2+.036,.123,o.halfOffset*2+.036,frame)
        }else{
          solid.box(o.s,0,o.offset,.65,1.85,.54,0x2a5a81)
          const d=o.offset+link.sign*.28
          solid.box(o.s,1.14,d,.5,.31,.043,0xc0e2e8)
          solid.box(o.s,1.56,-link.sign*.28+o.offset,.48,.21,.062,0x76a6b0)
          solid.box(o.s,1.21,-link.sign*.30+o.offset,.37,.31,.064,0xc8e5eb)
          solid.box(o.s,.85,-link.sign*.30+o.offset,.42,.094,.069,0x1d313c)
          solid.box(o.s,.42,-link.sign*.301+o.offset,.45,.117,.037,0x456582)
          solid.box(o.s,.9,d,.38,.07,.07,0x2e3334)
        }
      }
      // Public lift enclosure near the landing; the doors aren't a
      // functional lift and are deliberately fully within the side wall.
      const bs=hall.end-1.42,d=-link.sign*(fit.halfAt(bs,false)-.01)
      solid.box(bs,.02,d,1.8,2.35,.14,0x79868d)
      solid.box(bs,.017,d+link.sign*.079,.021,2.18,.026,0x374850)
      solid.box(bs,.98,d+link.sign*.118,1.48,.29,.05,0xa9bbc0)
      sign(flights[0].s-.92,0,3.26,3.02,0)
      sign(flights[1].s-1.39,0,3.9,2.74,0)
      sign(flights[1].s+flights[1].run+1.17,0,3.62,2.71,3,true)
      sign(hall.start+1.2,0,3.08,2.71,1,true)
    }else{
      sign(l-2.8,0,2.82,2.65,0)
      sign(18.9,0,2.82,2.64,2,true)
    }
    disposers.push(...[solid,wall,floor,ceiling,letter].map(b=>b.finish(group)))
  }
  build(fit.sample,fit.breaks,false)
  build(link.side,link.sideBreaks,true)
  return {group,update(seconds:number){for(const e of banks)e.update(seconds)},dispose(){
    group.removeFromParent()
    for(const e of banks)e.dispose()
    disposers.forEach(done=>done())
    for(const m of [...Object.values(maps),blue,grid,signs])m.dispose()
    fGrid?.dispose()
  }}
}
