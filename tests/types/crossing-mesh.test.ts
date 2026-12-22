import type {Object3D} from 'three'
import {otherBridges} from '../../src/decks/index.js'
import {kansiWires,addKansi} from '../../src/kansi/index.js'
import type {LinePose} from '../../src/view/mesh.js'
import type {DeckUniforms} from '../../src/bridges/finish.js'

declare const data:unknown, root:Object3D, pose:LinePose, u:DeckUniforms
const decks=otherBridges(data,{u})
root.add(decks.root)
addKansi(decks.root,data)
decks.update(pose)
decks.root.userData.dispose()

const wires=kansiWires(data)
const covered:boolean=wires.covered(pose)
const contactHeight:number=wires.contactHeight(pose)
