"""Audit packed wall contact through tile boundaries without a compiler cache."""
from base64 import b64encode
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
import shapely as sh

from compiler.geo import T, pack, write, compact
from compiler.objects import prism
from compiler.perustus import elevation
from qa.perustus import PackedCity, audit


def encoded(values):
    return b64encode(values.tobytes()).decode('ascii')


def tile(root,i,k,h,buildings=(),factor=1,material=1):
    dim = T*factor+2
    pack(root/'tiles'/f'{i}_{k}.rc',dict(
        version=1,i=i,k=k,factor=factor,buildings=buildings,h=encoded(h.astype('<i2')),
        ground=encoded(np.full((dim,dim),material,np.uint8))))


def manifest(root,keys):
    write(root/'city.json',compact(dict(version=1,tileSize=T,cells=keys,materials=['pavement','meadow','trees'])))


def building():
    # The ordinary surveyed shell spans a real cell boundary. Both sides
    # retain exactly the same world coordinate origin for its wall geometry.
    g = sh.box(-2,3,2,7)
    origin = np.array([T//2,0,T//2])
    tri = np.rint((prism(g,4,11)-origin)*100).astype('<i2')
    return dict(id='b1',base=4.,top=11.,tri=encoded(tri),address='Hillside'),origin


def adjacent(root,mismatch=0):
    manifest(root,['-1_0','0_0'])
    b,origin = building()
    # Increasing, quantised ground eastward, continuous across the border.
    # A crossing x,z diagonal term discriminates the two possible triangulations.
    z,x = np.mgrid[:T+1,:2*T+1]
    h = (300+4*(x-T)+3*(z%2)+(x+z)%2).astype('<i2')
    tile(root,-1,0,h[:,:T+1],material=0)
    east = h[:,T:].copy()
    east[:,0] += mismatch
    tile(root,0,0,east,(b,{**b,'id':'b2','landmark':'station'},
                        {**b,'id':'b881427','address':'Protected custom shell'}),
         factor=3,material=2)
    return b,origin,h


def test_packed_sampler_uses_exact_grid_diagonal_and_both_tile_owners(tmp_path,monkeypatch):
    _,_,h = adjacent(tmp_path)
    points = np.array([[-.62,3.2],[-.03,3.6],[0,3.6],[.26,3.85],[.78,4.41]])
    city = PackedCity(tmp_path)
    heights,material = city.sample(points)
    import compiler.perustus as perustus
    monkeypatch.setattr(perustus,'X0',-T)
    monkeypatch.setattr(perustus,'Z0',0)
    np.testing.assert_allclose(heights,elevation(h*.01,points))
    assert material.tolist()==[0,0,2,2,2]
    assert city.seams(['0_0'])==(1,[])


def test_rounding_to_the_last_height_vertex_keeps_the_owning_tile(tmp_path):
    _,_,h = adjacent(tmp_path)
    city = PackedCity(tmp_path)
    points = np.array([[-1e-15,4.], [0.,4.]])
    heights, material = city.sample(points)
    assert heights.tolist()==[h[4,T],h[4,T]]
    assert material.tolist()==[0,2]


def test_seam_mismatch_is_reported_from_either_selected_side(tmp_path):
    adjacent(tmp_path,mismatch=12)
    city = PackedCity(tmp_path)
    assert city.seams(['-1_0'])==city.seams(['0_0'])==(1,[('-1_0','0_0',12)])


def test_incomplete_neighbor_is_not_a_zero_height_or_a_complete_audit(tmp_path):
    b,o,_ = adjacent(tmp_path)
    (tmp_path/'tiles/-1_0.rc').unlink()
    city = PackedCity(tmp_path)
    heights,material = city.sample(np.array([[-.25,4],[.25,4]]))
    assert np.isnan(heights[0]) and np.isfinite(heights[1])
    assert material.tolist()==[-1,2]
    assert audit(b,o,city) is None


def test_green_cli_target_preserves_protected_shells_and_reports_selected_side(tmp_path):
    adjacent(tmp_path)
    pack(tmp_path/'paths.rc',{'routes':{'12-0':{'line':'12','points':[[0,0,2],[0,0,8]]}}})
    runner = Path(__file__).resolve().parents[1]/'qa/perustus.py'
    command = [sys.executable,str(runner),str(tmp_path),'--tile','0_0','--green','--limit','4']
    result = subprocess.run(command,env={**os.environ,'RATIKKA_LINES':'12'},check=True,capture_output=True,text=True)
    assert 'audited 1 incomplete terrain or geometry 0' in result.stdout
    assert 'checked packed ground seams 1 mismatches 0' in result.stdout
    assert 'line 12 gap > 5 cm 1 of 1' in result.stdout
    assert 'b1 Hillside' in result.stdout and '0_0 trees' in result.stdout
    assert 'b2 ' not in result.stdout and 'b881427 ' not in result.stdout


def test_single_building_cli_counts_both_sides_even_with_green_filter(tmp_path):
    adjacent(tmp_path)
    pack(tmp_path/'paths.rc',{'routes':{'12-0':{'line':'12','points':[[0,0,2],[0,0,8]]}}})
    runner = Path(__file__).resolve().parents[1]/'qa/perustus.py'
    command = [sys.executable,str(runner),str(tmp_path),'--tile','0_0','--green']
    # Other tests import scripts that choose the full city, which needs its sources.
    env = {**os.environ,'RATIKKA_LINES':'12'}
    only = subprocess.run(command+['--building','b1','--building','b2'],env=env,check=True,capture_output=True,text=True)
    assert 'building b1 in 0_0 probes ' in only.stdout
    assert 'max gap/burial/crossfall cm 108.0 -88.0 5.0' in only.stdout
    assert 'protected custom shell b2 in 0_0' in only.stdout
    assert 'b881427' not in only.stdout
    missing = subprocess.run(command+['--building','b0'],env=env,capture_output=True,text=True)
    assert missing.returncode == 2
    assert 'Building IDs not found in scanned tiles: b0' in missing.stderr
