// The Page and its city revision are one release. Capture it once so map,
// credits, delayed tiles and startup requests all read the same snapshot.
// Unpackaged browser, local WebKit and archived/offline builds use ./city/.
const revision=typeof document==='undefined'?undefined:
  document.querySelector?.<HTMLMetaElement>('meta[name="ratikka-city"]')?.content
if(revision!==undefined&&!/^[a-f0-9]{64}$/.test(revision))throw Error('Invalid city revision')
const base=new URL(revision?'../city/r/'+revision+'/':'../city/',import.meta.url)

export function asset(name:string){
  const url=new URL(name,base)
  if(!url.href.startsWith(base.href))throw Error('Invalid city path')
  return url
}
