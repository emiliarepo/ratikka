from draw import *
F='RedHat';BG,K,W='#cdbcff','#17112e','#ffffff';d=Doc(BG)
def bubble(x,y,w,h,r,c,right):
    """One square corner: at the foot on the side of the one who speaks."""
    foot=f'V{y+h}H{x+r}Q{x} {y+h} {x} {y+h-r}' if right else f'V{y+h-r}Q{x+w} {y+h} {x+w-r} {y+h}H{x}'
    d.path(f'M{x+r} {y}H{x+w-r}Q{x+w} {y} {x+w} {y+r}{foot}V{y+r}Q{x} {y} {x+r} {y}Z',c)
# two circles that lean the same way
d.open(transform='translate(70 66)');d.circ(38,38,38,K);d.circ(92,46,30,None,stroke=K,stroke_width=11);d.close()
d.text('Myötäilijä',224,128,F,64,K,track=-.02,wght=700)
bubble(282,262,852,352,84,W,True);d.lines(['Onko tämä','oikea juna?'],352,412,F,116,126,K,track=-.035,wght=600)
bubble(66,676,1068,744,104,K,False);d.lines(['On, jos','sinusta','tuntuu siltä.'],140,896,F,178,188,W,track=-.045,wght=800)
d.lines(['Myötäilijä voi olla väärässä,','mutta ei koskaan eri mieltä.'],68,1620,F,64,78,K,track=-.02,wght=600)
d.save('myotailija')
