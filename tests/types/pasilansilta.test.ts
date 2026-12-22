import {createPasilansilta} from '../../src/pasilansilta/index.js'
import type {DeckUniforms} from '../../src/bridges/finish.js'
import type {Ground} from '../../src/core/spatial.js'
import type {Object3D} from 'three'

declare const data:unknown, ground:Ground, scene:Object3D, u:DeckUniforms
const bridge=createPasilansilta(data,{u})
if(bridge){
  ground.pasila=bridge
  scene.add(bridge.group)
  bridge.surface(-700,-3133,32)
  bridge.update(.2)
  bridge.dispose()
}
