// Give Electron's Windows executable the game's icon, name and version.
// node scripts/windows-exe.mjs <electron.exe> <icon.ico> <version> <output.exe>
import {readFileSync, writeFileSync} from 'node:fs'
import {Data, NtExecutable, NtExecutableResource, Resource} from 'resedit'

const [input, icon, version, output]=process.argv.slice(2)
if(!input||!icon||!version||!output)throw Error('Usage: windows-exe.mjs <electron.exe> <icon.ico> <version> <output.exe>')
const parts=version.split('.').map(Number)
const [major=0,minor=0,patch=0]=parts
if(parts.length!==3||parts.some(part=>!Number.isInteger(part)||part<0))throw Error('Invalid version '+version)

const exe=NtExecutable.from(readFileSync(input))
const resources=NtExecutableResource.from(exe)
const groups=Resource.IconGroupEntry.fromEntries(resources.entries)
const [group]=groups
if(!group)throw Error('The executable has no icon to replace')
Resource.IconGroupEntry.replaceIconsForResource(resources.entries,group.id,group.lang,
  Data.IconFile.from(readFileSync(icon)).icons.map(item=>item.data))

const [info]=Resource.VersionInfo.fromEntries(resources.entries)
const [language]=info?.getAllLanguagesForStringValues()??[]
if(!info||!language)throw Error('The executable has no version information to replace')
info.setFileVersion(major,minor,patch,0,language.lang)
info.setProductVersion(major,minor,patch,0,language.lang)
// Task Manager and the taskbar show FileDescription.
info.setStringValues(language,{ProductName:'RATIKKA',FileDescription:'RATIKKA',InternalName:'RATIKKA',
  OriginalFilename:'RATIKKA.exe',CompanyName:'RATIKKA',FileVersion:version,ProductVersion:version})
info.outputToResourceEntries(resources.entries)
resources.outputResource(exe)
writeFileSync(output,Buffer.from(exe.generate()))
