from draw import *

H_FONT, B_FONT = 'Gabarito', 'Onest'
CREAM, COBALT, YELLOW, CORAL, INK = '#fff8e8', '#1a56db', '#f5c524', '#e54d2e', '#171c26'
d = Doc(CREAM)

# Sunny supermarket-aisle poster with playful primary stripes at very top
d.rect(0, 0, 1200, 26, COBALT)
d.rect(400, 0, 400, 26, YELLOW)
d.rect(800, 0, 400, 26, CORAL)

# Headline at top (big, friendly supermarket display)
d.lines(['Yksi iso pussi', 'kaikille muille', 'pusseille.'], 72, 206, H_FONT, 128, 128, INK, track=-.03, wght=900)

# Hero overflowing carrier bag stuffed with colourful folded plastic bags!
# Soft floor shadow
d.ell(600, 1344, 286, 36, '#8f7d5a', fill_opacity='.28', filter=d.blur(14))

# Stuffed miniature plastic bags bursting out of the top opening!
# Left mint-green bag peak
d.path('M392 786C340 676 382 596 456 618C502 632 518 708 504 796Z', '#2bb673', stroke='#19824f', stroke_width=5)
d.path('M418 666Q448 696 446 756', None, stroke='#19824f', stroke_width=4, stroke_opacity='.5')
# Centre-left coral bag puff
d.path('M472 780C444 654 504 562 594 590C646 606 648 702 624 794Z', CORAL, stroke='#a62c14', stroke_width=5)
d.path('M530 634Q562 676 556 756', None, stroke='#a62c14', stroke_width=4, stroke_opacity='.45')
# Centre-right sunny yellow bag puff
d.path('M588 790C592 652 674 584 746 620C796 646 782 726 754 804Z', YELLOW, stroke='#b88a0b', stroke_width=5)
d.path('M676 664Q692 710 682 764', None, stroke='#b88a0b', stroke_width=4, stroke_opacity='.45')
# Far-right lilac/white scrunched bag corner
d.path('M708 796C750 690 834 652 868 706C886 736 854 796 816 832Z', '#9b6ef3', stroke='#633cb5', stroke_width=5)
# One stray crumpled white bag handle poking out the very top
d.path('M526 594C516 536 588 532 586 588', None, stroke='#ffffff', stroke_width=14, stroke_linecap='round')
d.path('M526 594C516 536 588 532 586 588', None, stroke='#b8bec7', stroke_width=3, stroke_linecap='round')

# Main giant cobalt-blue carrier bag body (bulging slightly from being overstuffed!)
# Back handle
d.path('M476 742C476 626 724 626 724 742', None, stroke='#0f3691', stroke_width=28, stroke_linecap='round')
# Bag body
bag_path = (
    'M352 752C342 742 362 732 396 732H804C838 732 858 742 848 752'
    'C876 920 894 1110 854 1286C846 1318 818 1336 782 1336H418C382 1336 354 1318 346 1286'
    'C306 1110 324 920 352 752Z'
)
d.path(bag_path, d.grad((320, 740), (880, 1320), [(0, '#2e6df0'), (.55, COBALT), (1, '#103c9e')]))
# Subtle crinkle highlight folds on the bulging plastic bag
d.path('M404 824Q426 1020 396 1244', None, stroke='#5b92ff', stroke_width=10, stroke_opacity='.38', stroke_linecap='round')
d.path('M792 840Q772 1030 806 1236', None, stroke='#0c2b73', stroke_width=12, stroke_opacity='.35', stroke_linecap='round')
d.path('M466 1266Q600 1284 734 1266', None, stroke='#0c2b73', stroke_width=8, stroke_opacity='.28', stroke_linecap='round')
# Front handle
d.path('M462 754C462 650 738 650 738 754', None, stroke='#3b7bff', stroke_width=24, stroke_linecap='round')

# Printed supermarket-style white badge right on the front of the bag!
d.rect(448, 926, 304, 214, '#ffffff', 22)
d.text('PUSSI', 600, 1026, H_FONT, 82, COBALT, 'c', track=-.02, wght=900)
d.text('PUSSI', 600, 1106, H_FONT, 82, CORAL, 'c', track=-.02, wght=900)

# Bottom copy block
d.text('Pussipussi', 72, 1468, H_FONT, 72, COBALT, track=-.02, wght=900)
d.lines([
    'Keittiön alakaapin luottotuote. Vetää 47 muovikassia',
    'ja kaksi kangaskassia, jotka jäivät kotiin.',
    'Uusi kassi ostetaan kassalta kuitenkin joka kerta.',
], 72, 1548, B_FONT, 36, 52, INK, track=-.015, wght=500)
d.text('100 % täynnä jo ostohetkellä · Koko: iso', 72, 1730, B_FONT, 28, '#666e7d', wght=500)

d.save('pussipussi')
