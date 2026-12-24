import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {westBank,kamppiWestLower as low,kamppiWestUpper as high} from './west-fit.js'

const {length:run,lane,edge,apron}=westBank,rise=high-low
export function westStepY(s:number){
  return low+escalatorHeight(run-Math.max(0,Math.min(run,s)),run,rise)
}

export function westEscalators(group:Group,quality:'high'|'light',grille:Batch){
  const platformS=run+apron,height=westStepY
  const incline=new Batch(westBank.world)
  const sill=(a:number,b:number,l:number,r:number,y:number,tint:number)=>
    incline.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],tint)
  const escalator=createEscalator({run,rise,width:lane*3,quality,lanes:3,skirt:'backlit'})
  escalator.group.position.set(...westBank.world([run,low,lane/2]))
  escalator.group.rotation.y=Math.atan2(westBank.axis[1],-westBank.axis[0])
  group.add(escalator.group)
  const n=Math.ceil(run/(quality==='high'?.42:.74))
  const mid=run*.5
  const wave=(s:number)=>.13*Math.cos(.58*s)+.85*Math.exp(-(((s-mid+.58)/1.83)**4))-.24*Math.exp(-(((s-mid-2.8)/1.18)**2))
  const wallTop=(s:number,d:number)=>{
    const rim=Math.max(0,Math.abs(d)-1.7),curve=.565
    return height(s)+3.069+wave(s)+curve-Math.sqrt(Math.max(0,curve*curve-rim*rim))
  }
  const ceiling=[-edge,-2.265,-2.24,-2.18,-2.05,-1.89,-1.7,-1.133,-.566,0,.566,1.133,1.7,1.89,2.05,2.18,2.24,2.265,edge]
  for(let i=0;i<n;i++){
    const u=i*run/n,v=(i+1)*run/n,a=height(u),b=height(v)
    incline.quad([u,a-.24,-edge],[v,b-.24,-edge],[v,b-.24,edge],[u,a-.24,edge],0x55585b)
    for(const side of [-1,1]){
      const rim=lane*1.5*side
      const shade=(s:number)=>.22+.22*Math.cos(s*1.9)**12
      incline.quad([u,a+.94,rim],[v,b+.94,rim],[v,b+.94,edge*side],[u,a+.94,edge*side],
        0x585661,[shade(u),shade(v),.12,.12])
      incline.quad([u,a-.1,rim],[v,b-.1,rim],[v,b+.94,rim],[u,a+.94,rim],0x16161b)
      const d=side*edge
      const lightFall=(s:number,h:number)=>.42+(h===1.63?.69:h===0?2.16:.17)*(.32+.68*Math.cos(1.89*s-.69)**4)
      for(const [lo,hi] of [[-.24,1.63],[1.63,0]]){
        incline.quad([u,a+lo,d],[v,b+lo,d],[v,hi?b+hi:wallTop(v,d),d],[u,hi?a+hi:wallTop(u,d),d],0x272528,
          [lightFall(u,lo),lightFall(v,lo),lightFall(v,hi),lightFall(u,hi)])
      }
      const q=d-side*.012
      incline.quad([u,a+.21,q],[v,b+.21,q],[v,b+.284,q],[u,a+.284,q],0x949c9b)
      if(i%(quality==='high'?4:3)===1){
        incline.box(u,a+1.95,d-side*.103,.082,.057,.206,0x24292b)
        const cylinder=(t:number,l:number):Point=>[u+.069*Math.cos(t),a+1.86+l+.033*Math.sin(t),d-side*(.179+.53*l-.065*Math.sin(t))]
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4,b=a+Math.PI/4
          incline.quad(cylinder(a,0),cylinder(b,0),cylinder(b,.195),cylinder(a,.195),0x21222a)
          const centre:Point=[u,height(u)+2.055,d-side*.282]
          incline.quad(cylinder(a,.195),cylinder(b,.195),centre,centre,0xfff9df,[2,2,2,2])
        }
      }
    }
    const p=(s:number,d:number):Point=>[s,wallTop(s,d),d]
    for(let j=1;j<ceiling.length;j++){
      const l=ceiling[j-1],r=ceiling[j],side=Math.abs((l+r)*.5)>2.265
      const illumination=(s:number)=>side?.22+.14*Math.cos(s*.71):1.21+.28*Math.cos(s*.71)
      const surface=side?incline:grille
      surface.quad(p(u,l),p(v,l),p(v,r),p(u,r),side?0x514f53:0xf0efeb,
        [illumination(u),illumination(v),illumination(v),illumination(u)])
    }
  }
  const frieze=typeof document==='undefined'?undefined:batchArtwork(1152,386,c=>{
    const ground=c.createLinearGradient(0,0,85,386)
    for(const [offset,color] of [[0,'#cb422e'],[.3,'#e7c592'],[.64,'#98a9b5'],[.8,'#748baa'],[.81,'#343c79'],[1,'#25285b']] as const)
      ground.addColorStop(offset,color)
    c.fillStyle=ground;c.fillRect(0,0,1152,386)
    for(let i=0;i<130;i++){
      const u=i*9+24*Math.sin(i)
      c.lineWidth=2+i%4
      c.strokeStyle=['#ffd694','#f4acb5','#dce9ec','#355c9a','#f7a350'][i%5]
      const peak=191+165*Math.cos(i*.61),bend=78*Math.sin(u*.017)
      c.beginPath();c.moveTo(u,387)
      c.bezierCurveTo(u-bend*.86,229,u+bend*3.1,49,u+bend,peak)
      c.stroke()
    }
    for(let i=0;i<18;i++){
      const x=61*i+34,y=77+65*Math.sin(i)
      c.beginPath();c.moveTo(x,290);c.quadraticCurveTo(x-102,y+73,x-56,y)
      c.quadraticCurveTo(x+31,y+4,x,290);c.fillStyle=i%3?'#fdf2dca6':'#f5996ad9';c.fill()
    }
  })
  const panel=new Batch(westBank.world,frieze)
  const h=height(mid)+2.46
  incline.box(mid,h,0,.24,1.578,4.59,0x44434b)
  for(const side of [-1,1]){
    const x=mid+side*.126
    panel.quad([x,h+.034,side*2.25],[x,h+.034,-side*2.25],[x,h+1.543,-side*2.25],[x,h+1.543,side*2.25],0xffffff)
    incline.box(mid+side*.18,h-.04,0,.08,.04,4.61,0xd1caca)
  }
  const releasePanel=panel.finish(group)
  sill(run-.02,platformS,-edge,edge,low-.012,0xc2c2b9)
  for(const t of [-1.5,-.5,.5,1.5]){
    const d=t*lane
    incline.box(run+.69,low,d,.116,.981,.128,0xb7b9b8)
    incline.box(run+.69,low+.987,d,.154,.193,.149,0x343338)
    incline.box(run+.771,low+1.083,d,.019,.032,.102,t<0?0x67ebae:0xfd472d)
  }
  grille.quad([run,low+3.48,-edge],[platformS+.2,low+3.48,-edge],[platformS+.2,low+3.48,edge],[run,low+3.48,edge],0xc3bfb9)
  for(const d of [-edge,edge]){
    const trim=d-Math.sign(d)*.016
    const near=lane*1.5*Math.sign(d)
    incline.quad([run,low,near],[run,low,d],[run,low+.94,d],[run,low+.94,near],0x1d1b20)
    for(const [a,b,color] of [[-.06,.718,0x958975],[.718,.756,0x242326],[.756,2.34,0x392d24],[2.34,2.58,bandWhite],[2.58,2.82,bandRed],[2.82,3.48,0x161519]])
      incline.quad([run,low+a,d],[platformS,low+a,d],[platformS,low+b,d],[run,low+b,d],color)
    for(let i=0;i<42;i++){
      const s=run+i*.079
      const l=.34+.32*(s-run)/3.35
      incline.quad([s,low+.76,trim],[s+.05,low+.76,trim],[s+.05,low+2.31,trim],[s,low+2.31,trim],0xb79a77,[l*.6,l,l*1.3,l*1.1])
    }
  }
  for(let i=1;i<ceiling.length;i++){
    const a=ceiling[i-1],b=ceiling[i]
    incline.quad([0,high+3.77,a],[0,high+3.77,b],[0,wallTop(0,b),b],[0,wallTop(0,a),a],0x36353a)
    incline.quad([run,low+3.48,a],[run,low+3.48,b],[run,wallTop(run,b),b],[run,wallTop(run,a),a],0x36353a)
  }
  for(const s of [run+.5,platformS-.6])for(const d of [-2.9,-1.45,0,1.45,2.9]){
    incline.box(s,low+3.452,d,.13,.027,.13,0x34363a)
    sill(s-.052,s+.052,d-.052,d+.052,low+3.449,0xfffcf4)
  }
  for(const s of [run+.47,platformS-.01])sill(s-.032,s+.032,-edge,edge,low+.007,0x939796)
  for(const d of [-lane,0,lane]){
    for(let i=0;i<20;i++)sill(run+i*.031,run+i*.031+.017,d-.772,d+.772,low+.008,0x969493)
  }
  const releaseFrame=incline.finish(group),releaseCeiling=grille.finish(group)
  return {
    group:escalator.group,update:escalator.update,
    dispose(){releasePanel();frieze?.dispose();releaseFrame();releaseCeiling();escalator.dispose()},
  }
}
