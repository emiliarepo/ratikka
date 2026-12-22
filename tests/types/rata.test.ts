import type {Object3D} from 'three'
import type {Ground} from '../../src/core/spatial.js'
import {createRata} from '../../src/rata/index.js'

declare const paths:unknown, ground:Ground, scene:Object3D
const railway=createRata(paths,true)
if(railway){
  ground.rata=railway
  scene.add(railway.group)
  railway.update(null,{x:-422,z:-1319})
  railway.dispose()
}
