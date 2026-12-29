import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route} from '../web/core/route.js'
import {gestures} from '../web/ui/map/input.js'
import {createMap} from '../web/ui/map/index.js'

type XY=[number,number]
type Stop=[string,string,number,number]
/** A letter or number of a line as one frame shows it. */
interface Mark {line:string;u:number;v:number;alpha:number}

const names=/^([AEHILPUY]|1?\d[TB]?)$/
const frames:FrameRequestCallback[]=[]
let clock=0
function set(name:string,value:unknown){Object.defineProperty(globalThis,name,{value,configurable:true,writable:true})}

/** A canvas that only remembers the line names written on it. */
class Canvas {
  width=0;height=0;clientWidth=0;clientHeight=0;childElementCount=0;tabIndex=0
  style={setProperty(){}};dataset:Record<string,string>={};classList={toggle(){},add(){}}
  marks:Mark[]=[]
  children:Canvas[]=[]
  onclick?:(e:unknown)=>void
  onkeydown?:(e:unknown)=>void
  onwheel?:(e:unknown)=>void
  onpointerdown?:(e:unknown)=>void
  onpointermove?:(e:unknown)=>void
  onpointerup?:(e:unknown)=>void
  private pen=this.context()
  append(...all:Canvas[]){this.children.push(...all);for(const a of all){a.clientWidth=this.clientWidth;a.clientHeight=this.clientHeight}}
  setAttribute(){}
  focus(){}
  remove(){}
  setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0}}
  getContext(){return this.pen}
  private context(){
    const state:Record<string,unknown>={globalAlpha:1,font:'',fillStyle:''},wipe=()=>{this.marks=[]}
    const does:Record<string,unknown>={
      measureText:(s:string)=>({width:s.length*7}),
      createLinearGradient:()=>({addColorStop(){}}),
      clearRect:wipe,
      // The ground of the whole map is the first thing under a new picture.
      fillRect:(x:number,y:number)=>{if(!x&&!y)wipe()},
      fillText:(line:string,u:number,v:number)=>{
        if(names.test(line)&&String(state.font).startsWith('800 ')&&state.fillStyle==='#fff')this.marks.push({line,u,v,alpha:Number(state.globalAlpha)})
      }
    }
    return new Proxy(state,{get:(t,key:string)=>does[key]??t[key]??(()=>{})})
  }
}

function open(network:{routes:Record<string,{line:string;headsign:string;stops:Stop[];shape:XY[]}>},w:number,h:number,chosen:string){
  const host=new Canvas()
  host.clientWidth=w;host.clientHeight=h
  frames.length=0
  set('document',{createElement:()=>new Canvas(),fonts:{ready:Promise.resolve()},documentElement:{dataset:{},classList:{contains:()=>false}},baseURI:'http://localhost/'})
  set('devicePixelRatio',1)
  set('matchMedia',()=>({matches:false}))
  set('ResizeObserver',class {observe(){} disconnect(){}})
  set('MutationObserver',class {observe(){} disconnect(){}})
  set('requestAnimationFrame',(f:FrameRequestCallback)=>frames.push(f))
  set('cancelAnimationFrame',(id:number)=>{delete frames[id-1]})
  set('fetch',()=>new Promise(()=>{}))
  set('location',{href:'http://localhost/'})
  const {line,stops,shape}=network.routes[chosen]
  // The chosen line only needs a path here, not its height or its stops along the way.
  const points=shape.map(([x,z]):[number,number,number]=>[x,0,z]),length=(points.length-1)*20
  const route=new Route(chosen,{line,points,length,first:0,last:length,speed:points.map(()=>10),
    stops:stops.map(([code,name,x,z],i)=>({code,name,x,z,s:i*50,side:1 as const}))})
  const cells:string[]=[]
  for(let x=-200;x<200;x++)for(let z=-200;z<200;z++)cells.push(x+'_'+z)
  const offered=Object.entries(network.routes).filter(([key,{line}])=>/^[A-Z]/.test(line)||key.endsWith('-0')&&!/[HN]$/.test(line)).map(([key,{line,headsign,stops}])=>({
    key,line,destination:headsign,ride:true,vehicle:/^[A-Z]/.test(line)?'sm5' as const:undefined,stops:stops.map(([code,name])=>({code,name}))
  }))
  const map=createMap(host as unknown as HTMLElement,{meta:{bounds:[-50000,-50000,50000,50000],cells},routes:{[chosen]:route},network,offered:()=>offered})
  map.show({key:chosen,network:true})
  const [base,live]=host.children[0].children
  function frame(ms=16):Mark[]{
    clock+=ms
    for(const f of frames.splice(0))f?.(clock)
    return [...base.marks,...live.marks]
  }
  return {map,live,frame}
}

/** Trains on one trunk that part in the north, and trams that share streets in the centre. */
function town(){
  const way=(...corners:XY[])=>{
    const shape:XY[]=[corners[0]]
    for(let i=1;i<corners.length;i++){
      const [x,z]=corners[i-1],[u,v]=corners[i],n=Math.ceil(Math.hypot(u-x,v-z)/20)
      for(let j=1;j<=n;j++)shape.push([x+(u-x)*j/n,z+(v-z)*j/n])
    }
    return shape
  }
  const routes:Parameters<typeof open>[0]['routes']={}
  const add=(line:string,gap:number,...corners:XY[])=>{
    const shape=way(...corners)
    for(const [way,points] of [shape,shape.toReversed()].entries()){
      const stops=points.filter((_,i)=>i%gap===0).map(([x,z]):Stop=>[x+'/'+z,'Stop '+Math.round(x)+' '+Math.round(z),x,z])
      routes[line+'-'+way]={line,headsign:'End',stops,shape:points}
    }
  }
  ;[...'AEHLUY'].forEach((line,i)=>add(line,70,[i*6,0],[-200+i*6,-3500],[-6000,-5000-i*(i>3?500:5)],[-12000,-6000-i*400]))
  add('I',70,[40,0],[-160,-3500],[3000,-9000],[-4000,-12000],[-6000,-5030])
  add('P',70,[46,0],[-154,-3500],[3006,-9000],[-4000,-12006],[-6000,-5036])
  add('9',20,[300,600],[300,-1000],[700,-2500],[-700,-3300])
  add('3',20,[-900,700],[300,300],[300,-1000],[900,-1600])
  add('6',20,[-1200,900],[300,300],[304,-1000],[1300,-2200],[1500,-4500])
  add('7',20,[900,200],[296,100],[300,-1000],[1300,-2204],[1100,-3200])
  add('4',20,[-3000,-2600],[-800,-300],[300,-296],[1200,100])
  add('10',20,[-2600,-3500],[-804,-300],[300,-300],[100,700])
  add('1',20,[-300,1200],[-100,-296],[300,-500],[340,-3000])
  add('1T',20,[-300,1206],[-100,-300],[300,-504],[2000,-900])
  add('15',35,[-8000,-3000],[-700,-3200],[1500,-4400],[5000,-5600])
  return {routes}
}

const screens:[number,number][]=[[390,844],[1280,800]]
type View={x:number;z:number;width:number}

/** Steps through views and checks every letter against where the frame before had it. */
function follow(name:string,w:number,h:number,views:readonly View[],next:(view:View,i:number)=>Mark[]){
  const side=Math.min(w,h),scale=(v:View)=>side/v.width
  let before:Mark[]=[],jumps=0,first='',most=0,changes=0,crowds=0
  views.forEach((view,i)=>{
    const now=next(view,i),k=scale(view)
    if(i){
      const old=views[i-1],ko=scale(old)
      for(const m of before){
        // The same place on the ground, up to what its distance from the line may add.
        const x=old.x+(m.u-w/2)/ko,z=old.z+(m.v-h/2)/ko,u=(x-view.x)*k+w/2,v=(z-view.z)*k+h/2
        const found=now.find(n=>n.line===m.line&&Math.hypot(n.u-u,n.v-v)<3+140*Math.abs(k/ko-1))
        // What leaves does so in a fade, so nothing is there in one frame and elsewhere in the next.
        if(!found&&m.alpha>.25){jumps++;first||=`${m.line} at ${Math.round(m.u)},${Math.round(m.v)} in step ${i}`}
        if(found&&m.alpha===1&&found.alpha<1)changes++
      }
    }
    const solid=now.filter(m=>m.alpha===1)
    for(const line of new Set(solid.map(m=>m.line))){
      const same=solid.filter(m=>m.line===line)
      most=Math.max(most,same.length)
      for(const a of same)for(const b of same)if(a!==b&&Math.hypot(a.u-b.u,a.v-b.v)<70)crowds++
    }
    before=now
  })
  if(process.env.LABELS)console.log(name,w+'x'+h,{jumps,first,changes,crowds,most})
  assert.equal(jumps,0,`${name} at ${w}x${h}: ${jumps} jumps, first ${first}`)
  assert.equal(crowds,0,`${name} at ${w}x${h}: a line is named twice in one place`)
  assert.ok(most<=5,`${name} at ${w}x${h}: a line is named ${most} times`)
}

const zoom=(x:number,z:number,from:number,to:number,steps:number):View[]=>
  Array.from({length:steps+1},(_,i)=>({x,z,width:from*(to/from)**(i/steps)}))

const nets:[string,Parameters<typeof open>[0]][]=[['a small town',town()]]
const stage=process.env.RATIKKA_STAGE
if(stage&&existsSync(stage+'/city/network.rc'))nets.push(['Helsinki',JSON.parse(gunzipSync(readFileSync(stage+'/city/network.rc')).toString()) as Parameters<typeof open>[0]])

for(const [place,network] of nets){
  test('labels keep their place while the map of '+place+' opens and closes in',()=>{
    for(const [w,h] of screens){
      const {map,frame}=open(network,w,h,'9-0')
      const go=({x,z,width}:View)=>{map.focus(x,z,width);return frame()}
      follow('opening',w,h,[...zoom(236,-1010,3200,900,64),...zoom(236,-1010,900,820,12)],go)
      follow('region',w,h,[...zoom(0,-3000,24000,2500,45),...zoom(0,-3000,2500,24000,45)],go)
      follow('pan',w,h,Array.from({length:30},(_,i)=>({x:-1500+i*40,z:-2000+i*12,width:2600})),go)
      map.destroy()
    }
  })
  test('labels keep their place under the wheel and two fingers in '+place,()=>{
    for(const [w,h] of screens){
      const {map,live,frame}=open(network,w,h,'9-0')
      const start=(width:number)=>{map.focus(236,-1010,width);for(let i=0;i<20;i++)frame()}
      const wheel=[...zoom(236,-1010,9000,1200,40),...zoom(236,-1010,1200,9000,40)]
      start(9000)
      follow('wheel',w,h,wheel,({width},i)=>{
        if(i&&width!==wheel[i-1].width)live.onwheel?.({deltaY:Math.log(width/wheel[i-1].width)/.002,deltaMode:0,clientX:w/2,clientY:h/2,preventDefault(){}})
        return frame()
      })
      start(5000)
      const finger=(id:number,d:number)=>({button:0,pointerId:id,pointerType:'touch',timeStamp:clock,clientX:w/2+d,clientY:h/2,preventDefault(){}})
      live.onpointerdown?.(finger(1,-30));live.onpointerdown?.(finger(2,30))
      let apart=30
      // Two fingers move by turns, and only the picture after both is centred.
      follow('pinch',w,h,zoom(236,-1010,5000,1000,40),({width})=>{
        const d=30*5000/width
        live.onpointermove?.(finger(1,-d));live.onpointermove?.(finger(2,d));apart=d
        return frame()
      })
      assert.ok(apart>140)
      for(let i=0;i<20;i++)frame()
      assert.ok(frame().some(m=>m.alpha===1),'labels are left at the end')
      map.destroy()
    }
  })
}

test('Enter picks the centre of the uncovered map once and leaves browser shortcuts alone',()=>{
  set('matchMedia',()=>({matches:false}))
  set('cancelAnimationFrame',()=>{})
  const canvas=new Canvas(),points:XY[]=[]
  gestures(canvas as unknown as HTMLCanvasElement,{x:0,z:0,w:800,h:600,k:1},
    ()=>{},(u,v)=>points.push([u,v]),()=>{},()=>[1000,580])
  const enter={key:'Enter',preventDefault(){}}
  canvas.onkeydown?.(enter)
  canvas.onkeydown?.({...enter,repeat:true})
  canvas.onkeydown?.({...enter,ctrlKey:true})
  canvas.onclick?.({detail:1})
  assert.deepEqual(points,[[500,290]])
  canvas.onclick?.({detail:0})
  assert.deepEqual(points,[[500,290],[500,290]])
})
