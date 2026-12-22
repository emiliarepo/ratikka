import assert from 'node:assert/strict'
import {test} from 'node:test'
import {appearance,isAppearance} from '../web/ui/appearance.js'
import {mapPalette} from '../web/ui/map/palette.js'

test('only stored theme choices are valid',()=>{
  assert.deepEqual(['system','light','dark',null,7,true,{},'night','DARK'].filter(isAppearance),['system','light','dark'])
})

test('device preference changes redraw once and respect a manual override',()=>{
  const changes=new Set<()=>void>()
  const device={
    matches:true,
    addEventListener(_type:'change',listener:()=>void){changes.add(listener)},
    removeEventListener(_type:'change',listener:()=>void){changes.delete(listener)}
  }
  function change(dark:boolean){
    device.matches=dark
    for(const apply of changes)apply()
  }
  const history:string[]=[]
  const theme=appearance('system',device,value=>history.push(value))
  change(false)
  theme.set('light')
  change(true)
  assert.deepEqual(history,['dark','light'])
  theme.set('system')
  theme.set('dark')
  change(false)
  theme.set('system')
  theme.dispose()
  change(true)
  assert.deepEqual(history,['dark','light','dark','light'])
  assert.equal(changes.size,0)
})

test('route labels remain legible on both maps including weekend and regional services',()=>{
  function luminance(hex:string){
    return [.2126,.7152,.0722].reduce((sum,weight,i)=>{
      const channel=parseInt(hex.slice(1+i*2,3+i*2),16)/255
      return sum+weight*(channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4)
    },0)
  }
  const ink=mapPalette('dark')
  assert.equal(mapPalette(undefined),mapPalette('light'))
  for(const name of ['light','dark']){
    const palette=mapPalette(name)
    const paper=luminance(palette.paper)+.05
    const text=luminance(palette.ink)+.05
    assert.ok(Math.max(paper/text,text/paper)>7)
    for(const line of ['1','1T','2','3','4','5','5T','6','7','8','9','10','11','12','13','15','?']){
      const lineInk=luminance(palette.route(line))+.05
      assert.ok(Math.max(lineInk/paper,paper/lineInk)>3,line)
    }
  }
  assert.equal(ink.route('1T'),ink.route('1'))
  assert.equal(ink.route('5T'),ink.route('5'))
})
