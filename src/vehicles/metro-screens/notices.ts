import {CanvasTexture,SRGBColorSpace,Texture} from 'three'

/* What hangs on the coving over the doors of a Metro train on Ultra, and the front page of a newspaper that somebody left. */

const SIZE=2048
type Region=readonly [number,number,number,number]
const region=(x:number,y:number,w:number,h:number):Region=>[x/SIZE,1-(y+h)/SIZE,(x+w)/SIZE,1-y/SIZE]
export const HELP=region(0,0,2048,470),LINES=region(0,480,2048,470),NEWS=region(0,1000,620,868)
const west=['Kivenlahti','Espoonlahti','Soukka','Kaitaa','Finnoo','Matinkylä','Niittykumpu','Urheilupuisto','Tapiola','Aalto-yliopisto','Keilaniemi','Koivusaari','Lauttasaari','Ruoholahti','Kamppi',
  'Rautatientori','Helsingin yliopisto','Hakaniemi','Sörnäinen','Kalasatama','Kulosaari','Herttoniemi','Siilitie','Itäkeskus']
const branches=[['Puotila','Rastila','Vuosaari'],['Myllypuro','Kontula','Mellunmäki']]
const lot=(n:number)=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1

function help(c:CanvasRenderingContext2D){
  c.fillStyle='#17439c';c.fillRect(0,0,SIZE,470)
  for(const [i,[head,...rows]] of [['Hätätilanteessa','I en nödsituation','In an emergency'],['Ota yhteys kuljettajaan','Kontakta föraren','Contact the driver'],['Poistu ohjeiden mukaan','Lämna tåget enligt anvisning','Leave as instructed'],['Hätänumero','Nödnummer','Emergency number']].entries()){
    const x=40+i*410
    c.fillStyle='#eef1f3';c.beginPath();c.roundRect(x,50,380,370,34);c.fill()
    c.fillStyle='#17439c';c.font='bold 30px Arial';c.fillText(head,x+26,104,330)
    c.font='26px Arial'
    for(const [k,text] of rows.entries())c.fillText(text,x+26,142+k*34,330)
    c.fillStyle='#d3232c';c.beginPath();c.roundRect(x+26,220,96,96,14);c.fill()
    c.fillStyle='#fff';c.font='bold 40px Arial';c.textAlign='center'
    c.fillText(['!','☎','↗','112'][i],x+74,283,88);c.textAlign='left'
    c.fillStyle='#6b7686'
    for(let k=0;k<7;k++)c.fillRect(x+(k<3?142:26),232+k*25,(k<3?200:320)*(.7+.3*lot(i*9+k)),6)
  }
  c.fillStyle='#fff';c.font='bold 76px Arial';c.fillText('112',1720,150)
  c.beginPath();c.roundRect(1710,250,290,110,30);c.fill()
  c.fillStyle='#111';c.font='bold 74px Arial';c.fillText('METRO',1728,332,254)
}
function lines(c:CanvasRenderingContext2D){
  c.fillStyle='#d8402b';c.fillRect(0,480,SIZE,470)
  c.fillStyle='#f3f2ee';c.beginPath();c.roundRect(26,506,SIZE-52,418,26);c.fill()
  const y=812,at=(i:number)=>90+i*70
  c.strokeStyle='#e8551f';c.lineWidth=15;c.lineJoin='round'
  c.beginPath();c.moveTo(at(0),y);c.lineTo(at(23),y);c.lineTo(at(23)+50,y-38);c.lineTo(at(27),y-38);c.moveTo(at(23),y);c.lineTo(at(23)+50,y+38);c.lineTo(at(27),y+38);c.stroke()
  const stop=(x:number,y:number,name:string)=>{
    c.fillStyle='#fff';c.strokeStyle='#33302e';c.lineWidth=5;c.beginPath();c.arc(x,y,10,0,7);c.fill();c.stroke()
    c.save();c.translate(x+4,y-24);c.rotate(-.86);c.fillStyle='#22262b';c.font='bold 27px Arial';c.fillText(name,0,0,250);c.restore()
  }
  for(const [i,name] of west.entries())stop(at(i),y,name)
  for(const [j,names] of branches.entries())for(const [i,name] of names.entries())stop(at(25+i),y+(j?38:-38),j?'':name)
  c.fillStyle='#22262b';c.font='bold 24px Arial'
  for(const [i,name] of branches[1].entries())c.fillText(name,at(24)+i*108-30,y+88,104)
  c.fillStyle='#d8402b';c.beginPath();c.roundRect(60,536,300,76,14);c.fill()
  c.fillStyle='#fff';c.font='bold 46px Arial';c.fillText('M1  M2',92,591)
}
function news(c:CanvasRenderingContext2D){
  const [x,y,w,h]=[0,1000,620,868]
  c.fillStyle='#dcd8cc';c.fillRect(x,y,w,h)
  c.fillStyle='#1c1b1a';c.font='bold 84px Georgia, serif';c.fillText('Aamukaiku',38,y+92,540)
  c.fillRect(34,y+112,552,4);c.fillRect(34,y+142,552,2)
  c.font='20px Georgia, serif';c.fillText('Ilmainen lehti matkalle',36,y+136)
  c.font='bold 50px Georgia, serif';c.fillText('Lokki söi piirakan',36,y+200,548);c.fillText('ja jäi odottamaan',36,y+252,548)
  const sky=c.createLinearGradient(0,y+276,0,y+540)
  sky.addColorStop(0,'#8f9ba3');sky.addColorStop(.6,'#c4c3bb');sky.addColorStop(.62,'#5d6a70');sky.addColorStop(1,'#3e484d')
  c.fillStyle=sky;c.fillRect(36,y+276,360,264)
  c.fillStyle='#eceae4';c.beginPath();c.ellipse(216,y+420,74,34,-.12,0,7);c.fill();c.beginPath();c.arc(284,y+382,25,0,7);c.fill()
  c.fillStyle='#d29a2e';c.fillRect(306,y+380,30,8)
  c.fillStyle='#4a4845'
  for(let k=0;k<3;k++)for(let i=0;i<(k===2?46:23);i++)c.fillRect(36+k*190,y+(k===2?282:566)+i*12.4,172*(i%9===8?.4+.5*lot(i+k):.94+.06*lot(i*3+k)),5)
}

let sheet:Texture|undefined
/** All trains share the drawing. */
export function notices(){
  if(sheet)return sheet
  if(typeof document==='undefined')return sheet=new Texture()
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  canvas.width=canvas.height=SIZE
  if(c){
    help(c);lines(c);news(c)
  }
  sheet=new CanvasTexture(canvas)
  sheet.colorSpace=SRGBColorSpace
  sheet.anisotropy=8
  return sheet
}
