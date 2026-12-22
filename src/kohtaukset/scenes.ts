import {ampari} from './ampari.js'
import {avanto} from './avanto.js'
import {kanootti} from './kanootti.js'
import {kokko} from './kokko.js'
import {lakitus} from './lakitus.js'
import {leikkuri} from './leikkuri.js'
import {lokki} from './lokki.js'
import {lumiukko} from './lumiukko.js'
import {marja} from './marja.js'
import {rasti} from './rasti.js'
import {tango} from './tango.js'
import {tuomarit} from './tuomarit.js'
import {vali} from './vali.js'
import type {Scene} from './staging.js'

/** Every scene, with a place, a season and an ending of its own. */
export const scenes:readonly Scene[]=[vali,lumiukko,avanto,ampari,tuomarit,leikkuri,lokki,kokko,tango,kanootti,rasti,lakitus,marja]
