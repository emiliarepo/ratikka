from draw import *
F='LeagueGothic';d=Doc('#f3c614');K='#141311'
d.rect(48,48,1104,1704,None,stroke=K,stroke_width=10)
for i,(t,s) in enumerate((('TÄMÄ',1),('MAINOS-',1),('PAIKKA',1),('ON VARATTU',1))):
    w=width(t,F,400,wdth=100);k=1010/w*400;k=min(k,404)
    d.text(t,600,(480,826,1172,1456)[i],F,k if i!=3 else 984/w*400,K,'c',wdth=100)
d.rect(96,1510,1008,6,K)
d.lines(['Varaaja ei ole vielä ilmoittanut, mitä','hän aikoo sanoa.'],600,1600,'LibreFranklin',48,64,K,anchor='c',track=-.01,wght=600)
d.save('varattu')
