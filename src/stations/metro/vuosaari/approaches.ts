import type {Approach,Pad} from '../../parts/access/approach.js'

// Street decks follow the mapped footways. Their far ends meet the packed
// ground, whose levels were sampled beside each path. Across Vuosaari's west
// end the station axes lean about 3 degrees, so far points are already skewed.
const sett=0xaaa299,slabs=0xb4b1a8

export interface Surroundings extends Approach {
  // Mapped roofs on posts. The packed city draws them as solid sheds.
  canopies:readonly (Pad&{base:number})[]
  replaces:readonly string[]
}

export function surroundings(id:string,west:number,east:number):Surroundings{
  if(id==='1000115')return {
    pads:[
      {l:-40.1,r:-31.15,back:-9.2,front:5.8,y:west,rails:false,skirt:{north:west-1,south:west-1,west:west-1},color:sett},
      {l:162.4,r:171.4,back:10.15,front:26.1,y:east,rails:false,skirt:{south:east-1,west:east-1,east:east-1},color:sett},
    ],
    // A short ramp brings the square down to the packed path.
    ways:[{points:[[167,east,26.1],[167,east-.3,29.6]],half:4,rails:false,color:sett}],
    canopies:[{l:-46,r:-43,back:-29,front:-4,y:west+2.4,base:west-.4},{l:-48,r:-29,back:12,front:15,y:west+2.5,base:west-.3}],
    replaces:['bw239050576','bw485832229'],
  }
  if(id==='1000116')return {
    // The square covers the tunnel between Karavaanisilta and the drop-off street.
    pads:[
      {l:-46,r:-30.4,back:-11,front:12.2,y:west,skirt:{north:-2.6,south:-2.6},color:slabs},
      {l:-30.4,r:4,back:4,front:12.2,y:west,skirt:{south:-2.6},color:slabs},
      {l:-30.4,r:4,back:-11,front:-7.1,y:west,skirt:{north:-2.6},color:slabs},
      {l:3,r:4,back:-7.1,front:4,y:west,color:slabs},
      {l:162.65,r:167.4,back:-3.5,front:3.5,y:east,rails:'screen',color:slabs},
    ],
    ways:[
      // Footbridges 23278958 and 34843852 over Vuoraitti.
      {points:[[-39,west,-11],[-39,4.1,-28]],half:1.8,color:slabs},
      {points:[[2.2,west,-11],[1.4,4.7,-18],[1,4.12,-27.5]],half:1.7,color:slabs},
      // Paths 23278963 and 34843851 to the bus stops.
      {points:[[-38.5,west,12.2],[-37,4.6,20.5]],half:2.4,rails:false,color:slabs},
      {points:[[2,west,12.2],[2,4.42,19.5]],half:1.9,rails:false,color:slabs},
      // Matkailijansilta, way 34843863.
      {points:[[165,5.42,-28.5],[166,5.9,-22],[169.3,east,-3.5],[169.3,east,3.5],[171,6.25,12],[172,5.75,18.5]],half:1.9,piers:-2.2,color:sett},
    ],
    joins:[{l:-30.4,r:3,back:-7.1,front:4},{l:162,r:162.8,back:-6,front:6}],
    canopies:[{l:-31,r:-8,back:12.6,front:17,y:west+2.4,base:west-.6}],
    replaces:['bw621758868'],
  }
  return {
    pads:[
      {l:-.2,r:16.55,back:-3.5,front:3.5,y:west,rails:'screen',color:sett},
      {l:180.05,r:188,back:-14,front:4,y:east,color:sett},
      {l:180.05,r:184,back:4,front:13.4,y:east,color:sett},
      // B opens at street level beside the lift and the long stair.
      {l:155.2,r:164.4,back:-18.6,front:-10.1,y:-1.8,rails:false,skirt:{north:-3,west:-3,east:-3},color:sett},
    ],
    ways:[
      // Ulappasilta, way 110982526 north of C and 23278248 south of it.
      {points:[[-9.8,2.98,-46.9],[-4.7,5.75,-13],[-2.2,west,-3.5],[-2.2,west,3.5],[1.1,5.35,21],[3.9,4.15,36],[6.9,2.85,55.6]],half:2.6,piers:-3.4,color:sett},
      // Footway 110449396 beside the bridge to Kallahti.
      {points:[[188.8,east,-6],[189,east,2],[191.7,6,9],[199,4.4,34],[203.8,3.98,45.6]],half:1.8,piers:-3.2,color:sett},
      // Steps 95032070 from the stops on Vuotie.
      {points:[[180.05,east,12.1],[164.2,-1.98,12.1]],half:1.2,steps:true},
    ],
    // The halls close their own side. B's long stair arrives beside A.
    joins:[{l:16.4,r:17.4,back:-6,front:6},{l:179,r:180.2,back:-11.6,front:6},{l:178,r:180.2,back:-13.9,front:-11.6}],
    canopies:[],
    replaces:['bw95094232'],
  }
}
