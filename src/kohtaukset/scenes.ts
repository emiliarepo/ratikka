import {ampari} from './ampari.js'
import {avanto} from './avanto.js'
import {lumiukko} from './lumiukko.js'
import {vali} from './vali.js'
import type {Scene} from './staging.js'

/** Every scene, with a place, a season and an ending of its own. */
export const scenes:readonly Scene[]=[vali,lumiukko,avanto,ampari]
