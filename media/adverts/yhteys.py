from draw import *
F,U='Caprasimo','PublicSans';d=Doc('#efd9ac')
# the last poster that arrived, from 1987
k=d.clip('<rect x="0" y="300" width="1200" height="1500"/>');d.open(clip_path=k)
d.rect(0,300,1200,1500,'#ecd3a0')
for i,c in enumerate(('#8c4a3a','#c26b41','#dd9a4e','#e8bd72')):d.circ(600,1130,560-i*92,c)
d.rect(0,1130,1200,700,'#5a6f66');d.rect(0,1130,1200,14,'#ecd3a0')
d.text('Telefaksi.',600,512,F,232,'#4b2a24','c',track=-.03)
# the machine
def P(*p,c):d.poly(p,c)
P((214,1230),(986,1230),(1060,1470),(140,1470),c='#e9dcc0');P((140,1470),(1060,1470),(1060,1532),(140,1532),c='#b9a888')
P((214,1230),(986,1230),(962,1080),(238,1080),c='#d8c8a6')
P((330,1112),(870,1112),(880,1168),(320,1168),c='#4a4038')
P((372,1140),(828,1140),(812,760),(420,722),c='#fbf4e2');P((812,760),(828,1140),(846,1140),(836,770),c='#cbb994')
for i in range(8):d.path(f'M{452-i*2} {800+i*38}L{(770 if i%3 else 660)} {824+i*36}',None,stroke='#a08c74',stroke_width=9,stroke_linecap='round')
for j in range(4):
    for i in range(3):
        x,y=600+i*86+j*4*(i-1),1268+j*46;P((x,y),(x+64,y),(x+68,y+30),(x,y+30),c='#6e5646' if (i,j)!=(2,3) else '#b8452f')
P((232,1262),(520,1262),(504,1340),(214,1340),c='#5f6b4e')
d.path('M196 1392H540M190 1424H540',None,stroke='#b9a888',stroke_width=9)
d.text('Kirje perillä jo tänään.',600,1652,F,86,'#f3e2ba','c',track=-.01)
d.text('Kysy kauppiaaltasi. Vastaanottaja myydään erikseen.',600,1732,F,34,'#d9cba4','c')
d.rect(0,300,1200,1500,'#f3e3bd',fill_opacity='.2')
d.close()
# today's part of it
d.rect(0,0,1200,316,'#23262b')
d.path('M0 -10A110 110 0 0 1 156 -10M28 24A70 70 0 0 1 128 24M56 58A32 32 0 0 1 100 58',None,stroke='#ffffff',stroke_width=15,stroke_linecap='round',transform='translate(74 128)');d.circ(152,218,13,'#ffffff');d.path('M76 90L232 234',None,stroke='#23262b',stroke_width=34);d.path('M84 92L228 232',None,stroke='#ff5a4f',stroke_width=15,stroke_linecap='round')
d.text('Ei verkkoyhteyttä',290,136,U,92,'#ffffff',track=-.03,wght=700)
d.lines(['Näytetään viimeksi tallennettu juliste.','Tallennettu 14.9.1987.'],292,204,U,43,56,'#b9bec7',track=-.01,wght=400)
d.save('yhteys')
