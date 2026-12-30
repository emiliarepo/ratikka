import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {float,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {away,seen} from '../web/render/gpu/panes.js'
import {MOVING,WINDOW} from '../web/render/gpu/lamplight.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {saloonLight} from '../web/scene/saloon-light.js'
import {interior} from '../web/vehicles/stock.js'

type P=readonly [number,number,number]
const share=(delta:P,normal:P,turn:number,wide:number,tall:number)=>valueOf(seen(vec3(...delta),vec3(...normal),float(turn),float(wide),float(tall)))[0]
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
  const gap=(x:number,z:number)=>valueOf(away(vec3(x,0,z),float(0),float(4)))[0]
  assert.ok(Math.abs(gap(3,-2)-4)<1e-6)
  assert.ok(Math.abs(gap(7,-4)-25)<1e-6)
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
  const shut=lit({doors:0,doorSide:1}),open=lit({doors:1,doorSide:1}),half=lit({doors:.5,doorSide:1}),turned=lit({doors:1,doorSide:1,flip:true})
  for(const {side,facing} of shut)assert.ok(Math.abs(facing-side)<1e-6,'each window faces away from the tram')
  const doors=(list:typeof shut,side:number)=>list.filter(p=>p.side===side&&p.low<.5)
  assert.equal(doors(open,1).length,interior('x54').doors.filter(d=>d.side===1).length)
  for(const [i,door] of doors(open,1).entries()){
    assert.ok(door.face>doors(half,1)[i].face&&doors(half,1)[i].face>doors(shut,1)[i].face)
    assert.ok(door.wide<2)
  }
  assert.deepEqual(doors(open,-1),doors(shut,-1),'the doors on the other side stay shut')
  assert.ok(doors(turned,-1)[0].face>doors(turned,1)[0].face)
})
