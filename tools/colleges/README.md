# The college tables

One row a school, one file a division, for every school with cross country in 2026-27. `check.mjs` checks them.

- **Who has a team, and the region:** the NCAA's 2026-27 pre-championship manuals (Division II: 2025-26, the newest posted), then the Education Department's 2024-25 athletics file (EADA) and Wikipedia's 2026-27 conference tables where the manual leaves a school out. NAIA: the federal file and Wikipedia's member lists, checked against conference and national meets. Junior colleges: the federal file, then the schools' own news for teams that started or ended since, and the 2025 and 2026 national meets. `sub` is the NJCAA division a school's cross country team ran in, or its class in the federal file when it was at neither meet.
- **Conference, city:** Wikipedia's 2026-27 member lists.
- **Colors:** Wikipedia's college color table, or the school's own page there when the table leaves it out. Empty color cells mean none were found (junior colleges only). Schools already in the game keep the colors and code they have.
- **acad:** College Scorecard: percent admitted, percent who graduate, undergraduates.
- **Junior college regions:** the NJCAA's numbers, from Wikipedia's list. California's north and south are where its conferences race their regional. The Northwest's south is the field of its 2026 south meet, and the north is the rest. Where a conference has too few teams to race, the region stands as the conference.
- **mres, wres:** places at nationals, the region and the conference, by season, from result sheets that schools, conferences and timers post (AthleticLIVE pages of the timing companies, heartlandtiming.com, cune.edu, conference sites). For a junior college, `nat` is the place in its own division's race, and in California and the Northwest the state or conference final. `reg3/28` is third of 28; no second number means only the top of the table was found. Empty means nothing was found. A conference place is from the conference the school was in that year.

Not used, because their rules shut out automated readers or they refused: TFRRS, USTFCCCA, Athletic.net, FloTrack, the NCAA member directory, CCCAA, NWAC, every site hosted by PrestoSports.
