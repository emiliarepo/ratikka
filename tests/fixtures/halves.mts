/** Node before 24 has no half floats, and Three asks for them as it loads. Import this first. The stand-in does not round numbers. */
if(typeof Float16Array==='undefined')Object.assign(globalThis,{Float16Array:class Float16Array extends Uint16Array {}})
export {}
