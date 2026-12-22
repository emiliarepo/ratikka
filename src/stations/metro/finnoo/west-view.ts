import {Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {exitBoard,liftPair,platformStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {floorGuide} from '../../parts/platforms/floor-guide.js'
import {guideBands} from './meritie-view.js'
import type {finnooWestPlan} from './west.js'

const concrete=0xded8cb,steel=0xa9adaf,dark=0x32353a,light=0xfffdf3
type Plan=ReturnType<typeof finnooWestPlan>

// Länsimetro 9 Nov 2022, Flickr 52516054571 and 52516533800 (bank),
// 52516533925 (lift lobby), 52516055141 (floor seam and suspended grid).
export function* finishVestibule(group:Group,plan:Plan){
  const {half,foot,head,run,rise,low,high,wall,roof,end,centre,pitch,cars,depth}=plan
  const mesh=new Batch(p=>p),box=mesh.box.bind(mesh),release:(()=>void)[]=[]
  const liftFace=head-2*depth
  function board(u:number,y:number,v:number,width:number,side:number,draw:(c:CanvasRenderingContext2D)=>void){
    box(u,y,v,.09,width/8+.04,width+.05,0x191b21)
    if(typeof document==='undefined')return
    const map=batchArtwork(1024,128,draw)
    const face=new Mesh(new PlaneGeometry(width,width/8),new MeshBasicMaterial({map,fog:false}))
    face.rotation.y=side*Math.PI/2
    face.position.set(u+side*.046,y+width/16+.02,v)
    group.add(face)
    release.push(()=>{face.removeFromParent();face.geometry.dispose();face.material.dispose();map.dispose()})
  }
  function exits(c:CanvasRenderingContext2D){
    stationName(c,0,64,'Finnoo','Finno')
    platformStrip(c,64,64,['A, B','Meritie','Sjövägen'],['C','Finnoonsilta','Finnobron'],false,1024,8)
  }
  function platform(c:CanvasRenderingContext2D){
    stationName(c,0,64,'Finnoo','Finno')
    c.fillStyle='#fffcf4'
    c.fillRect(0,64,1024,64)
    signSymbol(c,'M',480,64,64)
  }
  function up(c:CanvasRenderingContext2D,mode:true|'escalator'=true){
    stationName(c,0,64,'Finnoo','Finno')
    exitBoard(c,64,64,['A–C','Meritie, Finnoonsilta','Sjövägen, Finnobron'],'↑',0,1024,64,mode)
  }
  for(const s of [-1,1]){
    yield
    const v=s*half*.42
    for(const d of [-1,1]){
      yield
      const z=v+d*half*.225
      box(.015,low,z,.13,2.42,.056,steel)
      box(.048,low+.09,v+d*half*.305,.024,2.23,half*.14,0x65727a)
      for(const h of [.96,1.04,1.56])box(.065,low+h,v+d*half*.305,.012,.026,half*.14,light)
    }
    board(.09,low+2.42,v,half*.73,1,platform)
  }
  function flat(start:number,stop:number,y:number,left:number,right:number){
    const w=right-left,v=(left+right)/2,u=(start+stop)/2,len=stop-start
    box(u,y-.15,v,len,.15,w,0xb7b2aa)
    box(u,y+roof,v,len,.1,w,dark)
    for(let i=1;i<Math.ceil(len/.9);i++){
      const x=start+i*len/Math.ceil(len/.9)
      box(x,y,v,.009,.002,w,0x898781)
      box(x,y+roof-.018,v,.021,.018,w,0x85888b)
      if(i%4===2)box(x,y+roof-.06,v,.085,.04,w*.71,light)
    }
    for(let z=left+1;z<right;z+=1){
      box(u,y,z,len,.002,.009,0x898781)
      box(u,y+roof-.012,z,len,.012,.017,0x767a80)
    }
  }
  flat(0,foot,low,-wall,wall)
  flat(foot,liftFace,low,0,wall)
  flat(head,end,high,-wall,wall)
  // Keep the corridor backing clear of the sloped wall at v = 0.
  const divider=.15
  for(const [a,b,y,z] of [[0,foot,low,-wall],[0,liftFace,low,wall],[foot,liftFace,low,divider],
    [head,20,high,-wall],[head,20,high,wall]]){
    const side=z===wall?-1:1
    // The north lining meets the back of the lift corridor at the lift face.
    if(y===low&&z===wall)mesh.quad([a,y,z],[b,y,z],[b,y+roof,z],[a,y+roof,z],concrete)
    else box((a+b)/2,y,z-side*.05,b-a,roof,.1,z===divider?0x393638:concrete)
    box((a+b)/2,y,z+side*.01,b-a,.13,.02,steel)
    for(let u=a+.55;u<b;u+=1.1){
      for(const h of [.48,1.58,2.68,3.78])box(u,y+h,z+side*.004,.033,.033,.008,0x706d6b)
    }
  }
  box(end+.05,high,0,.1,roof,wall*2,concrete)
  // The V branch stops against the line that joins Meritie and Finnoonsilta.
  for(const [a,b,y] of [[0,liftFace,low],[head,22.12-.5,high]])
    floorGuide(mesh,[[a,y,3.37],[b,y,3.37]],guideBands,.018)

  for(const [u,y,side] of [[liftFace,low,-1],[head,high,1]]){
    yield
    const mid=(cars[0]+cars[1])/2
    for(const [a,b] of [[0,cars[0]-1],[cars[0]+1,cars[1]-1],[cars[1]+1,wall]])
      box(u,y,(a+b)/2,.1,roof,b-a,0x34383b)
    box(u,y+2.45,mid,.1,roof-2.45,cars[1]-cars[0]+2,0x424950)
    for(const v of cars){
      yield
      for(const d of [-.82,-.41,0,.41,.82])box(u+side*.07,y+3.06,v+d,.045,roof-3.06,.046,steel)
    }
    board(u+side*.18,y+2.37,mid,4.95,side,side<0?up:c=>liftPair(c,128,'Finnoo','Finno'))
  }
  for(const u of [liftFace-1,liftFace-2.25,liftFace-3.5]){
    yield
    box(u,low,wall-.04,1.17,2.27,.08,0x858381)
    box(u,low+.02,wall-.09,1.09,2.19,.04,0xb5b0aa)
    box(u-.39,low+.9,wall-.14,.035,.28,.05,steel)
    box(u,low+2.42,wall-.06,.54,.24,.1,0x008a58)
    box(u,low+2.51,wall-.12,.31,.05,.02,light)
  }
  for(const z of [-1.22,-4.68])box(foot-.94,low+3.12,z,.045,roof-3.12,.045,steel)
  board(foot-.94,low+2.5,centre,4.95,-1,c=>up(c,'escalator'))
  const height=(d:number)=>low+escalatorHeight(d,run,rise)
  const n=Math.ceil(run/.6)
  for(let i=0;i<n;i++){
    yield
    const a=run*i/n,b=run*(i+1)/n
    const p=(d:number,h:number,z:number):Point=>[foot+d,height(d)+h,z]
    for(const h of [-.23,roof]){
      yield
      mesh.quad(p(a,h,-wall),p(b,h,-wall),p(b,h,0),p(a,h,0),h<0?dark:0x45464b)
    }
    for(const z of [-wall,0]){
      yield
      const inset=z===0?-.003:.003
      mesh.quad(p(a,0,z),p(b,0,z),p(b,roof,z),p(a,roof,z),concrete,[.74,.74,1.1,1.1])
      for(const h of [.16,1.56,2.96]){
        mesh.quad(p(a,h,z+inset),p(b,h,z+inset),p(b,h+.014,z+inset),p(a,h+.014,z+inset),0x928e87)
        if(i%2===0)box(foot+a+.2,height(a+.2)+h+.31,z+inset,.04,.04,.01,0x67696b)
      }
    }
    for(const z of [-wall+.045,-.045]){
      yield
      mesh.quad(p(a,.71,z),p(b,.71,z),p(b,.756,z),p(a,.756,z),steel)
      if(i%4===0)box(foot+a+.16,height(a+.16)+2.25,z,.21,.08,.08,light)
    }
    for(let z=-wall+.57;z<0;z+=.6){
      yield
      mesh.quad(p(a,roof-.008,z),p(b,roof-.008,z),p(b,roof-.008,z+.012),p(a,roof-.008,z+.012),0x77797c)
    }
    box(foot+a,height(a)+roof-.035,centre,.023,.04,wall-.24,steel)
    if(i%5===1)box(foot+a,height(a)+roof-.095,centre,.089,.06,3.96,light)
  }
  for(const [u,y,side] of [[foot,low,-1],[head,high,1]]){
    yield
    for(let j=0;j<=3;j++){
      yield
      const z=centre+(j-1.5)*pitch
      box(u+side*.13,y,z,.12,1.14,.12,steel)
      box(u+side*.2,y+1,z,.03,.105,.09,0xcc2723)
      box(u+side*.2,y+.87,z,.028,.052,.065,(j===0)===(side<0)?0xc5312c:0x3cee87)
    }
  }
  for(const v of [centre,2.7]){
    yield
    const u=head+1.4
    for(const s of [-1,1])box(u,high+3.25,v+s*1.85,.042,roof-3.25,.042,steel)
    board(u,high+2.62,v,5,-1,exits)
    board(u+.1,high+2.62,v,5,1,platform)
  }
  release.push(yield* mesh.finishing(group))
  return ()=>release.forEach(dispose=>dispose())
}
