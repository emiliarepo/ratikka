import test from 'node:test'
import assert from 'node:assert/strict'
import {paintedWalls} from '../web/town/buildings/index.js'
import {BOARD,shopsInFrontOf} from '../web/town/buildings/solid/fronts.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
/** A house of 80 by 12 m on a slope, in centimetres, with `cellar` metres of it below the street. */
function house(cellar:number){
  const X=4000,Z=600,TOP=1700
  const tri=new Int16Array([
    ...quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z]),...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
    ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
    ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
  return {id:'shops',kind:'functional',seed:7,floors:5,year:1935,base:-cellar,top:17-cellar,mesh:true,facade:null,tri}
}
/** The windows of the street wall, which runs along x with its face to +z. */
const windows=(cellar:number,fronts?:unknown)=>paintedWalls(house(cellar),0,0,fronts)!.walls.filter(w=>w.dx>.9).flatMap(w=>
  w.openings.filter(o=>!o.door).map(({left,right,bottom,top})=>({left:w.at(left,0).x,right:w.at(right,0).x,bottom,top})))
const row=(x:number,width:number)=>[{wall:[-40,6,40,6],shops:[{x:x+40,y:0,width}],doors:[]}]

test('no window sticks out from behind a shop, on the lowest floor or above cellars, on a wall of any length',()=>{
  for(const cellar of [0,1.2,3.4,6.8]){
    const all=windows(cellar)
    assert.ok(all.length>60)
    for(let x=-30;x<=30;x+=1.7)for(const width of [2.4,4.6]){
      const l=x-width/2,r=x+width/2,meets=(o:typeof all[number])=>o.right>l+.05&&o.left<r-.05&&o.bottom<BOARD-.15&&o.top>.15
      const left=windows(cellar,row(x,width))
      for(const o of left.filter(meets))assert.ok(o.left>l-.05&&o.right<r+.05&&o.top<BOARD+.1,`${JSON.stringify(o)} beside the shop at ${x}`)
      const far=(o:typeof all[number])=>o.left>r+.3||o.right<l-.3||o.bottom>BOARD+1
      assert.equal(left.filter(far).length,all.filter(far).length,'the others stay')
      const upstairs=(o:typeof all[number])=>o.top>BOARD+1.4
      assert.equal(left.filter(upstairs).length,all.filter(upstairs).length,'a window upstairs starts above the shop')
    }
  }
})

test('a shop of another wall, or one that hides a window as a whole, does not cut it',()=>{
  const at=(x0:number,x1:number,z=6,top=5)=>shopsInFrontOf([{wall:[0,6,20,6],shops:[{x:10,y:2,width:4}],doors:[]}],[x0,z],[x1,z],3,top)
  assert.equal(at(8.5,11.5),undefined)
  assert.equal(at(8.5,11.5,6,6),2+BOARD,'its head looks out over the board')
  assert.equal(at(7,9),2+BOARD)
  assert.equal(at(11,13),2+BOARD)
  assert.equal(at(13,15),undefined)
  assert.equal(at(7,9,4.5),undefined,'a wall set back behind it')
  assert.equal(at(9,7),undefined,'the back of the house')
})
