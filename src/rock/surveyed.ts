// Open rock on Kruunuvuorenranta's west face, beside line 12, in local x and
// z metres. The published tiles call it forest. Simplified to 1.2 m from HSY's
// 2024 land cover (maanpeite_avokalliot_2024, CC BY 4.0), with
// the wave-washed foot below it carried to the waterline. Remove it once a
// bake gives mapped open rock precedence over the forest around it.
export const westFace=[
  3566,-104,3568,-85,3571,-83,3573,-86,3576,-76,3584,-71,3587,-70,3585,-68,3591,-69,3592,-72,3592,-66,3597,-65,
  3598,-62,3600,-65,3602,-57,3605,-54,3603,-48,3606,-44,3600,-42,3598,-37,3601,-26,3615,-18,3660,-18,3660,-183,
  3655,-189,3660,-193,3658,-200,3651,-205,3654,-209,3650,-221,3648,-219,3649,-213,3642,-211,3640,-217,3645,-219,
  3641,-225,3631,-219,3630,-213,3622,-208,3621,-203,3613,-199,3608,-190,3604,-194,3604,-201,3610,-201,3615,-204,
  3608,-215,3615,-219,3613,-226,3621,-230,3623,-223,3627,-227,3637,-226,3641,-230,3638,-236,3633,-241,3629,-240,
  3633,-232,3621,-233,3623,-238,3620,-242,3630,-244,3631,-250,3619,-250,3614,-238,3603,-229,3599,-228,3598,-219,
  3592,-206,3588,-203,3586,-193,3576,-179,3572,-167,3567,-147,
]
export function surveyed(x:number,z:number){
  if(x<3566||x>3660||z< -250||z> -18)return false
  let inside=false
  for(let i=0,j=westFace.length-2;i<westFace.length;j=i,i+=2){
    const a=westFace[i],b=westFace[i+1],c=westFace[j],d=westFace[j+1]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}
