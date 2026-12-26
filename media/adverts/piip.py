from draw import *
F='Familjen';S='Hanken';d=Doc('#e9e9e6')
d.rect(0,0,1200,1800,d.grad((880,300),None,[(0,'#fbfbf9'),(.6,'#ececea'),(1,'#d2d2ce')],1500))
# a ceiling, and the thing on it
d.ell(890,352,190,186,'#8b8b86',fill_opacity='.4',filter=d.blur(20),transform='translate(16 30)')
d.circ(884,330,176,d.grad((770,190),(1000,480),[(0,'#ffffff'),(1,'#cfcfca')]));d.circ(884,330,128,d.grad((800,240),(960,430),[(0,'#ececE8'.lower()),(1,'#ffffff')]))
for i in range(28):
    a=i*2*math.pi/28;d.line([(884+94*math.cos(a),330+94*math.sin(a)),(884+114*math.cos(a),330+114*math.sin(a))],'#a5a5a0',6)
d.circ(884,330,42,'#f6f6f3',stroke='#c4c4bf',stroke_width=3);d.circ(944,386,8,'#e2231a');d.circ(944,386,24,'#e2231a',fill_opacity='.16')
d.text('Piip.',66,900,F,60,'#1b1b1b',wght=500)
d.lines(['Se on jossain','tässä huoneessa.'],62,1330,S,132,136,'#1b1b1b',track=-.045,wght=600)
d.rect(66,1560,1068,2.5,'#9d9d98')
d.text('Äänenlähde',66,1650,S,50,'#1b1b1b',track=-.02,wght=700)
d.lines(['Pariston kesto 10 vuotta. Ääni kuuluu kerran','minuutissa, mutta ei silloin kun kuuntelet.'],66,1708,S,37,48,'#55554f',wght=400)
d.save('piip')
