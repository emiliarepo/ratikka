import {createPiers} from '../../src/town/water/piers/index.js'
import type {Ground} from '../../src/town/ground/spatial.js'
import type {Object3D} from 'three'

declare const data:unknown, ground:Ground, layer:Object3D
const piers=createPiers(data)
ground.piers=piers
layer.add(piers.group)
piers.surface(1880,-600,1.5)
piers.update({season:'winter',night:.7})
piers.dispose()
