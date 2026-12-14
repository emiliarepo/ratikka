"""Street contacts of the long east boarding gallery at West Terminal 2."""
from math import cos, sin


def wall_overrides():
    # The municipal LoD2 shell fills 734 m down to the quay, even over
    # w1022886802 and w1022886804. Keep its enclosed stair and plant cores.
    # Open spans have separate narrow steel trestles in the landmark model.
    # Leave b794282 alone. Its LoD2 already distinguishes the raised wings.
    c, s = cos(.4904), sin(.4904)

    def point(u, v):
        return [round(-1712.7 + c*u - s*v, 2), round(2186.3 + s*u + c*v, 2)]

    def core(left, right, start, end):
        return [[point(left, start), point(right, start),
                 point(right, end), point(left, end)]]

    return {'b794284': [
        core(85.2, 97.8, -495, -455.5),
        core(85.4, 90.5, -505, -495),
        core(91.4, 94.7, -523, -495),
        core(98, 101.1, -524.9, -478.1),
        core(88.2, 91.2, -452, -445.8),
        core(84.3, 90.7, -352.8, -337),
        core(79.7, 90.7, -252.8, -195.5),
        core(80.5, 84.2, -153.3, -146.8),
        core(80.8, 84.1, -75.1, -68.9),
        [[point(61.5, 3.9), point(64.3, 6), point(59.8, 12.4), point(57.2, 10.4)]],
        core(57.2, 60.4, 52.4, 61.1),
    ]}
