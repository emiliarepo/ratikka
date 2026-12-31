import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {float,select,vec2,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {away,behind,facesWindow,lampWay,left,seen,thrown,turned} from '../web/render/gpu/panes.js'
import {MOVING,WINDOW} from '../web/render/gpu/lamplight.js'
import {hiddenIn} from '../web/render/rainlight/around.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {saloonLight} from '../web/scene/saloon-light.js'
import {interior} from '../web/vehicles/stock.js'
import {Solids} from '../web/town/ground/solids.js'

type P=readonly [number,number,number]
const front=(turn:number)=>vec2(Math.sin(turn),Math.cos(turn))
const share=(delta:P,normal:P,turn:number,wide:number,tall:number)=>
  valueOf(seen(turned(vec3(...delta),front(turn)),turned(vec3(...normal),front(turn)),float(wide),float(tall)))[0]
/** The same, added up over small pieces of the window. */
function counted([dx,dy,dz]:P,[nx,ny,nz]:P,turn:number,wide:number,tall:number){
  const n=60,rx=Math.cos(turn),rz=-Math.sin(turn),fx=Math.sin(turn),fz=Math.cos(turn)
  let sum=0
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=((i+.5)/n*2-1)*wide,v=((j+.5)/n*2-1)*tall,x=dx+rx*u,y=dy+v,z=dz+rz*u,d=x*x+y*y+z*z
    sum+=Math.max(0,x*nx+y*ny+z*nz)*Math.max(0,-x*fx-z*fz)/(d*d)*(4*wide*tall/(n*n))
  }
  return sum/Math.PI
}

test('a window lights the ground and a person before it as its true shape would',()=>{
  // The ground beside a long window, further out, past its end, a wall across the street and somebody right before a door.
  for(const [delta,normal,wide,tall] of [
    [[0,1.7,-1],[0,1,0],4,.6],[[0,1.7,-4],[0,1,0],4,.6],[[5,1.7,-2],[0,1,0],4,.6],[[0,-1,-8],[0,0,1],4,.6],[[.3,.2,-1],[0,0,1],.65,.9],
  ] as const){
    const mine=share(delta,normal,0,wide,tall),real=counted(delta,normal,0,wide,tall)
    assert.ok(Math.abs(mine-real)<.012+real*.12,[delta.join(),mine,real].join(' '))
  }
  // Turned by a quarter, everything turns with it.
  assert.ok(Math.abs(share([-1,1.7,0],[0,1,0],Math.PI/2,4,.6)-share([0,1.7,-1],[0,1,0],0,4,.6))<1e-6)
})

test('the light of a long window fades from its nearest point',()=>{
  const gap=(x:number,z:number)=>valueOf(away(turned(vec3(x,0,z),front(0)),float(4)))[0]
  assert.ok(Math.abs(gap(3,-2)-4)<1e-6)
  assert.ok(Math.abs(gap(7,-4)-25)<1e-6)
})

test('only a surface that looks away from a whole window is left out, and gets nothing from it',()=>{
  let out=0
  for(let i=0;i<600;i++){
    const r=(k:number)=>{const v=Math.sin(i*12.9898+k*78.233)*43758.5453;return v-Math.floor(v)}
    const delta=vec3(r(0)*16-8,r(1)*8-3,r(2)*10+.05),turn=r(3)*2*Math.PI,up=r(4)*2-1,flat=Math.sqrt(1-up*up),normal=vec3(Math.cos(turn)*flat,up,Math.sin(turn)*flat)
    const wide=float(.5+r(5)*3.5),tall=float(.5+r(6)*.5),parts=float(1+Math.floor(r(7)*4)),way=lampWay(delta,tall,behind(parts))
    if(valueOf(facesWindow(delta,normal,way,wide))[0])continue
    out++
    assert.ok(valueOf(seen(delta,normal,wide,tall))[0]+valueOf(thrown(delta,normal,way,wide,tall,parts))[0]<1e-9,'surface '+i)
  }
  assert.ok(out>100&&out<400,`${out} of 600`)
  // The road before a tram sees its windows.
  const road=vec3(0,1.7,3)
  assert.ok(valueOf(facesWindow(road,vec3(0,1,0),lampWay(road,float(.6),float(4)),float(2)))[0])
})

/** The patch on the ground `out` metres before a window, `u` metres to the side of its middle. */
function patch(u:number,out:number,[wide,tall,middle,parts]:readonly [number,number,number,number]){
  const delta=vec3(-u,middle,out)
  return valueOf(thrown(delta,vec3(0,1,0),lampWay(delta,float(tall),behind(float(parts))),float(wide),float(tall),float(parts)))[0]
}
test('a door throws a patch with an edge, and windows throw panes with dark posts in between',()=>{
  const door=[.65,.925,.925,1] as const,windows=[2.25,.6,1.4,3] as const
  assert.ok(patch(0,.5,door)>8*patch(.95,.5,door),'the edge beside a door')
  assert.ok(patch(0,.5,door)>3*patch(0,3,door)&&patch(0,3,door)>0,'it fades within a few metres')
  assert.ok(patch(0,.3,windows)<.01,'the wall below a window keeps the ground beside the tram dark')
  assert.ok(patch(0,1.2,windows)>2*patch(.98,1.2,windows),'a post')
  assert.ok(patch(1.1,3,door)>.3*patch(0,3,door)&&patch(1.1,.5,door)<.01,'the patch of a door widens')
  const contrast=(out:number)=>patch(0,out,windows)/patch(.75*(1+out/4),out,windows)
  assert.ok(contrast(1)>contrast(4),'further away the posts blur')
})

test('somebody in the light throws a shadow away from the tram and none towards it',()=>{
  const way=vec3(0,2,3)
  const share=(x:number,z:number,high=1.74)=>valueOf(left(way,vec3(x,0,z),float(high),float(.2)))[0]
  assert.ok(share(0,.6)<.05)
  assert.equal(share(0,-.6),1)
  assert.equal(share(1,.6),1)
  assert.ok(share(0,1.4,.6)>.95,'the light passes above a low bin')
})

test('bins and masts are found once around the eye, and thin signs and benches are left out',()=>{
  const props=[['bin',3,0,4,0,1],['sign',4,0,4,0,1],['light',30,0,0,0,1],['seat',5,0,5,0,1],['bin',90,0,4,0,1]] as const
  const solids=new Solids({tiles:new Map([['0_0',{props}]]),move:()=>true})
  assert.deepEqual([...solids.within({x:2,z:2},40)].map(({x,high})=>[x,high]),[[3,.95],[30,undefined]])
})

test('a tram lights both sides, and the patch before an open door grows',()=>{
  const {lengths,centres}=interior('x54'),root=new Group()
  root.position.set(40,3,-20)
  root.rotation.y=.6
  const sections=lengths.map((length,i)=>{
    const group=new Group()
    group.position.z=centres[i]
    root.add(group)
    return {group,length}
  })
  const lit=(state:{doors:number;doorSide:number;flip?:boolean})=>{
    const list:Lamp[]=[]
    saloonLight(list,{stock:'x54',halfWidth:1.22,sections},state,1)
    return list.map(([x,y,z,,watt,,,,turn=0,pane])=>{
      const p=root.worldToLocal(root.position.clone().set(x,y,z)),way=turn-WINDOW-MOVING-.6
      return {side:Math.sign(p.x),facing:Math.sin(way),z:p.z,low:p.y-pane![1],wide:pane![0]*2,face:watt*pane![2]}
    })
  }
  const shut=lit({doors:0,doorSide:1}),open=lit({doors:1,doorSide:1}),ajar=lit({doors:.5,doorSide:1}),turned=lit({doors:1,doorSide:1,flip:true})
  for(const {side,facing} of shut)assert.ok(Math.abs(facing-side)<1e-6,'each window faces away from the tram')
  const doors=(list:typeof shut,side:number)=>list.filter(p=>p.side===side&&p.wide<2&&p.low<1.1)
  assert.equal(doors(open,1).length,interior('x54').doors.filter(d=>d.side===1).length)
  for(const [i,door] of doors(open,1).entries())assert.ok(door.face>doors(ajar,1)[i].face&&doors(ajar,1)[i].low>door.low)
  const other=(list:typeof shut)=>list.filter(p=>p.side<0)
  assert.deepEqual(other(open),other(shut),'the doors on the other side stay shut')
  assert.ok(other(turned).length>other(shut).length)
  assert.ok(shut.length<=2*lengths.length,'while all doors are shut each side of a car is one row of windows')
  // The cab, the joints and the walls beside the doors stay dark.
  const half=lengths.reduce((sum,n)=>sum+n,0)/2
  for(const {z,wide,low} of open)if(low>.5){
    assert.ok(Math.abs(z)+wide/2<half-1.8)
    for(const [i,centre] of centres.entries())if(i)assert.ok(Math.abs(z-(centre-lengths[i]/2))>=wide/2+.25)
  }
})

test('a pane behind a house is hidden, and one beside its edge is not',()=>{
  // One over the metres that the last picture shows there: a wall 20 m away, left of `edge` texels, and a house 80 m away beside it.
  const hidden=(away:number,edge:number)=>valueOf(hiddenIn(shift=>select(shift.x.lessThan(edge),1/20,1/80),float(away)))[0]===1
  assert.equal(hidden(80,10),true,'the wall covers it and all around it')
  assert.equal(hidden(80,1),false,'its house already shows close by')
  assert.equal(hidden(20,10),false,'a pane in the wall itself')
  assert.equal(hidden(20.9,10),false,'a pane a little deeper than the wall, as the depth is not exact')
  assert.equal(hidden(80,-10),false,'nothing stands before it')
})
