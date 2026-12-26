import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {finite,list,record} from '../web/core/rc.js'
import {farView} from '../web/scene/far-view.js'

/** The far view of a city in a folder, with the ground of the whole region. */
export async function openFarView(dir:string){
  const meta:unknown=JSON.parse(await readFile(join(dir,'city.json'),'utf8'))
  assert.ok(record(meta)&&list(meta.bounds)&&meta.bounds.length===4&&meta.bounds.every(finite))
  const [a,b,c,d]=meta.bounds,bounds=[a,b,c,d] as const,extras=list(meta.extras)?meta.extras.map(String):[]
  const view=farView({bounds,extras},readRC(dir,'horizon'),async name=>Uint8Array.from(await readFile(join(dir,name))).buffer,32)
  view.land.want((a+c)/2,(b+d)/2,Infinity)
  await view.land.ready()
  return {...view,meta,bounds}
}
