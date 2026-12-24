from draw import *
F='SpaceGrotesk';O,K='#ff5a26','#1d0f0b'
d=Doc(K);d.rect(0,18,1200,1782,O)       # the poster is the progress bar: 1 % is missing at the top
s=800
d.text('99',34,760,F,s,K,track=-.075,wght=700)
d.text('%',1150,760,F,262,K,'r',wght=700)
d.lines(['Juliste päivittyy.','Älä poistu','laiturilta.'],62,1090,F,142,150,K,track=-.04,wght=700)
d.rect(66,1590,1068,4,K)
d.lines(['Aloitettu 2.8.1982','Aikaa jäljellä noin 1 minuutti'],66,1650,F,38,50,K,track=-.01,wght=500)
d.lines(['Versio 4.2 korjaa virheen,','jonka vuoksi juliste näkyi.'],1134,1650,F,38,50,K,anchor='r',track=-.01,wght=500)
d.save('paivitys')
