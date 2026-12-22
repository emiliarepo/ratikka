import type {Object3D} from 'three'
import {otherBridges} from '../../src/town/bridges/raised/index.js'
import {kansiWires,addKansi} from '../../src/town/ground/decks/index.js'
import type {LinePose} from '../../src/render/mesh.js'
import type {DeckUniforms} from '../../src/town/bridges/finish.js'

declare const data:unknown, root:Object3D, pose:LinePose, u:DeckUniforms
const decks=otherBridges(data,{u})
root.add(decks.root)
addKansi(decks.root,data)
decks.update(pose)
decks.root.userData.dispose()

const wires=kansiWires(data)
const covered:boolean=wires.covered(pose)
const contactHeight:number=wires.contactHeight(pose)
