import type {Batch,Point} from '../stations/frame.js'

const pearl=0xf6f2ec
export function domeCanopy(solid:Batch,length:number,high:boolean){
  const pitch=length/27,n=high?28:16
  const rim=[
    [.035,.96,.78],[.32,.914,.68],[.62,.765,.52],[.87,.508,.42],[1.04,.185,.36],
    [1.052,.07,.45],[1.046,0,.84],[.989,0,.99],[.965,.017,1.58],
    [.95,.055,1.36],[.91,.197,.949],[.72,.46,.85],[.39,.68,.76],[.035,.74,.72],
  ]
  const box=solid.box.bind(solid)
  for(const z of [-5.32,-1.89,1.89,5.32]){
    const inner=Math.abs(z)<3
    for(const k of [-1,1]){
      box(length/2,6.536,z+k*.54,length,.068,.084,0x939392)
      box(length/2,6.46,z+k*.54,length,.084,.025,0x646263)
    }
    for(let i=0;i<27;i++){
      const x=(i+.5)*pitch
      const speaker=[3,10,16,23].includes(i),y=inner?5.18:5.09
      box(x,y+.91,z,.084,6.537-y-.91,.084,0x938f86)
      box(x,6.48,z,.048,.045,1.25,0xbbbaba)
      const vertex=(j:number,k:number):Point=>{
        const angle=j*Math.PI*2/n,[r,h]=rim[k]
        return [x+1.42*r*Math.cos(angle),y+h,z+1.42*r*Math.sin(angle)]
      }
      for(let j=0;j<n;j++){
        for(let k=0;k<rim.length-1;k++){
          const a=rim[k][2],b=rim[k+1][2],shade=k<6?.9+.16*Math.cos(j*2*Math.PI/n):1
          solid.quad(vertex(j,k),vertex(j+1,k),vertex(j+1,k+1),vertex(j,k+1),
            speaker&&k===12?0x636468:pearl,[a*shade,a*shade,b*shade,b*shade])
        }
      }
      box(x,y+.645,z,.105,.32,.105,0x939595)
    }
  }
}

export function marker(solid:Batch,x:number){
  type Ring=[y:number,across:number,forward:number,width:number,depth:number]
  function carve(rows:Ring[],colour=pearl,n=12){
    function p([y,u,v,w,d]:Ring,i:number):Point{
      const a=i*Math.PI*2/n,l=u+Math.cos(a)*w,r=v+Math.sin(a)*d
      return [x-r*.94+l*.34,y,r*.34+l*.94]
    }
    for(let i=0;i<n;i++)for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j]
      const tilt=(a[3]-b[3])/(.04+Math.abs(a[0]-b[0]))
      const v=.72+.27*Math.sin(i*Math.PI*2/n+.25)+.17*Math.min(1,Math.max(-2,tilt))
      solid.quad(p(a,i),p(a,i+1),p(b,i+1),p(b,i),colour,[v*.83,v*.83,v,v])
    }
  }
  for(const k of [-1,1]){
    const u=k*.24,v=.07*k
    carve([[0,u,v+.1,.179,.31],[.096,u,v+.1,.179,.31],[.22,u,v,.159,.18],
      [.32,u,v,.139,.15],[.75,u,v,.148,.137],[1.33,k*.15,0,.162,.148]])
  }
  carve([[1.03,0,0,.52,.362],[1.095,0,0,.55,.368],[1.54,.034,0,.365,.249],
    [1.86,.02,0,.326,.208],[2.242,-.025,0,.478,.248],[2.355,-.03,0,.39,.158],
    [2.414,0,0,.145,.154],[2.61,0,0,.137,.134]],pearl,16)
  carve([[2.438,0,.118,0,0],[2.476,0,.122,.129,.15],[2.66,-.018,.063,.291,.312],
    [2.873,-.029,.025,.334,.343],[3.046,-.057,0,.297,.3],[3.18,-.075,-.025,.18,.198],
    [3.234,-.07,-.04,0,0]],0xfffcf8,18)
  for(const k of [-1,1]){
    carve([[2.736,.116*k,.344,.038,.023],[2.756,.116*k,.344,.069,.032],
      [2.786,.115*k,.336,.073,.018]],0xb1b1af,8)
    carve([[2.657,.303*k,-.028,.017,.024],[2.733,.314*k,-.024,.047,.061],
      [2.832,.286*k,-.039,.028,.044]])
  }
  carve([[2.633,0,.369,.042,.022],[2.666,0,.394,.052,.044],[2.786,0,.344,.014,.028]])
  carve([[2.563,0,.34,.036,.018],[2.58,0,.338,.071,.022],[2.6,0,.331,.059,.012]],0xd0cec9)
  carve([[2.808,-.02,-.068,.339,.298],[2.963,-.051,-.052,.355,.339],
    [3.154,-.065,-.044,.264,.284],[3.255,-.07,-.04,.111,.139],[3.285,-.062,-.06,0,0]],0xdad7d0,16)
  carve([[2.332,-.32,0,.08,.063],[2.23,-.431,.022,.132,.138],[1.803,-.689,.139,.127,.121],
    [1.525,-.352,.216,.075,.091],[1.522,-.147,.248,.082,.043],[1.458,-.151,.238,0,0]])
  carve([[2.315,.264,.031,.072,.089],[2.214,.38,.037,.151,.137],[2.048,.625,.135,.131,.132],
    [2.127,.661,.174,.134,.135],[2.614,.711,.305,.078,.073]])
  const glaze=[0x3882d9,0x00b490,0xfee11e,0xe8522b,0x6a489d]
  for(let i=0;i<4;i++){
    const y=2.57+i*.051
    carve([[y,.706,.31,.126,.069],[y+.051,.706,.31,.132,.069]],glaze[i],8)
  }
  for(let i=0;i<5;i++){
    const u=.705+.059*(i-2),t=i===0?-.134:(i-2)*.018,h=2.963-.023*(i-2)**2
    carve([[2.733,u,.31,.034,.048],[h-.025,u+t,.36,.027,.03],[h,u+t,.36,0,0]],glaze[i],8)
  }
}
