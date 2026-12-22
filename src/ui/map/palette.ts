/** Commuter trains have a single letter, and one colour on every map. */
const isTrain=(line:string)=>/^[A-Z]$/.test(line)
const palette=['','#926634','#205da2','#b83865','#603fa6','#007794','#c04f27','#407039','#a02d8a','#a67006','#425686','#a23f32','#007055','#007d87','','#5c4086']
export const colour=(line:string)=>isTrain(line)?'#8c4799':line.startsWith('M')?'#cf3915':palette[parseInt(line,10)]||'#586982'

const bright=['','#ebb877','#8fc6ff','#ff8eb6','#c9aaff','#67def3','#ff9e70','#b1e698','#f695e6','#ffc455','#aabfff','#ff998d','#68efbd','#70dae3','','#ceadff']

const light={
  wave:'#508e9647',foam:'#fffcf47a',needle:'#be442c',
  ink:'#102e32',paper:'#fffdf6',edge:'#efece3',land:'#f5f1e7',sea:'#b3d9dc',park:'#d4e2c6',
  streetEdge:'#e5e0d3',mainEdge:'#e1daca',lane:'#fffdf6',rail:'#d7d2c8',street:'#fffef9',main:'#fffefa',
  shadow:'#ccc6b956',outline:'#ccc7bb',building:'#dedad0',quay:'#98c2c2',shallow:'#c9e6e5',rim:'#dfefeb',
  bridge:'#d3cfc3',deck:'#fffcf4',deckEdge:'#a4b7ae',platform:'#f8e1ae',platformEdge:'#988e7a',
  leader:'#516d68',waterLabel:'#426770',waterHalo:'#dbefeb',seaLabel:'#457883',seaHalo:'#bfdee0',
  areaLabel:'#60736b',areaHalo:'#f6f3ebc9',streetLabel:'#686d63',streetHalo:'#fffdf7',
  route:colour
}

const dark:typeof light={
  wave:'#8dbec533',foam:'#9cd5d53d',needle:'#ff9771',
  ink:'#f1f5ee',paper:'#122931',edge:'#0f212a',land:'#23363b',sea:'#102e42',park:'#21483e',
  streetEdge:'#26353a',mainEdge:'#26373d',lane:'#42565a',rail:'#6c7274',street:'#4a5e64',main:'#586c70',
  shadow:'#07192366',outline:'#273c40',building:'#34484b',quay:'#37687b',shallow:'#193d50',rim:'#264f60',
  bridge:'#1c2d33',deck:'#627276',deckEdge:'#33474f',platform:'#a78142',platformEdge:'#3a3530',
  leader:'#9bb9bc',waterLabel:'#a7cdda',waterHalo:'#102e42',seaLabel:'#85b2ce',seaHalo:'#102e42',
  areaLabel:'#afc8c0',areaHalo:'#17292fe0',streetLabel:'#e0e6df',streetHalo:'#27363e',
  route:line=>isTrain(line)?'#e495f2':line.startsWith('M')?'#ff8c56':bright[parseInt(line,10)]||'#cad5e7'
}

export function mapPalette(theme:string|undefined){
  return theme==='dark'?dark:light
}

export function mapColours(){
  return mapPalette(document.documentElement.dataset.theme)
}
