// The Page and its city revision are one release. Capture it once so map,
// credits, delayed tiles and startup requests all read the same snapshot.
// Unpackaged browser, local WebKit and archived/offline builds use ./city/.
export const cityRevision=typeof document==='undefined'?undefined:
  document.querySelector?.<HTMLMetaElement>('meta[name="ratikka-city"]')?.content
if(cityRevision!==undefined&&!/^[a-f0-9]{64}$/.test(cityRevision))throw Error('Invalid city revision')
const base=new URL(cityRevision?'../city/r/'+cityRevision+'/':'../city/',import.meta.url)

export function asset(name:string){
  const url=new URL(name,base)
  if(!url.href.startsWith(base.href))throw Error('Invalid city path')
  return url
}

export const cityProducer=typeof document==='undefined'?undefined:
  document.querySelector?.<HTMLMetaElement>('meta[name="ratikka-city-producer"]')?.content??
  document.querySelector?.<HTMLMetaElement>('meta[name="ratikka-metro-source"]')?.content
