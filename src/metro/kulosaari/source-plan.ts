export const kulosaariA={
  station:'1000108',entrance:'n733672112',
  door:[3375.002,-2097.787],
  underpassJunction:[3373.044,-2097.397],
  packedMarker:[3375,10.52,-2098],
  lowerHall:[3383.08,-2099.259],
  bankBottom:[3389.344,-2100.373],
  bankHead:[3400.24,-2102.514],
  upperLeaf:[3403.464,-2103.138],
  platformJoin:[3405.805,-2103.662],
  landing:[3411.705,14.45,-2104.754],
  // 2009 City drawing sheets 2(7), 3(7). The relative difference does
  // not depend on interpreting their pre-2012 absolute level datum.
  drawing:{hall:7.6,platform:12.95},
  publicApproaches:{
    south:{way:'w10309131',portal:'n25572218',xz:[3381.427,-2049.099]},
    north:{way:'w10309131',portal:'n87031827',xz:[3371.611,-2105.664]}
  },
  lift:{id:'n12183972921',xz:[3391.075,-2098.312]},
  emergency:['n2077641685','n2077641697','w197541550'],
  coveredHall:'w911511258',
  underpassDoorLink:'w1362687818',
  lowerCorridors:['w35744444','w470024056'],
  bank:'w59161240',
  upperLink:'w1316368608',
  renderedShell:'b771667',
  stops:['H0029','H0028'],
} as const
