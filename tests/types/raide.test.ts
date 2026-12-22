import {createRaide} from '../../src/town/landmarks/central-tracks/index.js'
import type {Object3D} from 'three'

declare const data:unknown, yard:Object3D, train:{group:Object3D}
const boards=createRaide(data,[{pad:{track:2},sm5:train}])
yard.add(boards.group)
boards.update({hour:14,night:.75})
const supportRadius:number=boards.posts[0][2]
boards.dispose()
