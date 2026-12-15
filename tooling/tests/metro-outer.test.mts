import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readMetro} from '../web/metro/data.js'
import {signs} from '../web/metro/stations/finishes.js'

const path=process.env.METRO_FILE??'web/city/metro.rc'
const packed={skip:!existsSync(path)}
const pack=()=>readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))

test('each hall displays the loaded line in order and both endpoints',packed,t=>{
  const labels:string[]=[]
  const context={fillText:(name:string)=>labels.push(name),fillRect(){},beginPath(){},arc(){},fill(){},ellipse(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const {stations}=pack()
  for(const line of [stations,stations.filter(s=>s.id>='1000102'&&s.id<='1000104')]){
    for(const station of line){
      labels.length=0
      signs(station,line).map.dispose()
      assert.deepEqual(labels.slice(labels.indexOf('Metro')+1),line.map(s=>s.fi))
      assert.ok(labels.includes('Itään  ·  '+line.at(-1)!.fi))
      assert.ok(labels.includes('Länteen  ·  '+line[0].fi))
    }
  }
})
