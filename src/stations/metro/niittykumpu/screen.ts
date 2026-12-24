import {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {banks,platform,roof} from './access.js'

/** The glazed screen where the first escalators leave the island. */
export function islandScreen(group:Group,glass:Batch,sign:(at:Point,yaw:number,width:number)=>void){
  const first=banks[0]
  // The island shell supplies the floor and meadow panels behind the screen.
  const screen=new Group(),posts=new Batch(p=>p)
  const [u,v]=first.at(-1.35)
  screen.position.set(u,platform,v)
  screen.rotation.y=first.yaw
  for(const side of [-1,1]){
    posts.box(.82,0,side*2.85,1.22,6.1,.2,0xd7cbbd)
    posts.box(0,0,side*2.88,.5,6.1,.34,0xd7cbbd)
    posts.box(-.28,0,side*2.69,.13,2.7,.14,0x3e474f)
  }
  posts.box(0,2.7,0,.4,.8,5.55,0x383c46)
  for(const z of [-2.7,-1.35,0,1.35,2.7])posts.box(0,3.5,z,.12,2.6,.06,0x3e474f)
  posts.box(1.35,roof,0,.1,6.1-roof,5.6,0xb7bdbe)
  posts.box(.8,6.1,0,1.1,.18,5.72,0xd7cbbd)
  posts.box(0,6.1,0,.5,.18,6.1,0xd7cbbd)
  const [sx,sz]=first.at(-1.58)
  sign([sx,platform+3.1,sz],first.yaw-Math.PI/2,5.5)
  const screenPane=(w:number,h:number):Point=>{
    const [x,z]=first.at(-1.35,w)
    return [x,platform+h,z]
  }
  glass.quad(screenPane(-2.7,3.5),screenPane(2.7,3.5),screenPane(2.7,6.1),screenPane(-2.7,6.1),
    0x97b1bc,[.58,.74,1.16,1.02])
  group.add(screen)
  const release=posts.finish(screen)
  return release
}
