/** Choose the same vertices for all six shapes. Keep bones and cloth
 * coordinates attached to the original points, including after a collapse. */
import {MeshoptSimplifier} from 'meshoptimizer'
import {readFileSync} from 'node:fs'

await MeshoptSimplifier.ready
// Leave room on the ordinary close page for glasses, bags and hats.
const limits:Record<string,number>={head:3650,neck:280,hair:940,beanie:500,sweater:2430,facing:630,trousers:1280,hands:980,shoes:1100,scarf:660}
interface Part {name:string;positions:number[];indices:number[];shape:number[];locks:number[]}
const result:Record<string,number[]>={}
for(const {name,positions,indices,locks,shape} of JSON.parse(readFileSync(0,'utf8')) as Part[]){
  const limit=limits[name]
  if(!limit)continue
  const [faces]=MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(indices),new Float32Array(positions),3,
    new Float32Array(shape),6,[.002,.002,.002,.002,.002,.002],new Uint8Array(locks),limit*3,1,['Regularize'])
  result[name]=Array.from(faces)
}
process.stdout.write(JSON.stringify(result))
