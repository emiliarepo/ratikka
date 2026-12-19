import type {Batch} from '../../tram/geometry.js'

const sides=[-1,1]
const rubber=0x171b21, charcoal=0x353942, chrome=0xb7bdbe, metal=0x565960

export function bogies({rod,box}:Batch,bogie:number,halfBase:number,near:boolean){
  for(const side of sides){
    for(const a of [-bogie,bogie]){
      box(charcoal,side*1.05,.51,a,.235,.268,3.14)
      for(const wheel of [a-halfBase,a+halfBase]){
        const hub=(x0:number,x1:number,r:number,c:number,n=12)=>
          rod(c,[side*x0,.425,wheel],[side*x1,.425,wheel],r,'paint',n)
        hub(.694,.83,.425,rubber,near?20:12)
        if(!near)continue
        hub(0,.691,.113,metal)
        hub(.83,.849,.341,metal)
        hub(.849,.863,.295,charcoal)
        hub(.858,1.166,.152,metal)
        hub(1.166,1.238,.11,rubber)
        hub(1.238,1.248,.064,chrome)
        box(metal,side*1.201,.685,wheel,.217,.13,.442)
      }
      if(near){
        box(0x363944,side*1.25,.319,a,.11,.14,1.438)
        box(0x72695e,side*1.326,.297,a,.046,.09,.763)
        for(const z of [a-.52,a+.52])for(let n=0;n<4;n++)
          rod(metal,[side*1.14,.42+n*.063,z],[side*1.14,.456+n*.063,z],.125)
      }
    }
  }
}

export function coupler({rod,box}:Batch,z:number,d:number,near:boolean){
  box(charcoal,0,.772,z-d*.427,.308,.245,.746)
  box(0x484548,0,.815,z-d*.121,.425,.32,.121)
  rod(metal,[.116,.8,z],[.116,.8,z-d*.071],.069)
  if(!near)return
  rod(rubber,[-.195,.94,z-d*.11],[.195,.94,z-d*.11],.066)
  rod(rubber,[-.071,.763,z-d*.06],[-.071,.763,z-d*.074],.082)
  for(let n=0;n<4;n++){
    const x=(n%2?1:-1)*.177,y=n<2?.692:.933
    rod(chrome,[x,y,z-d*.059],[x,y,z-d*.044],.013)
  }
  for(const s of sides){
    rod(rubber,[s*.29,.54,z-d*.212],[s*.333,.83,z-d*.54],.035)
    rod(rubber,[s*.29,.54,z-d*.212],[s*.125,.71,z-d*.065],.035)
  }
}
