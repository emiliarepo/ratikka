from qa.check_collision import ROOT, FOLDER, by_hand, check

# Leppävaara's frames as they were first written: drawn in one place, blocked in another with another size.
OLD = '''for(const [a,b] of station.frames??[]){
  trackFrame(spot(a),spot(b),m)
  posts.push(spot(a),spot(b))
}
return {links,lifts,
  blocked:(x:number,z:number)=>posts.some(p=>Math.abs(p[0]-x)<.4&&Math.abs(p[2]-z)<.4)}
'''


def test_a_shape_written_twice_fails_and_names_the_fix():
    problem, = check({'coast.ts': OLD})
    assert 'coast.ts stops people by hand (lines 6)' in problem and 'm.solid.post' in problem
    for line in ('barriers.push((x,z)=>Math.abs(across(p,x,z)-r)<.4)', 'solids.push({x,y,z,l:.2,w:.2})',
                 'return Math.abs(r)<.55&&posts.some(q=>Math.abs(q-s)<.4)'):
        assert by_hand(line) == [1], line


def test_drawing_as_solid_and_asking_for_places_passes():
    assert check({'coast.ts': 'm.solid.post([x,y,z],.14,top-y,navy)\nconst near=lines.some(p=>Math.abs(p[0]-x)<5)\n'}) == []


def test_the_game_has_no_exceptions():
    folder = ROOT/FOLDER
    assert check({p.relative_to(folder).as_posix(): p.read_text() for p in folder.rglob('*.ts')}) == []
