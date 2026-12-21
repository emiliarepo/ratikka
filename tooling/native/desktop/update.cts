// The only network request the desktop app makes. It sends nothing about the player.
const latest = 'https://api.github.com/repos/emiliarepo/ratikka/releases/latest'
const downloads = 'https://github.com/emiliarepo/ratikka/releases/download/'
const labels:Readonly<Record<string,string>> = {
  'darwin-arm64':'macos-arm64', 'linux-x64':'linux-x64', 'win32-x64':'windows-x64'
}

export interface Update {version:string;url:string}
type Get = (url:string, options:{headers:Record<string,string>;signal:AbortSignal}) => Promise<{ok:boolean;json():Promise<unknown>}>

const numbers = (version:string) => /^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : null

function newer(offered:string, current:string) {
  const a = numbers(offered), b = numbers(current)
  if (!a || !b) return false
  const i = a.findIndex((part, index) => part !== b[index])
  return i >= 0 && (a[i] ?? 0) > (b[i] ?? 0)
}

/** The newest release with a download for this system, or null. Being offline is not an error. */
export async function findUpdate(current:string, target:string, get:Get = fetch):Promise<Update|null> {
  const label = labels[target]
  if (!label) return null
  try {
    const response = await get(latest, {
      headers:{Accept:'application/vnd.github+json', 'User-Agent':'RATIKKA'}, signal:AbortSignal.timeout(8000)
    })
    if (!response.ok) return null
    const release = await response.json()
    if (!release || typeof release !== 'object' || !('tag_name' in release) || typeof release.tag_name !== 'string' ||
        !('assets' in release) || !Array.isArray(release.assets)) return null
    const version = release.tag_name.replace(/^v/, '')
    if (!newer(version, current)) return null
    // Build the address here, so a reply can never send the player elsewhere.
    const url = `${downloads}v${version}/RATIKKA-${version}-${label}.zip`
    const assets:unknown[] = release.assets
    return assets.some(asset => !!asset && typeof asset === 'object' && 'browser_download_url' in asset &&
      asset.browser_download_url === url) ? {version, url} : null
  } catch {
    return null
  }
}
