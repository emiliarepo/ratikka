import io
import zipfile

from compiler.sources.hsl.convert import rows


def test_stop_names_use_an_apostrophe():
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as feed:
        feed.writestr("stops.txt", '\ufeffstop_id,stop_name\n1,Tarkk´ampujankatu\n2,"Töölön halli, Linnankoskenkatu"\n')
    with zipfile.ZipFile(data) as feed:
        assert [r["stop_name"] for r in rows(feed, "stops")] == ["Tarkk'ampujankatu", "Töölön halli, Linnankoskenkatu"]
