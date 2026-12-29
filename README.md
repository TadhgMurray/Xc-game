# Harrier

**Play it free in your browser: [harrierxc.com](https://harrierxc.com)**

Harrier is a cross country and track and field game. You race real courses and real tracks, and there's a career that starts freshman year of high school.

![A race at Van Cortlandt Park](img/site/race.jpg)

<!-- features: made by scripts/site.mjs -->
- 190+ real cross country courses. Mt. SAC is in, and Van Cortlandt, and Parliament Hill in London
- The real race route on 150+ of them, traced from a map
- Quick race on any course
- Track and field you play yourself: sprints, hurdles, relays, jumps, throws and the decathlon
- A career that starts freshman year of high school, with the real State meets, as a distance runner, sprinter, jumper or thrower
- College after that, and a pro club if you get good enough
- Coaching a high school or college team
- Racing friends on one screen or online
- Guillotine races, where the last runners are cut at each checkpoint
- 16 real tracks, 5 of them indoors
- One race a day that is the same for everyone
<!-- /features -->

## Run it

```bash
npm start
```

Then open http://localhost:8080. You don't have to build it to play. It's plain ES modules and a canvas. Any static file server works (`python3 -m http.server` too), but not `file://`, where browsers block ES modules.

```bash
npm test         # every check
npm run build    # dist/, what the site serves: bundled, with the course pages and the sitemap
npm run site     # index.html's head, the manifest and the list above, from the game's data
```

## Where things are

| | |
| --- | --- |
| `js/sim/` | the race itself |
| `js/game/` | careers and coaching |
| `js/data/` | courses, tracks and meets |
| `js/render/` | how a race and the maps are drawn |
| `js/ui/`, `js/net/` | the screens, and online races |
| `server/` | the server for online races and accounts |
| `scripts/`, `tools/`, `tests/` | the build, tools for making courses, and the checks |

More about each part:

- [Career and coaching](docs/career.md)
- [Quick race, guillotine, records and the rest](docs/modes.md)
- [Track](docs/track.md)
- [Racing](docs/racing.md)
- [Courses](docs/courses.md) and where each one comes from
- [Distances, times and ratings](docs/times.md)
- [Multiplayer, accounts and the server](docs/online.md)
- [How it works](docs/how-it-works.md), with a list of the files
- [Tests](docs/tests.md)

## Credits

Harrier is a game. It has no tie to the places or meets in it.

Course maps traced on OpenStreetMap data © OpenStreetMap contributors (ODbL). At most courses some buildings aren't on that map yet, and those are added from a file of their own (`js/data/built`, made by `tools/lidar/outlines.py`): from Microsoft's Global ML Building Footprints (ODbL), outlines drawn from aerial photos; in New Zealand from LINZ's NZ Building Outlines (CC BY 4.0); in France from BD TOPO of the Institut national de l'information géographique et forestière (Licence Ouverte 2.0), with the heights it gives; at Elgoibar and Itálica, where none of these has any, drawn by hand on the PNOA photo. In the United States their heights are from the USGS lidar, elsewhere by their size. Those within 100 m of the course were looked at on the aerial photo, where there is one, and left out if they are gone (`tools/lidar/outlines.json`). Buildings' roof colors are read off the aerial photos where the roof shows, and what their walls are made of, what a building is (a barn or garage, flats, a school, a church, a shop, an office, a works, a greenhouse, an open roof), its stories and its roof's shape are from OpenStreetMap, where it says (`tools/lidar/looks.py`), and the game draws each kind its own way (`js/render/chaseRoads.js`); a building with neither gets a color of its own as before. Elevation from the USGS National Elevation Dataset (10 m) and EU-DEM (25 m), served by OpenTopoData. Lidar ground, trees and buildings from the USGS 3D Elevation Program, and aerial photos from the USDA National Agriculture Imagery Program (both public domain). The ground and trees at Glendoveer are from the State of Oregon's lidar (Oregon Department of Geology and Mineral Industries). The ground at Moesgaard is Denmark's national lidar model (Danmarks Højdemodel/Terræn, Klimadatastyrelsen, CC BY 4.0) and at Cinque Mulini Lombardy's DTM 5X5 (Regione Lombardia, CC BY 4.0). Belgrade and Kololo keep the 30 m Copernicus model: no open survey of either is finer, so buildings there show as small bumps. No open aerial photo was found for Abbotstown, Belgrade, Holyrood, Kololo, Moesgaard or Parliament Hill, so their maps are drawn from the land and the trees. The Apalachee and Stillwater routes follow the course maps in the NCAA championship meet manuals, and section names come from those manuals and race coverage where known. The atlas shows each course's sources.
