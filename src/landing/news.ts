import {requireNode} from '../ui/art.js'
import {releases} from '../ui/releases.js'

const day=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
requireNode('releases').replaceChildren(...releases.map(({version,date,notes})=>{
  const row=document.createElement('article'),head=document.createElement('div'),list=document.createElement('ul')
  const name=document.createElement('h2'),time=document.createElement('time')
  row.id='v'+version
  name.textContent=version
  time.dateTime=date
  time.textContent=day.format(new Date(date))
  head.append(name,time)
  for(const note of notes){
    const item=document.createElement('li')
    item.textContent=note
    list.append(item)
  }
  row.append(head,list)
  return row
}))
