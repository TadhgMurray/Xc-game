# Tracing a new course

Working scripts, not part of the game. They read and write one folder outside the repo, written here as
`/tmp/harrier-work`. Copy them there and put your own folder in first:

    W=/your/work/folder; mkdir -p $W/bin $W/sp $W/reg $W/tr $W/av $W/pre $W/work $W/f
    cp tools/lidar/trace/* $W/bin; sed -i "s#/tmp/harrier-work#$W#g" $W/bin/*
    mv $W/bin/{tent,wcrowd,wbuilt}.mjs $W/bin/ph.json $W   # these four are looked for at the top

Run them from that folder. `example.py` (a trace) and `example_meta.py` (the names and texts) are The Ridges and its batch.

1. A map that shows the route: a meet manual, the park's or the school's own page. On an aerial photo is best. Drop the
   venue if the line can't be placed within 20 m, or if the newest open photo or scan is older than the course.
2. `ortho.py id lat lon 1000 .5` the open photo; `greg.py` or `reg2.py` lays the map on it. Write the error down in meters.
3. `pre.py id lat lon e0 n0 e1 n1 [survey]` the scan of the box; `gnd.py id` the bare ground's shading.
4. `sp/<id>.py`, the trace. The first stretch is "Back to the Start" (the join). Then `snap.py`, `tr.py` (length against the
   official one), `av.py`, `tight.py`, `trunks.py` (bends and trees on the line); look with `pathc.py`, `chmline.py`.
5. `tr/<id>.meta.json`, then `mk.py id` (`mkz.py id` for a course already in the game), `dev.py id`.
6. Link `pre/<id>.npz` to `work/<id>_en.npz`, start `pcsrv.py 8899` (photos for the build), `SV=<survey> bash bin/b5v.sh id`.
7. `osmget.py`, `osmfeat.py`, `bash bin/post.sh id`. Water: `wide.mjs`, `watercut.py`, `pack.mjs`. Poles: `poles.py --find`.
8. `bash bin/fin.sh id div "6 distances"` and `six.py id` for stills, `filmm.cjs --field 200` for films, `net.cjs` for what
   is loaded and when, `win.mjs id,div,level` for the winning time.

Buildings the public map lacks (needs `reg/<id>.png`, the photo, and `pre/<id>.npz`, the scan; a course already in the game is fine):

    python3 bin/roofs.py <id> [meters from the course, 350]   # writes t/roofs_<id>.jpg (each find on the photo, numbered) and .json
    python3 bin/addb.py <id> 26,53,54c                        # the real ones, picked by eye, into tools/lidar/buildings.json (c: the found outline, not a box)
    # then run osmfeat.py again, which reads buildings.json; python3 bin/bld.py <id> draws what the game has on the photo

Most finds are dense treetops, spoil heaps or parked trucks: only take what is a roof on the photo.

Paths: `pw.py` turns photo pixels into the game's meters and `pave.py` writes them to paved.js. `cross.mjs <id>` lists where one of them
crosses the course: where the photo shows it going on across grass, give it `over: true`, or it stops at the ropes.
`drift.py <photo id> <map tag> <trace json> <keys>` measures how far the fitted map lies off the photo along the whole line: do it
for each course, since a good fit at the points used says nothing of the ground between them.

What went wrong before:

- Meters: `frame.py` is the one conversion. A second one puts the land up to 14 m off the course.
- `osmfeat.py` counts buildings only within `--breach`; too small a reach loses a town.
- A scan or photo can be older than the course or a new building: check both years against the map's.
- Trees standing on the line are often hedges since cut, or light poles. Look at the newest photo before `clear`.
- Planetary Computer gives a 502 or 504 now and then: try again.
- `tools/lidar/__pycache__` gets into commits: delete it first.
