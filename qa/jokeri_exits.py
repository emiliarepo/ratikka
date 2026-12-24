"""Walk from the far ends of both Huopalahti platforms to the street, at 15 and 60 Hz.

python qa/jokeri_exits.py web/city     # needs a compiled client

qa/jokeri_walk.py walks in straight lines. These two walks follow the mapped paths and
their doorways instead, see compiler/jokeri_exits.py.
"""
import json
import math
import subprocess
import sys

WALKS = {
    'H0744': [(-2982.28, 17.14, -5395.21), (-2982.25, 16.87, -5395.08), (-2983.16, 16.86, -5393.82),
              (-2984.07, 16.86, -5392.56), (-2984.97, 16.85, -5391.30), (-2985.88, 16.85, -5390.05),
              (-2986.79, 16.84, -5388.79), (-2987.37, 16.84, -5387.98), (-2985.60, 16.90, -5388.60),
              (-2983.50, 16.90, -5387.00), (-2981.30, 16.90, -5385.40), (-2983.00, 16.90, -5382.20),
              (-2993.80, 16.90, -5368.20), (-2994.40, 16.90, -5366.60), (-2991.00, 16.90, -5366.00),
              (-2988.00, 16.90, -5365.00), (-2973.00, 16.90, -5361.00)],
    'H0745': [(-2972.37, 17.22, -5423.07), (-2972.53, 16.95, -5423.05), (-2973.43, 16.95, -5421.79),
              (-2974.32, 16.94, -5420.52), (-2975.22, 16.94, -5419.25), (-2976.11, 16.93, -5417.98),
              (-2977.01, 16.93, -5416.72), (-2977.58, 16.93, -5415.90), (-2982.50, 16.90, -5413.60),
              # The mapped steps w890933910 up to the street and the path w890933911 on from them.
              (-2985.00, 16.90, -5411.90), (-2986.70, 16.90, -5413.20), (-2987.90, 16.90, -5413.00),
              (-2992.70, 19.10, -5406.60), (-2993.90, 19.30, -5404.90), (-2998.40, 19.70, -5403.40)],
}


def main():
    done = subprocess.run(['node', 'qa/jokeri_walk.mjs', sys.argv[1]], check=True, stdout=subprocess.PIPE,
                          input=json.dumps(list(WALKS.values())).encode())
    failed = False
    for (name, walk), trials in zip(WALKS.items(), json.loads(done.stdout), strict=True):
        x, _, z = walk[-1]
        for t in trials:
            ok = 'end' in t and math.hypot(t['end']['x']-x, t['end']['z']-z) < 1
            failed |= not ok
            print(name, t['hz'], 'Hz', f"reached the street, {t['length']:.0f} m" if ok else f"blocked at {t.get('blocked', t.get('end'))}")
    raise SystemExit(failed)


if __name__ == '__main__':
    main()
