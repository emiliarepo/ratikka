import {list,numbers,record} from './rc.js'

export const SHORT_PATHS='paths-short.rc'

/** Undo the differences that `compiler/short_paths.py` made, in one column of a list of numbers. */
function column(flat:readonly number[],from:number,count:number,order:number){
  const out=new Float64Array(count)
  for(let i=0;i<count;i++)out[i]=flat[from+i]
  for(let n=0;n<order;n++)for(let i=1;i<count;i++)out[i]+=out[i-1]
  return out
}

function rows(flat:readonly number[]){
  const [width,places,order]=flat,unit=10**places,count=(flat.length-3)/width
  const columns=Array.from({length:width},(_,k)=>column(flat,3+k*count,count,order))
  if(width!==3)return Array.from({length:count},(_,i)=>columns.map(values=>values[i]/unit))
  const [x,y,z]=columns,out:number[][]=[]
  for(let i=0;i<count;i++)out.push([x[i]/unit,y[i]/unit,z[i]/unit])
  return out
}

function corners(flat:readonly number[]){
  const [places,count]=flat,unit=10**places,out:number[]=[]
  const [x,y,z]=[0,1,2].map(k=>column(flat,2+k*count,count,1))
  for(let at=2+3*count;at<flat.length;at++){
    const i=flat[at]
    out.push(x[i]/unit,y[i]/unit,z[i]/unit)
  }
  return out
}

function runs(flat:readonly number[]){
  const out:number[]=[]
  for(let i=0;i<flat.length;i+=2)for(let n=flat[i+1];n>0;n--)out.push(flat[i])
  return out
}

const forms:Readonly<Record<string,(flat:readonly number[])=>unknown>>={'~rows':rows,'~corners':corners,'~runs':runs}

/** Put the lists back in place. The value itself changes. */
function restore(value:unknown):unknown{
  if(list(value)){
    for(let i=0;i<value.length;i++){
      const item=value[i]
      if(typeof item==='object')value[i]=restore(item)
    }
    return value
  }
  if(!record(value))return value
  for(const key in value){
    const item=value[key]
    if(key[0]==='~'){
      const form=Object.hasOwn(forms,key)&&forms[key]
      if(!form||!numbers(item))throw Error('Unknown short list '+key)
      return form(item)
    }
    value[key]=restore(item)
  }
  return value
}

/** The contents of `paths.rc` from its short form, or nothing when that was made from other paths. */
export function fromShort(value:unknown,digest:string):unknown{
  if(!record(value)||value.version!==1||value.of!==digest)return undefined
  return restore(value.paths)
}
