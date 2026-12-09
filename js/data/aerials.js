// Mt. SAC from above: the ground round the course as a grid of 3 m cells, each one kind of ground
// (classified from the USGS NAIP aerial photograph of April 2022, public domain): dry hill grass, lawn,
// trees, asphalt, roof, concrete, water, track, sand. Rows run north to south; T places cell (i, j) in
// the course's map units, which for Mt. SAC are metres east and south of lat 34.04690, lon -117.84130.
// Its buildings are traced from the same photograph (the Champions parking structure, then being built,
// from its site and later photos).

/**
 * @typedef {{ w: number, h: number, T: number[], rle: string, buildings: number[][] }} Aerial
 * buildings: [height (m), then the footprint's corners x, y in map units]
 */

/** the kinds of ground, in the order the letters a, b, c ... name them */
export const GROUND = ['dry', 'lawn', 'tree', 'asphalt', 'roof', 'concrete', 'water', 'track', 'sand'];

/** @type {Record<string, Aerial>} */
export const AERIALS = {
  mtsac: { buildings: [
      [8, 181.6, -335.4, 133.4, -326.3, 131.6, -340.6, 179.7, -349.7],
      [8, 164.8, -255.7, 129.4, -261.7, 133.8, -268.0, 135.4, -279.0, 134.2, -285.3, 136.2, -288.2, 120.4, -291.3, 117.4, -294.4, 121.2, -313.4, 146.4, -310.5, 149.0, -308.3, 149.4, -303.1, 145.4, -285.8, 169.0, -281.0],
      [8, 215.9, -220.3, 196.1, -292.9, 230.9, -306.5, 250.7, -234.0],
      [8, 77.7, -294.2, 110.9, -289.2, 108.2, -263.0, 74.9, -268.0],
      [5, 385.4, -290.6, 428.2, -276.9, 427.4, -273.3, 384.6, -287.0],
      [5, 278.3, -262.1, 301.7, -260.7, 301.2, -247.9, 277.8, -249.3],
      [8, 342.4, -261.5, 374.3, -250.9, 371.3, -237.6, 339.4, -248.1],
      [8, 414.8, -223.5, 377.9, -235.4, 381.0, -249.0, 417.8, -237.1],
      [5, 298.5, -222.0, 279.7, -217.0, 277.3, -230.2, 296.0, -235.2],
      [8, -135.6, -136.1, -148.8, -136.1, -150.4, -140.4, -153.6, -140.9, -165.2, -139.5, -167.2, -145.7, -173.4, -146.9, -173.4, -166.1, -137.2, -168.3, -134.8, -175.5, -122.4, -175.5, -120.0, -158.2, -104.8, -158.7, -101.4, -161.8, -102.2, -197.4, -113.2, -195.2, -119.2, -196.6, -122.8, -192.3, -158.4, -191.8, -166.6, -195.4, -165.4, -214.7, -138.8, -217.3, -133.6, -217.3, -131.6, -214.9, -121.6, -215.9, -119.2, -206.7, -104.0, -206.7, -102.8, -222.6, -93.2, -222.6, -92.0, -227.4, -82.4, -227.4, -79.0, -221.9, -78.2, -213.2, -78.2, -194.5, -82.6, -191.1, -80.2, -184.4, -81.8, -180.1, -80.4, -176.0, -78.2, -177.2, -77.6, -182.2, -74.6, -178.6, -74.2, -139.2, -99.6, -139.0, -102.8, -144.3, -113.6, -143.3, -116.8, -145.7, -119.2, -141.9, -129.6, -142.4],
      [8, 30.0, -79.9, 25.8, -85.0, 21.0, -98.9, 16.0, -99.1, 13.4, -103.2, 17.8, -106.1, 3.4, -141.2, 9.8, -145.5, 5.6, -151.5, -16.4, -154.4, -25.0, -152.7, -6.6, -115.2, -4.4, -113.5, 1.2, -116.4, 7.4, -105.6, -12.8, -95.3, -18.0, -105.4, -25.2, -103.0, -27.8, -106.1, -39.8, -133.0, -41.6, -134.7, -46.8, -132.3, -53.0, -144.5, -47.8, -150.3, -47.6, -185.6, -31.2, -188.0, -25.8, -186.8, -21.4, -165.2, -21.4, -161.3, -26.2, -158.9, -24.8, -156.3, -18.8, -156.3, -16.4, -163.0, -10.6, -163.7, -8.0, -178.4, 19.8, -173.3, 18.6, -163.7, 16.8, -161.6, 8.8, -161.6, 7.0, -155.6, 14.8, -152.9, 18.0, -147.2, 26.4, -151.0, 32.0, -152.0, 33.4, -150.3, 37.4, -143.6, 34.0, -141.9, 31.6, -144.8, 31.4, -140.2, 36.2, -135.4, 45.0, -113.8, 43.4, -111.9, 44.2, -108.5, 51.0, -93.1, 46.8, -91.0, 44.4, -86.6],
      [8, -243.6, -17.9, -248.6, -19.1, -248.6, -44.1, -231.8, -47.5, -234.2, -60.0, -232.6, -61.9, -232.6, -72.5, -248.6, -74.9, -248.6, -99.4, -202.4, -102.5, -199.0, -96.0, -199.8, -86.9, -204.2, -84.5, -204.6, -78.2, -206.8, -75.1, -217.2, -74.6, -218.2, -71.5, -214.8, -70.8, -213.2, -67.4, -211.2, -70.8, -202.8, -71.8, -196.0, -71.8, -194.0, -66.9, -175.2, -69.3, -172.2, -56.6, -181.2, -55.4, -186.8, -61.2, -198.0, -51.1, -210.8, -51.1, -213.6, -55.9, -215.4, -54.2, -213.4, -51.8, -218.2, -50.4, -217.2, -46.8, -201.6, -47.3, -200.2, -45.6, -198.6, -35.0, -199.8, -21.1],
      [8, 57.6, -14.1, 53.2, -22.8, 49.6, -16.0, 45.6, -16.0, 37.2, -20.8, 34.0, -18.4, 30.0, -19.4, 28.6, -21.1, 30.6, -23.5, 25.0, -35.5, 43.6, -42.9, 46.4, -46.8, 51.2, -48.2, 61.8, -22.0, 59.8, -19.1, 61.4, -17.2],
      [8, -82.0, 17.1, -85.4, 15.4, -86.0, 10.9, -87.6, 12.8, -89.0, 11.6, -88.6, 5.3, -85.4, 3.9, -86.8, 1.7, -88.8, 4.1, -90.2, 2.5, -88.4, -0.7, -85.8, -0.4, -86.8, -3.5, -89.4, -2.8, -89.0, -31.6, -72.8, -33.8, -69.6, -12.2, -51.0, -11.5, -50.2, 13.0, -56.8, 15.7],
      [8, -153.6, 21.9, -158.2, 20.7, -161.0, -28.3, -158.8, -30.0, -131.2, -30.9, -129.0, -22.5, -130.2, -12.9, -124.6, -8.1, -124.6, -1.9, -132.6, -0.9, -131.6, 1.7, -129.2, 0.8, -127.8, 2.9, -132.2, 7.3, -131.8, 19.3, -134.8, 21.0, -144.4, 18.1, -147.2, 21.0],
      [14, 224.0, -10.7, 220.6, -12.9, 222.0, -17.5, 282.5, -29.5, 337.1, -26.4, 336.1, -23.2, 278.9, -20.4],
      [14, 349.6, 29.9, 214.0, 55.5, 206.2, -4.6, 341.8, -30.2], // the gym
      [6, 416.9, 15.2, 413.5, 13.5, 411.5, 7.8, 412.5, 5.6, 454.5, -7.9, 484.3, -8.1, 483.7, -0.2, 458.1, 1.3, 456.1, 4.6, 441.3, 10.9, 432.1, 12.8, 427.7, 11.4], // the north stand
      [8, 28.4, 28.6, 9.8, 7.8, 25.2, -4.0, 44.4, -1.1, 45.6, 6.6, 52.0, 1.7, 56.2, 6.3],
      [5, -115.6, 21.0, -121.4, 19.8, -121.2, 11.4, -99.8, 11.6, -103.6, 17.1, -110.4, 14.7],
      [10, 386.9, 62.3, 359.7, 51.7, 359.1, 48.1, 363.1, 39.0, 360.7, 35.6, 369.7, 23.4, 377.7, 17.1, 380.1, 16.6, 382.9, 19.5, 394.9, 14.2, 405.1, 31.8, 393.7, 38.7, 389.5, 39.0, 388.7, 44.3, 392.7, 48.6], // Heritage Hall
      [8, -166.8, 114.2, -171.8, 113.0, -170.6, 92.3, -172.6, 89.9, -172.6, 80.3, -174.6, 77.9, -174.6, 56.7, -183.0, 54.8, -182.8, 39.7, -162.4, 37.3, -160.4, 41.6, -149.2, 42.1, -98.4, 39.2, -96.6, 41.4, -97.4, 52.9, -89.4, 51.0, -88.2, 53.9, -90.4, 57.0, -92.0, 55.1, -97.0, 55.8, -96.6, 69.2, -94.0, 71.4, -88.4, 70.4, -85.4, 76.4, -88.6, 79.8, -87.4, 84.1, -89.6, 88.2, -93.6, 83.9, -94.2, 88.0, -96.8, 89.2, -101.8, 83.2, -101.8, 77.9, -108.0, 74.8, -110.2, 76.9, -110.4, 84.9, -119.2, 86.3, -122.0, 76.7, -121.0, 108.6, -122.8, 112.2, -136.0, 112.7, -138.8, 109.4, -140.4, 110.8, -144.8, 107.9, -150.8, 113.7, -160.8, 113.7, -165.6, 108.4, -167.4, 110.6, -165.8, 112.5],
      [14, 382.4, 67.0, 376.9, 206.7, 355.9, 205.5, 361.3, 65.8], // the grandstand
      [5, 74.0, 137.2, 72.0, 135.3, 68.0, 137.2, 65.6, 133.4, 61.6, 135.3, 61.0, 130.2, 62.4, 129.0, 66.0, 132.4, 68.0, 130.5, 69.6, 132.4, 70.4, 126.6, 74.0, 131.9, 78.4, 127.6, 83.0, 128.3, 84.2, 130.7, 82.4, 132.9],
      [5, 38.8, 155.9, 35.2, 155.0, 31.4, 149.0, 35.6, 145.4, 37.2, 149.7, 39.6, 148.7, 41.6, 151.1, 59.6, 140.6, 64.4, 135.3, 66.2, 137.0, 63.2, 143.5, 58.4, 143.5, 56.0, 147.8, 52.8, 147.3],
      [9, 193.2, 249.6, 184.4, 237.1, 170.0, 246.3, 143.4, 201.3, 170.4, 184.8, 205.0, 241.7], // warehouse
      [8, 340.9, 229.9, 336.7, 227.8, 337.3, 219.4, 335.7, 219.8, 330.5, 213.6, 323.5, 211.0, 324.9, 203.0, 345.5, 204.2, 343.5, 211.0, 343.9, 223.4],
      [6, 491.3, 310.8, 492.5, 262.8, 512.6, 263.5, 511.4, 311.5], // building 4
      [5, -10.8, 271.3, -25.6, 282.6, -29.5, 275.2, -14.7, 263.9],
      [5, 222.2, 307.9, 205.7, 317.8, 200.4, 304.9, 216.8, 295.0],
      [5, 217.6, 336.1, 213.0, 328.2, 214.0, 327.0, 230.8, 317.4, 232.4, 314.0, 234.0, 315.4, 243.6, 309.7, 246.2, 311.3, 246.4, 319.3, 243.6, 313.5, 241.4, 315.7, 244.6, 319.5, 241.6, 322.2, 239.8, 317.6, 237.6, 316.9, 236.6, 318.6, 239.4, 322.4, 237.6, 324.6, 234.2, 324.8, 235.8, 322.4, 233.6, 319.3, 230.2, 322.4, 232.6, 326.2, 230.4, 328.9, 226.8, 330.8, 225.2, 324.6, 221.0, 327.7, 224.2, 332.0],
      [9, 262.5, 415.8, 218.6, 341.5, 241.5, 321.9, 285.4, 396.3], // warehouse
      [8, -96.2, 368.1, -44.6, 328.9, -28.5, 359.5, -80.1, 398.7],
      [5, 213.0, 359.7, 203.1, 343.7, 209.0, 338.3, 219.0, 354.3],
      [5, -112.6, 382.8, -88.6, 413.6, -91.6, 417.0, -115.6, 386.1],
      [8, -105.2, 428.3, -121.8, 406.5, -121.0, 405.0, -128.6, 397.3, -122.0, 389.9, -108.6, 406.0, -113.4, 410.8, -102.2, 425.2],
      [9, 264.9, 498.5, 259.5, 492.5, 242.2, 461.7, 247.8, 457.4, 246.2, 455.0, 248.0, 452.8, 274.1, 437.0, 278.1, 435.5, 280.9, 438.4, 300.1, 427.4, 310.1, 443.2, 315.1, 443.0, 313.5, 446.8, 318.7, 449.2, 315.5, 453.1, 321.9, 463.6, 309.9, 472.3, 312.3, 476.6, 311.3, 478.8, 306.9, 473.0, 299.9, 478.0, 301.9, 481.4, 300.5, 483.1, 297.3, 478.8, 292.7, 482.4, 292.5, 485.5, 290.1, 483.1], // Receiving
      [5, 323.8, 487.6, 328.5, 498.7, 310.7, 509.4, 306.1, 498.2],
      [15, -1.2, 98.1, 106.8, 40.4, 144.4, 113.4, 35.6, 155.7], // Gateway Parking Structure
      [13, 189.2, 107.7, 280.5, 107.7, 280.5, 251.8, 266.9, 251.8], // Champions Parking Structure
      [8, 184.4, 251.8, 206.8, 240.3, 221.2, 271.0, 195.6, 283.5], // the grey-roofed warehouse
      [7, 386.9, 67.3, 405.3, 67.3, 405.3, 206.6, 386.9, 206.6], // the grandstand, its seats
      [5, 503.7, 76.9, 515.7, 76.9, 515.7, 221.0, 503.7, 221.0]], // the east bleachers
    w: 338, h: 444, T: [3,  0,  0,  3,  -249.21,  -345.8],
    rle:
  'd19gd3cd6c2a3cd2c2d4cacd4cd5ca4dcd5a3ca9c2f2a10ca3c2a14f4a9c3a4e7a20b26a8e7aca40c9ac6ac4a5ca4cacac7a10c7ac4acac7' +
  'a18d9c2d8gd2cd5a6c2d4c2d2ca2cd7a7d6ca3c2a8dcf2a13c4ac2a10f4a10e13a15c3a2b26a7e5a13ca11ca19c6ac5ac4a3c2acaca5cac7' +
  'a11c8ac3ac8aca16cad2cad10cad10aca3ca4d4c2d3c3d5aca6d5cda4ca9d3f2a12c3ac2a4c2ac2a3f2a10e14a7c11a2b26a17ea7ca17c2a' +
  '13c8a2c5a4c2acaca4cac4ac2a5ca2ca2c4a2c13a23dca2d9a3cd7a8cad3cd3c2dcd6a5cda2d4a17d4f2a9c2a3caca5cac2aea12e15a7c6a' +
  'c2bc2a2b25a6c3a3c2a30ca14cac6a2c4a12c2a3ca4c2a5c2aca3c2a2cac4ac3aca29d8ca3cd5c3a3c2a2d3cacad2c2dcd5a2cac2d6a18d5' +
  'f3a7ca2ca4ca7c2aea12e9a4ca8c4a5ca5b24c4a2c4a2ca3c2a43ca3c8a5c4a6caca9ca6c6a2cac2ac4a29d9ca3d4a7cd5a2ca4d8a4c2d6c' +
  'a10d2a7d2a3c2a7c2aca2c4ac3aca11c3a4e3a3c3a6c2a4c3a14b16cbc3bc4a2c2bca6ca26c2a21c7a6cac2a12ca3c4a3c2a3c8ac3a29d10' +
  'ca2d3a10d4a6cad6cga5d4c2a9cd4c2a9c2aca7c3a2c8a3c2a6c4bc4ac2a9ca2caca21b10c3b5c3bc3a2c4a5ca15c2a21ca12c3a24ca4c3a' +
  '2ca6c2ac2aca2c4a22ca3d5cd10ca9d4c2a3ca4d4ca4ca2d5ca9d5caca21ca6ca2c2a2c3a2c2a3c5a11ca2ca7c2a6ca16bc3b3c4bc6bca2c' +
  '4a3ca17cacaca4ca16ca9c4a6ca3ca12ca6c2acaca7c6ac2a27d5cd8ca5c2a2d3cac2a2c2had7c2a2cd4a2ca2ca6d5caca12c2aca8c2ac3a' +
  '4c3a5ca8ca12c2a8c2a13ca8c2b3cbc3bc5ac3a3c4a21c5a5ca27c2a5ca3ca5ca7ca3ca2ca3c3a6c5a3ca24ca5d9aca4ca2d5acacaca2d9c' +
  'bca2d4ca4ca5d6fa6ca2c4a2ca11c2acbc3a2cbca3c3a21cd2a6caca18c6b2c11a4ca3c4ae2a11ca31ca13c2a3cac2a2caca9c2a8ca11ca3' +
  '1caca4d8a7d5ca4c3d5c2d4c2d5a2ca5ca2d4f6acacacaf10aca8ca2c4a3c2a2ca11c4aca7d5a24c2b7c6a13c4a18c2a8ca2c2a30cac3a2c' +
  'a2ca9c2a56ca2d4cd3achc2ad4cda3cacd6c2d2cd7c2a3ca5d4cf6c6f12aca8cacac2a2ca2caca11e4a5ca4d6a23c2bcbc6a3cgea46c2a26' +
  'ca4cac2aca14c2a10ca13c2a28ca2d4c3d3cd6aca3cac2d5c2a2c2dcd4acacaca5d6cf3cf20caca18caca11e10a5d5acga21ca9ea13ca36c' +
  '2a23ca14ca14ca9cac2a10c3a13ca14d5aca2c2d6aca4c2a2d5a8d6a4ca5d3a5c2fc2f10e2f7a8d2ac3a7c2a12e10a7d6caca29ea12c2a26' +
  'ca8c2a29ca5c3a39c4a27d3ca4cd6ca6c3d5a8d8a2ca7d3a6cf10a8f2ef2a6d3a4ca6c2a6ca5e10a8d3ca26fafa15c3a27c2a7ca80ca21c2' +
  'a6da4ca2cd5ca3ca2cd5aca6d4c3d4a18f10ea4ca3efef2a5d5a2caca4c2a13e9a9d2a3ca6ca3e3a10f5a13c2bc2a28c2a4c2a28ca17c2a1' +
  '0ca11ca32ca9ca3d3cd3a2c3a2da2daca3c2ad5acacd4a8c2a5fa2f12a3c2a2ef5ca3d5ac2aca19e9a9d2a3b2a2ca2e7a5f2af6a3ca4ca5c' +
  'b2c2a28c3a3ca47c2a10ca52ca2cd4c3d2a2cd5a2ca3ca2d5a3c2d6a10caf11cac2f2a3c3af6a2ca2d6a3ca9c2a7e9a14b2ae11a5f6efa14' +
  'cbc4a15ea14c5a47c2a64cd6c2d4a2d4a5ca2d5a4c3d2c2d3a10f3e2f4e2ca3ca7ca10cad7a7e7a3c3a5e5a14b2ae12a4f8a7ca5c2bc4a15' +
  'ea66ca5ca11ca3ca42d4cdgd3c2d7ca6d5ca3c4d3c2ad2a3f2afa2fe3f6a2ca6c3a10ca4d7c2a5e9a4f2a5e3a12c2b2ae12a5f2a10cac5a3' +
  'c5a19e2a58c3a21ca41d5c2d4c2d6a4ca2d5c2ga2cd5ca4d2acaf5af4a13c3bca12ca3d8a5e9af5a2f2e4a14b4e11a5f2a7ca9ca3c4a22e2' +
  'a55c2aca20c2a40d3cd15a4cd4acaca4d5a4c2d3a2f2e3f5a4c2a7c3bca10f2ca3d7c2a4e9f10e11a6cb4e12a4f2a5cac2a3c2a2ca2cac4a' +
  '25e2a53caca62dcdcd16acad3a5c2a2d3c2a6cd3a16caca6c2fc2a2f3a5f2a5d6c2a4e9f10e11a3ca3b2cbe12a4f3a2c6ac4a5c4a30e2a6c' +
  'a43c3a62d13cad10a6cd5a9d5a7ca8cf20cf4a2cad6a6e9fef8e11a7b2cb2e11a5f2c6aca47e2a47c3a10c2a50d11ca3d8c2a3cdad4a5c2d' +
  'ad7a6c2f35a3d7a4e10f7ef2e11a6b3c2be11a4f4c2b2a42ca57c2a13ca48d12a3d6cd2cacad4c2a7d11a2c5f17a3f14a3cd7a4e10f10e11' +
  'ca5b6e11a5f3cb5a3ca2ca15ca16f2a2ca69ca48d10a5d6cd3c2d4cgca3ca2d6cd5a2c3a3f16ca2f14ac4d7a8e4f7ef3e11a6c3bcae12a4f' +
  '4b5a2c2a11ca6c3a14f5a118d8a5d9c2d5ca4ca3d6cac3d4a6f10ef6a3f14a2c2d8a3c2a8f3ea4fe11aca5cb3a3e11fa3f4b5a23ca15f8a1' +
  '15d7ca3d16c2a5cd7c3ac3d4a6f10ef6a3f8c2afca2cac2d8a10ca3f2a5e11a2c2a4cac3ae11f2a3f3cb3cea22c2a17f5ac4a110d7a2d5cd' +
  '10a6ca2d6a2c3a3d6a2ca2f17cac2f4c3bca3c6d8a4c3a2c2a4ca13e3a11c2ae11f4a2f3b3ce7a14e2a22f2c6a38ca12c2a56d13c2d6cdcd' +
  'ca3ca2d8a6d4a2d2a5cf6ef3c3ac3a2c3f4cbca3c4acd9a3ca7c5a6ca20cae13f2a2f3b4e7a14e7a18fac6a37c5a2ca3cac2a3ca52d11cd8' +
  'c5a5d11a5d2a5d2a4c6f4c4a8cfc3b2ca4cd2cd11a17caca16ca4c2a2e11f3a3f2b4e8a4ca8e9a18c6a36cac4a3ca2cac2a56d20c2dc3a2d' +
  '13a13da6c4a4cac7a2c3ac4a4c3d16ad11a27c2ae11f2a4f2cb2ca21eae8a18c3aca38c4a2ca3c3a57cd8c3d3a2d3a2d13a32c2a2ca18d42' +
  'a9ca8c2ae11fa5f2a2b2a6c2a7faca2c3ae7a3e3a13ca41ca2ca3cacaca58cd6c2dc4a3d3a3ca7c2a6ca37c2a6da4d42a21e12a5f2a5c2a4' +
  'ca6f3a3cac2a3e4a3e6a51ca2c2a5c2a6c2a51bc6acdcd2c2a3d2a4ha6c3a4cacac6aca13d3ad7a2d4a4d3a2d45a6ca13e11a8c2a3f4ea4f' +
  '7a3ca12e9a37ca12c2a7c3a3c3a51b3c6d4ca8c4a34d77a17e11a7f10a4f8a15e13a34ca20cac3a3ca52b4c2d3cd3ca2ca43d25a9d26fd20' +
  'f3a8cae11a6f9e2a4f5a21e10a35ca21c3a56bcb2c2d2caca38cac5ac3d24a11f8d16f4d20f5a5ce8a9f5e6a2c4fa2ca23e7a50ca7c2a56c' +
  'a5c2a14c7acac3ac2a2c3a13cd6a8f11a9ca2c3f6d11f9d22f3d2a3cae3aea2ca8f4ae6a2c4a30e3a27ca3c2a13c2a5ca63caca3c4dca10c' +
  '2d4c14a7c3e4c4d3a7c6ac4fc3d3a2c3a4c4f3d10a4d14ad17a20f4cae6a2c2a50caca2ca6ca13c4acac2a3ca63dc4acd2cd2a9c7ac5dc3d' +
  '2c2a7e8fcd4a3c2a3c2a5cf3cdcd2ca5c3ac2b2cf2d9a6d7a3d2a4d16a19f4a6ea7f2a44c2bca3c3a18c2ac3acacac4a8c2a51dcdcac2d5a' +
  '9cd2c19a6e8f2cd3a3c2a2c5a3c5d3c13bc2f2da2d4a7d2a3d2ca3d3acad3a2d14a18f3a7fa5f2a44cb3ca15c5a4c4acac2aca2ca8ca52d2' +
  'cdcdcd2c2dc2a5cac3dc2a2e10a10e8fc2d3a3c4b2cd2ca2cacd2cdcac2acac3dcdc2a2ca4d4a8da3d3a5da3d3a3d2a3d10a5ca10f18a39c' +
  'a2cacb3ca15c3a11c2a3c2aca61d4cdcd3c2dcda2d3acac2a3e15a6e8fc2d4a2c2ac6aca2cdcd4a8d5gca6d4a5ca2dcacd3a4da4d2a4d2a3' +
  'd2a2d9a16f15a41c5bc2a15c2a3ca11ca3ca62d10c2d8aca3ca2e15a2c4e3f2e3fa3d4a4c2a7d23a6d4a7d2ca2d2a4d2a3d4a3d3a2d2a3d8' +
  'a2d3a4ca9f11a40c2a3c4a16ca4ca11c5a62d20aca4cae2a7e6a3e6f2e3fa3d7a9d3cd14a3d3c2a4d4a7d2a2cd2a4d3a3d3a3d2a2cd2a5d1' +
  '3a11ea2f9a39ca4c5a16c3a14ca66d17cd2ac5a2e2a6e7a4e6fe3fa3d11a6c2dc2a2ca2c5aca4d2a6d4a8dcacd2a4d3ca2d3a4da2cad2a4d' +
  '4a2d8a13f9a38ca6c4a17ca82d17cd2acac3a2e2a6e7ae8f2e3facad5a2d8a3c3a7c2a8d2a7d3a3ca3d2cacd3a3d3a9d2a4da5d2a5d7a14f' +
  '7a38c2a7ca7c2a22c2a69d7c7d3cd2a2cdc3ae15aea4e8facad3a8d7a3ca5ca2cac3a3d2a7d4a5d3a4d2a4d3a4ca3d2a3d2a3ca8d7a13ca3' +
  'f4a38ca16c3a3ca8c3a6c2a69d14c3d3a2c3a4e14a6e8facad2a9ca2d6a7ca4ca3cad2ca6d3a3ca3d2a8cad2ca6cad2a2d3a13d7a17f2a38' +
  'ca18ca3c2a7c2a2caca74cd6cd12a3c2a3ca14ca2c2ae5f4aca2dc2ac2a2c4a2d11a3ca6cad2a7d3a19d3a6cad2ahd3a3ca5ca4d6a20ca36' +
  'ca18cac4a7cacac3a74cd19ca3ca2c2a8ca5ca3cae5fef2ac2adc2ac4a6f2d12a2ca4cad2a2ca4d4a10ca7d2a9da4d2a15d5a21c3a51c5ac' +
  'a3c2a3c3a77d20cac4a2c2a11c3a3cae5fefa2c2ad2c2a4e4a2cf5d9a3ca2cad2caca4d4a18d2ca7d2a3cd2a15d5a3da2ga18c3a47c4aca3' +
  'caca4c2a77d15cdc2dcac3aca20cae5fefa5d2c2ae7a2cf8a3d4a6fd3aca4d4a8ga9d2a9da4d3ca4da2ca5d9ca23c3a44c3aca5ca84d3ca2' +
  'd7cdcdcad2a2caca12c6a3cae4f2efeaca2d2c2ae7acacf2c5a5d3aca3fd2c3a4d4a8ca8d2a10d2a2d4a4d3a7d10a26c3a42c2aca90c4a15' +
  'd2acac3a10c7a3cae4f4ea2cad4ae8a2cf2e3a7f2d2a3f2ad2ca5d4a18d2a9d2ad2cd10a2d2a2d8a31c3a14ca26c2a96c8d3a2d2aca3c2a5' +
  'c4ae5a4cae4f2efea2cad2c2ae8a2f2ae10f2d2a3f2ad2f3a3d4a20caca6d2a2cd5cd9a2d6a36c3a130d11cd6ad2acac14e5a4cae4f2efea' +
  'c2ad2a3e8a5e10f3d2a2f2ad2f3a3d4a13da16da2d6cd17a40ca76c3a49d19cdacac2a9e8a6e4f2e3a4d2a3e9aca2e10f3d2acfeaf3cfa3d' +
  '4a7dca3d3a15d2ad25a116c2a50d21a4e18a5cae3f2e3ac2ad2a2ce9ac2ae9f4d3af2af2c2fa3d4a7d2a3d2a15d2a3d24a46ca14c2a105d1' +
  '6c2d3a3ce18a2c4ae8a2ead2a3e9ae9a3cf4da5ca2cfa3d4a7da2cada15ca5d26a60ca4ca100d14c5d2a4e18a5e10a2ead2a3e7ac2fe8a3f' +
  '7a2ca9d4a6d2a4d2a19d12cd15a116c2a47d16cd4aca2e28f3e2a5d2a2e10fe6a6f5d2a4c2aca3d4a5d2a5d2a16dacd13ad15a164c4d10c2' +
  'd5a4e7a6e6a6e3f3e2a4d3a2e8f7e6a3cf3d2aca9d4a5cd2a11d2a8d3ad6a2d5ad3a2d7ada165d14cd6acacae6a4eae15f3e2a4d3c2e8f11' +
  'e2acae3f2da11d4a5d4a8d4a8d3a76c2a116d21acaca2e5a6e11ae8aca2d3ae10f4c4f2efe7fd2a10d4a6d3a8d4aca7d2a63ca13ca68c3a4' +
  '5d7cd9c2d2a7e16f5ae8a2ca5e10f4c2d2cfe7fefd4a8d4a7dcaca6d3a8cad2a64ca81c3a45c5dcd2cdca2dcdc3daca5e2a10f6aca2e8aca' +
  '6e11f4c2de10afd4a8d4a7da10d2a2ca7d2a9d3a181c4a2c2a12d2aca3ca6e2a9fa2ca11c3a5e10f4cbcae9a3d2a9d3a7d2a11da4d2ca7ca' +
  '6d3a193c7d3aca2ca6c10a13cac3aca3c2e2ae8f4cfce10a2d2a20d2a15d2a9d3a3d2a52ca7cfa121d21a3cac3a2c2a24c3a5ca4e8f6cbe9' +
  'a3d2a20da15d2ca9d2a3d2a60cfa114ca6d21aca2c2aca42e8f4cb2e10a2d3a18d2a6ea8da11da4d3a60fa114d26ca2ca8c2ac6ac3a9caca' +
  '9c2a4e8f5bcbe9a3d3a17d2a15d2a4d2a4da4d3a59cfa114d7cd2gdcdcd2c2dc3d3ca6cac3aca22c5a7ca2cae8f4b3e10a3d3a33d2a3d3a4' +
  'd2a3d2a61f2a108ca3d3cada8cacd4cacd2a4c4a32c4a5ca4e8f4c2be10a5da38d2a5d2a4d2a60f2a104c2a4d5a6c2a5c2d2cac2dca3ca2c' +
  'a38ca5ca3e8fcf3b2e9a5ca18ca19d2a3cad2a4d2a60f2a103ca3d6a8c3a2c4d3c4bca2ca15c6a19c3a5ca2e8fe2f2bce8a4caca12caca23' +
  'd2a3ca7da168d6a7d2ac9d2c6a2ca8c11a22ca7c2a2e11fcb2e9a3c2a11c3acacaca17cd2a10d2a59ca101ca3d6a7d5ac4d3c8aca44caea7' +
  'cae11f2cbe9a2c3a7ca3ca3ca10ca10ca12d2a158ca3d7a7d5ac18a45ca9c2e2ae7f4e10ac2a53da155c2a3d6a9d5a2c3ac2a8e3c2a16ca2' +
  '8c2a3c2a3ca4e5ac2f2efe9a2c2a17c2a12ca5cada2ca7da2ca151ca3d8a6d9a2ce16aca12c2a3c3a32ca3ca3e3ac2f6e9a23ca18d3a4d2a' +
  '3d3a58ca62c2a25ca5d7a7d11ca2e4fe2ae8a14f11a29ca3c3a3c2f7cae9aca10c2a28d2a4d2a3d3ca57ca3c4a54ca2ca20c2a4d8a9d5a4c' +
  '3a3e4fe11ac2a3ca7f11a30ca3c2aca3f7ace9a2ca15f2a22d2a2cd4a3d2a52ca4c2ac2dc3a54ca26d9a7d7a8ca3e15a2c4aea7f9a36c2ac' +
  'faf8a2e7a4ca8ca5f4a12ca8d2a3d3a4da53c2a5c2d2c4a54c2a20d9a8d6a16e15a2c3aca13f2a35ca3caf7a2c2a3e5a4c2a7c2a2c2af4ac' +
  'a19d3a3d2a4daea51cac2a3c8a64ca8d9a11d4a18e15ac6aca51f7a10e4a6ca7c7f3a9ca5ca7d2a3da4d3a32ca21c3a4c2a72d10a11d5a9f' +
  '2a10efe13c3bc5a48caf8ca5ca12c2a6cbc3acf4a13ca8d3a2d3a4d2ca19ca2ca3ca2ca2cac2aca2c2a2ca2caca2c4a2ca2c3a48ca17d11a' +
  '11d6a10f3a5c3a2e15ca2c2b3ca48f6acfa7ca5ca13c3a5f4a3ca3caca3ca8d3a2d3a3d2aca10ca2ca5c2ac2a2ca22c6a4c5a16ca2ca23c2' +
  'ac4a10d13a15dada9faf3a7cbc3e10a5ca3cb2cbc2a2ca39caf8a2ca11cac15a3c2a3fa9caca8ca8d2a4d2a9ca11ca32ca7c4a4c7aca3ca2' +
  'ca23ca2cdca6d10ad2a14ca7c3a4ca2f3a5c3acbcb2a6e4ac3a6cbcb2c2aca5c4a31f2a43caf2a5ca30da12ca11d29a27ca2caca14ca12d1' +
  '7a17e2a7c4a4ca9c2a2cbc2ba6e4aeae5ac2b4cb2ca17c6a42c8a7ca7fa5ca9ca6ca14ca14dad57ad2a2d2a23d21a5ca8d4a13c5a18b2cba' +
  '4caefe2ae14cbc3a22c2a3ca22ca4c3a10ca3ca14fa5ca9ca17c2a2ca9d23a14d53a3d12a3da6ca8d8a7caca4cbc2a13ca5cb3a6efe2ae14' +
  'cb3a10c2a2c2a7c2a2cb2cbc2aca21ca7c2a2c2a13c2af3a4ca3ea21ca11d19f9a13d12a7d14a3d11a2d4a6d2a11c2a8d3ad6a6c2a3c2a5c' +
  '3a9c4bca3c2bc2a5e5ae8bcae3b3ca6b3ac2a2ca8c2a3cb3a31c2ac6a16f2a3fa4ca5ca23d11ad2a7f11d8a3d13a8d11a7da2da21ca14d11' +
  'a7ca2ca20c7bca2cb3c2a6efe2ae7b2c2ae2b2ca7b3a7ca2c8ab5ca16c2a14ca17ca3f2a2f2a19c2a2ca6d13a4c2a8d34a3da2d11a25ca13' +
  'd5a3d12a2c3a4ca20cbcb6c9a6e4a3e5b3cab3ca5c2ab3a2c5a12cb4ca29ca2c2a3c2a11caca2fa2f2a4caha10ca2ca6d10a15da2d54a35d' +
  '9a3d9c2a9ca20b11c2a4c3a2cae4a2c4ac4a2c3a6cbcbca2f7a11cb4ca27ca5fa16ca3f2a2f2a3c2aca18d6a12d13fdadf15df5dada5d23a' +
  'd20a11d3f6ca2ca3c6a8c2a16c4ab10ca7c5ae4ac2a3cbc3ac2a8c3a5f5g8a4b6a25cac3af3a4ca11ca4fa2f2a4c2a5ca8d11ca10d6fdf8a' +
  '5fa4f10a12f13af6d2ad20a4faf9a5ca3ca17ca14c4b2ac6b2c2a4f4e16b3c2ac2a16f4g9a4b6a25c2fcf4a2e3ca12ca3fa3fc2a2ca6ca7d' +
  '6a4c3a4d3a3f10a16f9a22f3a2f40cfc2a5ca19c3a13c2b4ca7ca6f5e16bcbca3ca16f4g9a4b6a24c2f7e5a2ea8ca4f3a11c2a7d4cda6d9f' +
  '9a20f8a16f2aca2ca3ca2c4a12f4a11c11a7c4a4ca5ca5c3a13cb6ca13f5e5fe10bc3a2c2a3ca11f6g7a6cb2c2aca23f6e7aca15fa10c2a6' +
  'd7a5d7f8a27f3gfa18f2a4ca3ca2ca4ca3c3aca3cf2c3a2ca2c11a24ca4c4a13cb6ca3ca9f5e17c4a4cac2a9f7g7a12c2a22f4e10ca12ca1' +
  '1c2a4d9a6d5f6a44g2a9f3ca2c2a15c3a3c4acdca2ca2ca20ca2c2aca6ca5c4a12cb6ca3ca3c4a3f4e17cbc4a2c4ac10f5g7a3e4a5ca7g2a' +
  '13cf4e10aca19c4a6d5a10df3a2fa60f2a28ca3c3aca12ca14ca9c2ac3a2ca13c4bca3ca3c6a4fae17c5acbcb3a4e7f5g7a2e5a6ca6g2a13' +
  'cfef2e11ca5d2a10ca2ca6cd5a2f4a4f4a23c2a11c8a20f3aca2ca25ca13ca2caca9c4a4ca5cacaca3ca6c4a2ca3b2ca7c3aca7e15aeac2a' +
  'c3b4cae10f5g7ae6ca13ga6ca7f5e10ca5d2a11ca6cd7a2f9a9ca10c3a2e22a11ca8f3ac2a2c9ac2a13ca2ca2c3a2ca3c3a2ca11caca5ca1' +
  '7cb3c4a3ca8cbc3a2ca4e15a6c5bcbae10f5g7a2e5a7ca6ga15f2efe10aca4d4a5caca11d6af7a17c3a3e23a2ga2ca14ca2f3a17c2a10c2a' +
  '2c4a2ca4c2a13c2a2cac2a8ca5ca6cb3ca16c2a4c2a3e12ae3a6ca2cb3ae9f6g8ae5ac2a11ga13c3f3e2fe4ae2a7d3ca4ca6ca6d6af4a15c' +
  '3a2e12ag18a19f5a9ca2caca3cf4a16ca2c3a11ca5c2a11ca3c3a6cb3c4a9c3ac2a9c3a4c7a12b2caea2e3a2e2f5g8ae5a14ga13cbc2f7e2' +
  'a2eac2a6d2a11ca6d6a20e10ga2g6a2e18a17f4aca4ca3ca4cacf5a3f2aca11c3a2caca10c2ac2a16c2a7cbc3b2c3a5c8a4ca3c4a3c2d3c2' +
  'a13bcaeae8f5g8ae5a2c5a7ga13c3f10a4caca11ca2c3a2ca3d4a17c3a3e5ag9e25a12ca5f4a3ca10f14a13c2a2c3a10cbc2a5c2a10caca6' +
  'ca3cbc3a6c4b3c2a3ca3c5a3cdcdc3a15e10f5g8ae12a7gfa14f11a4ca10da5dca6d3a23ea2g6ae5f3e24a18f4a6f9a9cf3a16c4a11ca7ca' +
  '20ca4ca9c5b2cac5a3c3a5cd2ca17e11f4g8e13a6g2fa9c3a2ca3c6a4ca10d3a2cd2ea4d3f2a17c2a3c3g2ae13fe23a17f8a3f7c2a2ca4e3' +
  'f3aca15caca56c3dc9a9d6a11c2a3fe4fe5f5g8e13a6g2fa10c2a4ca11cac2a6d7hd2a2d3f3a17cf2g2a2e18fe2fe20a17f15c2f2e11f3a3' +
  'c2a11c3a34ca9ca12cd3c5ac3a9d6c2a8ca2ca2fe4fe4f6g8e13fa5g2fa9ca6e2a9c4a5d15f4a14ca3cf3e19fe25a18f9a2c2f2e14f3a16c' +
  '4a12c3a18c2a8ca7f2a3cd3c2ac2a2c2a8d7ac3a6ca2ca2fe4fe4f6g5fg2e13fa5g2fa15e8a8cdad16f2a16ca4g2f2e19fe25a18f6a6e10f' +
  '10a2ca14c2a13c3aca30c4f2a3c5aca3c2a6ga2d3cd3aca13f2e4fe5f12ga2e11fa5g2fa13e10caeaca3cd18a12c3a10f2e19fef2e22a18f' +
  '5a3e10f15a16c2a13c3a22f2a8cacf4a4ca2c2a2c3a6ga2d7ac2a12f2e4fe4f9a2f3a2e11fa5g2fa8ca3e11ae3ca3cd17a9caca2f2a11fe2' +
  '1f2e22a6ea11f5e9ae4f2a4ca3ca2f2a11cac3a14c2a5ca14ca2f2a8ca2cf4a10cbca6cac5d2a2cbca2cac2a5f2e4fe4f3a13e11f2a4g2fa' +
  '7c2a3e14c5d16a9c3a3f2a12f2e20f2e22a18f2c2f2e6f2e2f2aca3cac2a2ca2cf2a9c2b2c3a4ca8c2aca18c2a2f2a5caca2c3f4a8c5a7c2' +
  'd4acb3c2bc4a4f2e4fe4f3e3a2e2ae3a2e11f2a4g2fa7caea3e11fc2f3d4a2d11a8c4g2f2a7d4a2f2e19f3e22a6ea9c2fcf4e4fef6aca13c' +
  'afa6b7ca4c2a8c2a20c2a3f4a6cacf7a4c2bc2aca7d6ab10c2a3f2e4fe4f4e3a2ea3ea2e2a5f5a5g2fa7ca2ea3e9cfcf3d4a5d9a10g5fa4d' +
  '7a3fe44a15caef15aca16caf2a5b6c3a13c3a16ca3ca4f3a9f9a3c2acac2a8ca4c2bc2b6ca3f2e4f2e3f4ea18f4a6g2fa8ca5e8c2f3d5a7d' +
  '8a5ca4g5f2a3d8a2fe44a12ea2e4f11ca20cacf2a5bcb2c2aca14ca23f3afa8c2f10ca4ca6ca9cb2c2b5ca3cf3ea2f8a7c2a3c5a5ca7g2fa' +
  '10c2a3e5bc2df2d5a4c3a2da2d4a4ca5g5f2a3d8a2fe44a9ce9f8a28f2a6c5a30c2a7f2a3caca5cf11c4aca16c2b7ca2ca10cd4c3d3ac3dc' +
  'acd2ea6ca7g2fa5ca3ca7e2ac2d9a2cacb2aca3dca3c3a6g5f2a3d8a2f2e43a9e11f6a29f2a5c3ac2a14ca10ca2c3bc3a4f2a5ca4cf12c3a' +
  '4ca2e3aea7cac2b4c2a5d3a3cdcd24a11g2a5c2a12c2d11a2c2b2a5d2a3cg2f2a4cg5f2a3d8a2f2e37f6a9e11f6a28f4a4c3acaca24cacac' +
  '4a6f3afca4f2cf12c2a2ca2c2ae3aea9cb3cbc4a2c2d15ad6ad9a11g2a5caca5c2ac4d11a2cb4f2a3d3c2g3f2a5g6fa3d9a2fe37f5a9e13f' +
  '5aca26f4a4c3a29cacb2c2a2ca4f5ca3f15a2ca3c2bae3aea8d2cbc4b2cac3d11cdc2a3da9da14g2a3ca2caca2c3acdcd12a2cb2cbf3a2cd' +
  '2c2g3d2f2a5g5fa4d8a2fe24a3e10f4a9e4a3e6f5caca27f3a4c2bc2a29c3ac2ac3a2f5a4f14a3cacac3a12c2d3c2bc2b3c5d12cac2ac4a9' +
  'ea11g2a4c5a3c2acd14c2b3cbf3c3dc2g3d3f3a4g5f2a3d8a2f2e18a17f5a6f2e4ae3ae3f6ca30f4c2acb2c3a29ca2c3a5f24ac4aca8ca4c' +
  '3d2cdc2d2e7ac12a15d2ac3a9g2a3c3a6c3d14c2bc3aef3caecfg3d4f3a4g5f2a3d8a2f2e18a18f6a3f4e5feaef7c4a26c2f4ca3cb4ca22c' +
  'a8ca7f3af20a2cb2ca2ca10c2d2cdcdc3de10ae17a2d7aca12ga5ca5cacd14c2ac2f2eacfcae3f3d4a8g5f2a3d8a3fe18a18f6a3f4e2fef2' +
  'eaef6c3aca5f5a2f5a10cf4acac2b4a22c2a11c2a4fa3f2a3f14ac2bcbc3a11c2d4cbcbce28a2d5ca15ga10c2a3d11c2ac3f4c3ae4f3d4a9' +
  'g5fa3d8a3fe14f4a6fa11f6a6e3f2ef2e2f5c3aca3f4h9f4a9cf3ac3bca25ca12c2a4f2caf2a6f11a3c3b3a9c2a2c5b3ce29a2cda18g2a9c' +
  '2a3d10cd2cacf4cace7cfd5a8g5fa3d8a3fe9a4f5a5f8a5f4a8e7fe3f3c4af5h14f3a7c2f3ac4a10ca2ca25c3a3f2a2f2a4caf11a4c2bc2a' +
  '8c2a3c2bcb2cbce29a4cacda14g2a7c2a4d10c2dc3defc3ae4fe3f3d4a8g5f2a3d7a3fe4f5a5f4a5f10a3f3a8f2e2f5e3f2a6f4h17f3a2fa' +
  'c2f4a13c6a11caca5ca4cac2a4fa2f3a5f11c6bca9c5b3c2bcb2e29a4dad2a15gaca3c2a4d10cdcd6c3ae4f3e4cfad2a9g5f2a3d6a4f10gf' +
  'a2f6a4f10a3f2a9f3e2fefe3f3c2a5fh20f6c4f2a12c8a21cacaca5f2a2f2a6f10cb3c5a8cbc4b2cb2cb2a3e26a2cd5aca13g2ac2a2ca3d1' +
  '1c3fcf2dcace6af3e3a4da9g5f2a3d6a4f20a6fa2f10gf2a6f7e4f7a3h6b10h6f6c3f2a13ca3c3a23ca3caca2faf3a6f10cb4c3ba5ca2c2a' +
  '2cacb3c2bca4e25d9ca13g2aca2ca2d11cdc3f4c2ae4a4f3ea3ca3da9g5a5d5a5f19a9f14a4f2c6afef4cf3h7b14h5f5c3f2a15ca2c3a3c4' +
  'a12ca2ca6c2af4a3ca2f5cf4bcb2c3bca8ca3cacb3c3a3ce26d9ca14g2aca4d9cdcdc2f3c2ae4a4f6a4cahd2a8g5a5d3a6f8a3f10a7f14a5' +
  'f2ac3a3f5cf4h6b17h4f4c3f2ca2ca7ca4c6a2c2aca14c2a12f2a6f2ac4fcb4c2b2ca5g2a3c3a2b2ca3cacae26d2c2d5ca13cag2c2a2d6cd' +
  '3cd2cf4c2e5a3f9a3ca2d4a6ga19f7a6f9a4f2af5g3af2a5f3a7f10h5b19h4f3c3f2a6c2a4c2bcbc3ac2a2c2a12cac3a9f2af2a6f2ac5b8c' +
  '2a8cac3a11ce26c5d6a2ca11g3c2d8cdcbcd2f2c2a2e3f2caf6ef3a4ca2d4a19c2a4f7a6f10a3c2a8ca2c2ac3afa2e6cf8h5b20h4f3c2f3a' +
  '6c2a4c2b4c4a2c3a2ca9ca2c2a9f7a7c5b4c2bc2a4ce2a3ca2ca4caca4ca17e12a2d8a12cg3cd8b3c2defcae5fgf14aca4d5a5eca7ca9f7a' +
  '5f10a4c3a15ca4e6f9h5b21h4f2c2f2a6c5acb3cb4c2a2c4aca8c2a10ca3f6a6c6bcb5ca19c3acac2a4c6a7e4f2e6a5d5a14g2c2d6b2cbcd' +
  '2c2e4f9a2fef6a4ca2d4a5ea19f4a7f11a8ca4c2ac5a5e6f5d2f2h4b23h3f6a6cb15c6a2c2ac2a5ca2caca9f5a3c5a2c10a22c3a2ce11ae3' +
  'aeae3f3eae2a6d4a14cg3c2d5b2cb2c2ae4f9a5f7a4cad4a31ea3f11a2ea11d5a8e6fef3d2f2h4b23h4f6e2fa2c2b13c4a2c6a10ca4ca5f6' +
  'a2cb2cbc4bc2bca17ha2ca3ca2c2ac2ae16ae3fcfea2ea6d4a11d3acg3c2d3cbcagcae5f2ef7a5f8a3ca2d2a36f6a6e2a11d3a10e6fef3d2' +
  'f2h4b23h4f6e2fa3c3ac5b3c3aca5ca4ca6c2a4ca6f6a2cb2c2b2cb3cbcaca14ca2c3a2cac2acdcae16ae3f2caea8d6a4ca3d4a3g2acd2c2' +
  'b2c2e4aef11ca3f5caf2a4ca2d2a35f2a10e2a12d2a10e6fef3d2f2h3b25h3f6e2fa8c4b3c2a7ca4caca18f8ac5b2cb3c3a3c3a17c4ac3ae' +
  '5fe10a2c5a5ca4d6a7d3a4cag2c2d3c2ae5hfef10a2f5a4f6a3d2a47e2fa22e7f4gd2f2h3b25h3f9a8b9ca13c2a3caca6ca8f4a2c9bc2a24' +
  'bc2bcd2cae6f3e7a4c2a2c5a6d4a5d4a4d2cg3c4ae5fef11cf5a6gf6a16ea35e2fa22e7f4gd2f2h3b25h3f6e2a10cb2cb5ca12c2a5c2a4ca' +
  'ca5c2f4a4c2d2c4a5c2a11ca7b2cbc3dce6f3e7aca3ca4c3a7da5d5a4d3a2g3c2e5f14gf5a8f6a16ea37fa19ca2e7f4gd2f2h3b25h3f6ea1' +
  '2c3b6c3a17caca6ca4cf4a4c4bc2a8c2a4ga4ca3cac3b4c3ae6f3e4fe2a4cacaca2c2a5c2a5d5a3d4a4g2ae5f10e2f9a7f8af3a45f2gf2a2' +
  '2e7f5d2f2h3b25h3f6ea14cb3cb5acaca3ca3c2a4ca13cf4a4c4b2ca5c5a4gaca2c2ac2ac6b3cae16a5c4a9c2a4d5a3dcd2a4cge4f12ef13' +
  'cfgf10ef3ada2da30ca8f3gf2a22e7f4d3f2h3b25h3f6ea12cac2bcab5cac2a4c2a2caca4ca4cac2a4f4a2c6b2ca3cac2acba3ca2c2a4cac' +
  'dc2d2c5ae16a5f7a4c4a4d4a2d5a5e4f14ef18afa2fef7d5a36caf3gf2a19cfae6f4gd3f2h3b25h3f6ea12c2aca4cb4ca7c3a2ca3caca5c2' +
  'a4caf2ac7b2ca4cb2c3a14cd2cdc2bcac2e3fe12a5f7a3c2a6d3a3d4ca6e5f31a4ef5ef3ad4a19ea13ca3f6a20cfae7f3gd3f2h3b25h3f7a' +
  '12ca8cb3ca4ca3c3a8ca9ca2fa2c9f2a3c4bca6c4ac5dcdc2bc2dce2ae5d2e4aea2ca3c4a4caca4d3a3d5a9e4f30a4ef10a2d4a18ea12c3a' +
  '3f5a20cfce6f2gf3d2f2h3b25h3f7a13c3a7cb2c2a3ca4ca14ca6f2ac9f2a2cbc3b2a4caca2c2ac4d3c3ac3ea2e2aed2cd2ea2ea8c2a5cd6' +
  'a4d5a6ca4e4f5ef9cafa2f9a2e2f10a3d5a13ca14c3f3af4aea6ca13cfce6f5d3f2h3b25h3f6ea6ca12c2ac3b3ca4ca2ca15ca6fac8f4ac4' +
  'b3a6c9dc3aca4c9dcdca2cac2a4caf3a3cd7a4cd3a6ca4ce5f13a6f5a3fe2f11a5d4a27c2f10a23fce6f5d3fih3b25h3f6ea20cacac2bca4' +
  'caca25c9f3a3c5ba6c6d4ca5ca6cdc4aca13f3ca2d11cd3a14e4f13aefaf6a4f8acafd2a5d5a19ca4c2a2f10a23f2e6f5d3fih3b25h3f6ea' +
  '23ca2ca5c3a25cb2c6fa2cac2b2c2ba6c5dcdc3a10ca2ca9ca8f4ca2d10c2dcdca5c3a4ce2f2gf12cf9a3f7a5d4a3f2d4a22c2a3f10a23cf' +
  'ce6d3f3d2fih3b25h3f7a27c2a31cb2c6a3ca2cb5a6ca3c5aca6ca8caca13f4ca2d10ca7ca5caca3c3f12ef10e3f7a5d4a4f3d4a20c2a3f1' +
  '1aga21cfce6d3f2gd2fih3b25h3f6ea17ca10c3a22ca7cbc6a3ca2c4b2a17c2ad3a10cd5a3d2a5ca5d9cbca5ca8cacaca2cf9ef12ef8aca5' +
  'd2a4f5d4a18ca4f6a2f5gfa20cfce6d3f2d3fih3b25h3f6ea5f2a9c3a6c2a3ca22c2a7c4bca2c6a2c2ba6d3ad16a3d16a4ca3d9cb2c2a2ca' +
  'cbca9c3a3cf6ef9efe3f9a11f7d4a6ca5ca3ca4f5a6f4gfa11d2a8fce2ae3d3f3d2fih3b25h3f7a5f2a15ca2c2ac2a23ca7cbcac3ac5bc2a' +
  'c2ba4d9cd5a2d5a3d2c5d8a2c2a4d10b2a6c2b2c2a9ca2cf16efe3f6a2f2ada9f5d6a14c2a4f4a7f5gfa11d2a7cfce6d3f2d3fih3b25h3f6' +
  'ea5f2a16ca2caca32c6a2c2b5c3b2da3d2f2dcd3cd5a2c2d3a3cd4ac2d8ac2a2d9cdb2c2acac3b3c2aca8cac3f16e2f5a5d4a9fd4a3d4a10' +
  'c2a4f5a7f6gfa12da6c2fce6d3fgd3fih3b25h3f6efa3f3a13caca2cac2a31cbc2bc2ac2b3cb3c3bd2caf4cd3cd2c2d2a5d2a4d4a2cd7ca2' +
  'd11c4b3ca3cb5c5a8c3f22a5d4a10d4a5d4a7c2a4f6a5f9gfa11d2a6cafae6d3fgd3fih3b25h3f6efa3f3a53b5c2acdc7bc2bd4f6d4c2dcd' +
  '2ca3d2c2a2d4a2h2ad2c2aca2d12cacb2ca5c6a2caca7dcd3f9e2f7a7d2a10d7a4d4a4c4a5f6a3f13a11d2a6ca3e6d3fgd3fih3b25h3f8a4' +
  'f2a53cb4c2a2c8bc3d4caf3cd3cdcd5a3cd3acd4a7c2a4d10ca4c2a4c9a5ca4d5cf7e2f7a19d10a4d4a2c3f3a4f2a4caf5a3f6a11d2a10e6' +
  'd3fgd3f2h3b25h3f6efa54ca5bcb2ca2c8b2c3d3c2af3d2cd6cd2c4d3cd2cd5a7d12a4c4a12c2aca4ca3dad4ef4ef8aca18d11a2d5a4ef4a' +
  '5ea3caf3a5f3aea13d2a5ca3e6d3f2d3fh4b25h3f6efa6ca54c3a3c2b2c4b3cbdcd2a5fd5ec3d3c3d4c2d6a7d3ac2d5a4c3a4ca8ca7caca6' +
  'dce2fe2f8a20d13cd6a2e3f6a7f4a5f3a15d2a5ca3e6d3f2d3fh4b25h3f6efa19c2a40c2bac3b2cbc3b3c2dcd5a2f2cd6cd4cd6c2d4ca6d3' +
  'a4d4a4c3a21cacaca5d4ef7a23d8hd11a3e2f6a2e3f2a2f3a2f5a20caca3e6f5d2f2h4b25h3f7a19c3a18ca7c2a12cb3c3bc6b2c3d2cd4ca' +
  'f2d7cdcd5cad3cd3ac2a3d4a4d3a6c3a3cb11ca6ca2caca4d4f6ac2a21d14c2d5a3e2f7ef4a2f3aef5a8ca13ca3e6f5d3fh4b25h3f6ea19c' +
  'bca17caca20cb4c2b2c9adc3d4af3d5c5d3ca2d5acacd7acad3a5c4a3cb15a4ca2cac3a2d5f4a24d10cd12a3ea4f7a4f4e2f4a15d5a6e6f5' +
  'd2f2h4b25h3f7a6ca2ca9c2a17c2a2ca11c2a6cbcb5cbc5acacda2gd3ca2f3d2cd2c3ad3c2a2d3a5d5a4d4a4ca5cb19ca5c2ac2a2d5fa2ca' +
  '22d25a8f4a6ef9ga13d6a2ca3e6f4gd2f2h4b25h3f8a8c2a29c3a20c2b5c4a2cac3da3cad4f4d5ca3d3a3d2c2a4d4a4d4acac2a5b23a6c4a' +
  '2d5ca21ca2d25a3c2a5fa5fa2f9g2a12d2a6ca3e6f5d2f2h4b25h3f5e2f2a4ca29ca2c3aca10ca8c2b5c4a2c4ad2a4d4cf3d6a3d4a2d2a4d' +
  '5a4d3a4c2a5b25ca5ca2cad6c2a23d25a9fa4efef10g2a12d2a10e6f3g2d2f2h4b25h3f5e2f2a33c6aca2c3a2c3a7ca2cb4c5acacac2ad3a' +
  'c2ad4f5c2d3a2c2d2a2ca5d3ac2ad3a5ca5cb27ca5caca2da2c3a24d6a2d18a8f2ae2f6agf5g2a12d2a10e6f4gd2f3h3b25h3f5e2fa14c2a' +
  '17cacacaca2ca5ca10ca3cbc13a2d4ca3d5f4d4a2cd2c2a6d3a2cd3a3cac2a5cb29a7c2a32d4a4d18a8f8a4f5g2a13da9e7f4gd2f3h3b25h' +
  '3f8a14c2a17c2ac3a3ca5ca3ca10cbcaca3c2a2cac2ac2d2a3cad4f4d5a2d2c2a6d2a3d3a5ca6b32a41d3a4d11cd6a6eaf8a5f4ga13d2a9e' +
  '7f4gd2f3h3b25h3f5e2a41ca2c2aca5ca10c10ac2aca2c2d3a4d4cf4d6ca2cd4a6d3a5ca6b33a4ca3c2a31d3a3d6cd11a8eaf5cea3haf4ga' +
  '13d2a9e7fgfg2d2f2h4b25h3f5e2a6c2a26ca2ca2c2a2ca2c2a2ca13c4ac2a2c2a2ca2c3d2cac2ad4cf3d6a3d5a5d3a4ca7b35a6cac4a29d' +
  '12ad10a5c2a3f8a3f5g2a23e6f5gd3fh5b23h4f5ea6cbca16ca16cac8a10ca3cac4a3c2ac2a2d2c2d2c2a2cd5f3d3ca4d4a4d4a4ca7b37a1' +
  '0c2a27d10cdea3d5cd2a9f17g2a23e7f4gd2f2ih4b23h4f7a5c3a15c4a17c3a2c2ac2ac2a4ca2c3a4c5a5dcac2d2a2c2ad5f3d2ca4d3ca3d' +
  '4a4ca7b39a6ca32d9e4a2d6a8ca3f5ef12a23e7f3g2d2f2ih4b23h3if5e2a6c2a13ca2caca13c2a3ca3ca6ca6c2a6c4a4c2dc2d5a4d5f4a3' +
  'd7cad5caca8b36cb3a6c2a32d5cde5a2cad4a9ca2f16e2a20ca2e7f4gd2f2hih4b21h4if4ae2a26ca13c4aca3ca13ca9ca5c2d2cd2ad2a3c' +
  '2d5f2da3d11a2caca4ca3b41ca6c3a30d5e8a3cd2a14f16e2a12c6a2fae6f4g2d2f2hih4b21h4f5aea24ca18c2ac5a3ca10c3aca3c2a5c2d' +
  '4ca2d2a2c2d5f2d3a2d9a4ca8b44a5c2a31d3e11ac2d3a10ca4f38e6f4gd3f2hi2h4b19h5f5a9caca14ca23c3acaca4ca4c8aca4c3acd2a4' +
  'cd2c2d3cd7ca4d5a4ca9b44ca5ca30d3e12a4d3ca9ca3f6efef29e3ae2f4gf7ih5b17h6f5a8c4a53c6ac4a4c4dcd2a5d6cd8a4d2a5c2a5ca' +
  '4b45a37d3e12a2c2d3ca8ca3f5ef21e7f4ef2a4f12h6b15h7f5ae2a5c5a53cac6a5c2ac2dcd3a5d3cdcd8a2d3a5c2a12b45a36f3e12a2gd5' +
  'a14f25e7f7a5f12h6b12h5f9ae2a4c5a14c2a26caca9cac5a5c3a2cdc2d3a3cd6cd5a4d2a5ca14cb44ca36f3e12a2d5a4d3a7f25e7f7a5f1' +
  '3h7b8h6f10ae2a5c6a12c3a24ca13c2a7c3a3cad2c2d2cacdcd7a6d4a3ca18b20cb22a38f2e13ad5a3d4a3ca4f26e5f6a7f14h18f11ae2a5' +
  'cdc3a13c3a24ca8ca4c3a5c2ac5ad2cd2cd4c2d6a5d2a5ca19b44a18ca17cf3e12a2d5a2d5a7f8acf19e2f6a17f5h16f12e3a5c2dc2ac2a1' +
  '0ca27ca2ca9c2a4c9a2d3cd5a3d4a5d4acac2a17c2a2b42a23ca15f2e13a2d5cd5a6gf8a2f19e2fa2ca21f5h11f15e2a8ca3ca11caca25c3' +
  'a7ca2c2a4ca4c3a3d7a5d2a4d7cac2a9b2a11cb41a3cba35f2e12a2d5cd6a6f6a5f18ea28f7h2f20e2a6ca5ca12c2a38ca6c3acac2a2d2cd' +
  '2ca11d9ca10b3a10cacb11ca8b19ca2cb3a37e12a2d12a3caf6a4f19ea29cf4c2ac3f4a7f9a24c2a31ca6ca4c5a7d5a12d7c2a6ba3b2a3ca' +
  '11b9a12cb18cb3c2a37e13ad11a7f7a2f20a30c5a4ca19ca57ca2ca8ca2ca8d3ca3d2a6d6cdca6b7ca4ca11b8a13cb16cb3caea10ca26fe1' +
  '2a2d9a7cf28a31e7a2ea18c2a5ca63c2a10d2aca2d3a4d9ca6b9a6ca7cacb6a15cb11cb4cbca2e2a9ca25f2e13a3d4cd2a9f28a38ea15cac' +
  'a7c2a64c6a3caca5d2a5d5cdcda6b10a5c2a11b4a8ba8cb9a2cb3c2a4f2a34f3e6ae6a2d4cda11f26a52ca2caca8c2a14c2a47c6a3ca5d3a' +
  '4d3a3cac2a6b9cb2ca16b4a7b3a7cb8a2cb2c2a2ca2f4a34f3e4a3e5a4d4a4d2a5f8ef15a13f4a44c2a5c2a13c3a44c4aca4c2a4d3a4d4a5' +
  'c2a6b11cba7c2a9b3a6b5a7b6a3cb3c2e2a3f4a35f2ea4dce5a2fad4a3d3a3ca2f13gf7g4aca7f6a39cac5a5ca63c2a2c2a2c2aca2d2a4d5' +
  'a3c2a6b17a4c2a10cb2a5b7a7b4ca2b4ca3ea2f5a39d6e2a3f3d5a2d4a4cf16ef4g2a11f7a31ha17c2a21ca41ca3c4aca5dca2d5acaca6b2' +
  '0a18ba3b4cb4a5b4a4b3ca4f8a19ca19d5cfcaf5d5gd5a3ca2f9ef10a2c3a7h3f5a41ca36ca34c2acac2a2c2a6cad4a4ca6b22a17b2a2b3c' +
  'b5a4b4a5c3a2c2f10a3ca34d4fcf9d11a6f6ef10a12h6f5a76c2a35c3a4caca7d4a4ca7b23a13ca2b2a2cb4cb3a3b3ca6ca4cf11a38d3cf1' +
  '1cd10a6f5ef8ea13h5ahf6a35ca2ca36c2ac2a6ca25c4ac4a7d3a4c2a5b26a17b11ca2b3a6c2aca3f12a39d3f11c2d4gd5a6f8a3fa2ca11h' +
  'chca2h3f5aca35c2a5c2aca30c3a4c3a26c2ac2a2c2fa3d2a5c2a5b28a6ca9cb15a9caca2f12a19ca16ca2d3f11dcd4a3d4a7f6a16hac3a3' +
  'h4f3a34c7a3c3aca30c3a4c4a25c2a5f3a4da4ca6b11cb18a5ca3caca4b4ca4cb3ca3ca2c2a3ca5f10a28ca11cd2f10d6ca3d3a7f4ef2a2c' +
  'a11hb5aha2h3f4ha32e7fc2bcdc2a37c4a25ca4f5a5cac2a6b12cb18aga6cdcbca5b2a6b2ca2e2a2ca4ca6f8a43d2f10d5c2a3d4a3c3af5a' +
  '13hac2b5ha3h3f3h2a31e7fac6a5ca65f5a6c2a6b11cb21a6cacaca14ba3e3a5ca2cba3f9a10ca32d3f7d8ca3d5a3e2af4a12ha2c3b5ch2a' +
  'h8a31e7fac5a6c3a42c4a12c3a2f3c2a5c3a5b35a5ca3caca12cae4a9b3a2f10a43d2f3a3d9a2d7a3e2a2faca11hac3bcb4c2ah11a30e7fa' +
  'c4a5c2a45ca3ca17c3bacac2a2c2ab38ca2ca3c2ac2af2a11e3a10b4a4f7a9ca2ca27cad4fa4d2cd10a2d4a3e2aca11hac2b2cb5cbcah4ah' +
  '7a29e7fac7a4ca16ca6c2a19ca3ca18c3a2c2a5b40a2c4d2ca2f3a12ea7cb8a4f6a42d5a5d12a2d5a16hbc4b10c2h11a29e7fac6a2ca18ca' +
  'ca5c3a4c2a2ca10ca2ca18c3aca7b41acd2cdcdca2f3a7f2a3ea6b10a4f5a43d4a5cd11a2d5a3ca6ca3hacbcacb11c2h2ih9a28e7fa3c3a2' +
  '2caca4ca2c2a2c5a11cac2a17c5a5b44cbcdcdc3a3f3a5f3a2ea6b11ca4f4a44d3a4d3cd9a4d3a8caf2ab5c2b10c2bc2hi2h8a28e7fa15c2' +
  'a11c2a6c4a3c4a11c2a19c2a6b9cbcb37cdcd3ca3f2a5f3a6ca2b11a5f4a17ca27d2a4d7a2d5a4d3a8f3hcb16c2b2c2i3h8a27e7fa5c2a26' +
  'ca3c2a2c2a35c5a3b51cd2cdca3f3ea3f4a4ca5b10a5fa45cad2cda2d6a3d4a5d4a5f5cb2cb16cbc2hi2h6a29e7fca5caca24c4a3c2a3c2a' +
  '31c3a4b11c2b39cdcd2ca2fc2f3a2f4a11b10a28ca23d4a2dcd4a3d4a6d4a2f6hcb3cb19ch8a29e7fa5c2aca24ca6ca4c2a26ca5c2a3b54c' +
  'd2cbc2f7af4a12b9ca51d5cd7ca2d3a7d4f7hb4c2b2cb15cah8a28e7fa6c3a24c3a7c3a25cac2a4ca3b54cac2ac2f3cf5a16b9ca51d4cae3' +
  'd3cdad3a8d4f3a2f2hcb4cb15c2bc2h8a2h2a24e7fca3ca2cbca33c2a26ca7c4b52cba5c2f6cf3a15b10a3ca8ca7ca31dcde3fed2cd5aca3' +
  'c2a2d4a6f3b5cb2cb16ch11a24e7fca3cacac2a25cac2a3caca30c3a3c2b19cb35a2c2f7c2f3a15b10a12ca21ca17d2e7d5aca3c3b3d5a5f' +
  '2hcb4cb9cb8c2ah11aca21e7fac3aca31c3a2ca9c3a17ca5ca4b19c3b15a2b16a3cf7c2f4a14b10a11ca6ca33d3e5d4ca4c6b2d5a2ca3f3b' +
  '5cb15c2bc2h11a23e6a4c2a5c2a25c4a12cac2a16c2a2cac2a3b21cb15a4b15a2f8c3f4a13b9a12ca40d3e3d7cae2a3c2bcbd6a6f3b5cbc2' +
  'b12cb2c2h11a21f4a13cbca8c2a31c4a8c2a10c2bca3b21cbcb13a4b16a3f6c4f4a2ca8b10ca52cd12e2a4c3b5d5a5f2hcb4cb2cb13cbc2h' +
  '12a20f4a13cbca9ca3ca29c2a7ca2ca7ca2cb2ca2b21c3b14a2b19af7cfc2f3a11b10a13ca38cad7c2d2e2a5cbcb6d4a6f3b5cb2cb15c2h2' +
  'ah8a20f3a13c4a6c3a3c2a4ca33ca2ca11cbca2b38a2b19a2fac2f6cf3a9b11a54d5c3ae2a2ea3c2bcb7d3ca5f2hcb4c2bcb16c2ha2h8a26' +
  'c3a5cbca8ca7ca2ca35c3a6ca2c2aca3b42cb16a5c2f3c2acf2ea2cacb13caca11ca14ca25d3cdcae4a7c3b8d2ca6f2hcb4cb15c2bc2h3ih' +
  '8a22cac2b2caca3c2a63cac5a2c2b54cb2a9caf2cacf3a3b14ca14ca41d4e3a2ea2ca4d4b7d4a5f4b5cb15cb2c2h2ihah6a23b5ca2ca12ca' +
  'ca10ca42ca2caca3cb41c2b10ca15fa3f3a4b13a9ca10ca34cad3cae2a5e3a2d4b8d4a5f2hcb4c2bcb13cbc3h2ah8a22cb3c2ac2a12c2a5c' +
  'a5ca45ca4c2b54a7ca12fa6b11ca7ca7ca5ca35dca3e2a3e5ad6b7d4a6f2hb5cb16cbc2h2a2h8a22cbcac3a19ca59b6cb45a8ca4e3acaf2a' +
  '8cb9a59c2a5cae7cd5b8d4a5f4b5cbc2b16ch4ah6a22c3a12c2a60c3ac3a2b5c2b45a6caf2a2e5fcf4e2a6b7a61ca5e9d7b8d3a6f2hcb4c2' +
  'b18cah10a20c3bca6ca5c2a6c2a48ca8c2a2b50a7ca2fa2e6f7e2a6b4ca9c2a16ca34e2a3e11d6b9d3a6f2b6cb2cb12cb2c2h8a21c2dcbca' +
  '5cbca4c3a5c2a54ca3ca2b49a7cf4e9f7ea6b2a11ca23ca29e3a3e11d6b8d4a5f2hb5c2bcb16c2h5a9c4a8c4dcb2c2a3c3ac2a2c2acac2ac' +
  '2a53ca6b29cbcb16a6ca2f3e11f8a5c2a10ca15ca4ca2ca31e3a2e11d7b8d3a6f2hcb4cb19ch4a7c2ac4ac5ac5dc3a4c2a3ca4ca3cac2a54' +
  'c2a3c2b44a9ca2f3eae11f6a33ca40e3a3e11d6cb7d4a6f3b5cbcb12cb3c2h2a7c3ac4ac2b2cac2ac3ac4a2c3ac3aca6caca54c4acdb27c2' +
  'b15a8ca4e2fe12f3ca5ca15ca19ca12ca22e3a3e5a2e3d7cb7d3a6f2hcb4cb13cac3aha2c2a4c8a2c2b2cac5a2cb2ca2c3aca11ca50ca5f2' +
  'ac3b27cacb13a13e17aca30caca4ca46e11a2d6b6d4a6fahcb4cb2cb10c2a6c3ac7ac2a2c3b2caca2ca2c2bc5a64c3a4f2ac3b28cb13a7ca' +
  '5efe15a2caca5ca8ca15ca13ca38e5f2e4a2d6b6d4a9b5cbc2b5cb2c2aha5c11a2c2a4cbca3ca5cac2a7ca58c4a2f3ac3b41a7ca4e18a19c' +
  'a69e4f2e5a2d6b7d3a3ca4hcb4c2b5c5aha6cbc14a4c4a10caca65c3dcaf2a5b40a7caca2e18a49ca41e11ad6cb6d4a8hcb4cb6c2a2ha6c1' +
  '1a2c6a3caca10caca66c3a2f2aca3b40a5ca2cace18a5ea12ca21ca2ca5caca41e10a3d5cb6d3a7f3b5cb3c3aha7c20a12ca3c2a67c2a6c3' +
  'ab40a4ca3ca3e15a6ea20ca14ca52e11a2d5a3b4d4a4caf3cb4cb2c2aha7cac5bc3ac8dca10caca4ca49c3a23ca3b14cbcb23a3cd2aca3ca' +
  'e12a5ca6c2a44c2a3ca34e4f2e5a3d3a3b6d2a6f4b5cbcaha10c2b2c3bcac6a2ca12c2a3ca2ca47c2a25c2ab16c2b21a2cad6a3cae11c2a2' +
  'da14b2a7ca12ca17c3a33ca3e10a3d4a3b5d3a6f4b4cbha2ca7cacbc3ac3a2c6ac2a11c2a5ca49ca28b39a4d2a2d2a4cae8a2cd4a13b4a2c' +
  'a5ca24ca5c2ea27ca7e5fe5a2d4a4b5d3aca2cf6cf2ha10cd3c2acacbca2c10a63ca31cb37a8ea4f2a2ce7a4d3a11b8a6caca11c3a7ca17c' +
  'a28e10a2d5a3b4d4a6f7a13cdc4ac2bca8c4a4cac2a54c3a30cb30a15ea4f3a3e4f2a3d4a10cb10a3c2a10ca19c4a36e5f2e4ad5a4b3d3a6' +
  'caf6a10d6c4ac3a7c5a4caca8ca46c3a31b29a7ca2d2caf3eaf9e2f3ad7ga7b12a4ca15ca55e11a2d5a4d4a4ca3f4a12d2c4ac2ac2bca4c5' +
  'ac2a4caca13c2a74b28a10d3e3f3ef13a2d5a3da4b15a2c2a2c5a5ca17c4a37e6fe4a2d5a3d6ada5f2a15c2bc2aca2c4aca2c4a2c4a2caca' +
  '2ca52ca35cb23a11d4e3f4ef2a6cf2a3d3a4d2a3cb15a5c6aca12ca13ca36e11a2d4a3d9aca20c5a3cb2c7ac5a4cacac2aca78f2a7b22a7c' +
  'a3d5e4f3e2a3ea2c2f2cad2a5d5c3b14a5c3a8c2a20ca38e8a3d5a4d8a3ca18cbc3a4cbc5ac2a4c2a6c4a17ca61f4a5cb19a8ca2d8e4f3ea' +
  '2f2ea3f3d3a4d5cacab13a6c3a9ca59e7a4d7a3d8a9ca11c2b2c4ac2bcbc3a16ca18ca4ca32c3a21f4a6b18a11d10eae2f3ef4eaf3d4a3d7' +
  'c2ab2a3b7a2ca5c3a9c2aca23ca32e4a3d10a3d8a8ca12c8a2c9a2ca4c2a18ca10c4a29c3a21f4acaca4b15a7ca3d7a2d2e3f4e2f4af2d11' +
  'c6a4c2a13c2ac3a3ca7c3a54e2a5d8a6d8a21c6a3c2a2c3a2c3a4ca29ca2c2a31ca21f6da4cb14a11d7a4d2e2f5e2f3a3d10c6a13ca5cac3' +
  'a4ca2ca5c2a61d9acdca2d9a20c4aca7c6acacaca31c3a31c2a22f5d2a5b11a13d6a2fead3ef6efa5d8c2dc4a19c7a12ca61d14a5d7a11d4' +
  'a4c3a10c6a72ca23f4d3a5b9a7ca3d9f3ea2d3ef5a7d8c5a21c3a2c2a2ca2ca2ca65d13f2ca3d7a11d5a15c5a73ca25f3d3a6b7a7ca2d10f' +
  '4a4d2e2f4a7d7c4a27c3a7ca65d13f3a5d6a12d4a8c2a6ca42ca34c2a23f3d4a6b5a9d12f5a6e2fa8d3cdcdc4a26c4a2ca72d8a2f6a5d4a9' +
  'da3d4a3ca4c2a22ca54ca4c3aca24fd5a5b2a11d13f5a4d2a10d2c2d2c4ae2a3ca20cac2a10ca9ca55d7c2a3f5a5d3a8d3a4d2cac2a3c3a7' +
  '8caca2c4a24fd5a14ca2d3ad11f3a3d4a5da4c2ac5d2e3a2da22c3a3c3a71d4c2a6f4a6d3a8d3a3cdca6caca4ca72ca6c2a24f2d6aca13d3' +
  'a4d9f3a2d5a4d4a2c6f2edede2d3a16c2a3c2a77d3c2ae4a3f6a4d3a8d3a4ca3ca9c2a15c2a62c2a25fd7a13d4a3gcd20ad8c4f3ed4ed3ac' +
  'a19ca62caca13cdc2e7a3f5a4d4a17c2a28ca61c3a24fd8a7ca2d7ca2cd32f4d9a4ca93cae11a4f4a5d4a15cac4a7caca13caca87f2d9a5c' +
  'a2d5ad2a4cd12cd4ad14f2d11a97e14a4f4a4cd3a15c7a14ca98fd9aca5d4ca2cd2acacd17a2d26a2ca89cacae17a4f3a4d4a14c3bc3a10c' +
  '6a32ca63cad9a2ca2d6a4d3c2d18ca3d25a90c2ae12fe5a5f4a4fd2a14c7a7c9a32caca37cac2a20cad17c2d3a4d2cgdc2d12ac2a4d26a18' +
  'ca69ce5a2e15a3f10d2a13c4a4c2a4cdcaca35c5a36cac2a22d16cac2d2a5d16c2a5ca2d13cd12c4a83e22a6f7ad2a14c5a2ca6c2a7cac2a' +
  '26c2aca39c2a22d16a5d2ca3d16c6a3c2d26c5a72ca8e23a5f3a2fa2d3a13c5a20c3a27ca27c2a35d11cd2a7d2a5d13c14a5d21c3a64cac2' +
  'a3ca9e25a3f4ea5d2a9c2a2c8a9ca7c4a54c2a35d14a8d2a3cd11cd3c10a2c2aca2d21ca66c3aca7d2ae26af4a8d2a10c2ac8a16c3a71c2a' +
  '5c3a12d14a3d2a2cd3a4d9cd2c7ac5a2c4a2d20ca7ca59ca9d3a2e24af3a22c11a15ca31c2a47cb2ca2ca7c2d15a3da3cd2acacad9c13aca' +
  '3ca3cd21ca6ca39ca29d4ae23a10fa16c9a49caca33c2a5c5a2cb2c2a4c2a2cbd15a3d3a2cd2a4d8c2acac7aca5c3ad5cd17ca3ca72d3a2e' +
  '20a11f3a13ca2c7a41ca9ca26c4a5ca9c2ac5a8c2d15ca2cd8cd6cdc7acb4c4a5c2dc2d21ca81e18a2ea10f5a11c12a2c3a3ca4c3a22c3a3' +
  '5caca4c5a25d3a2d11a3d5c2d8c7b2c11a4cd26ca66ea14e16a15f5a9c8ac4a2ca2ca2c2a3caca22cac2a34c2ac3ac3a2ca24da5d11ad13c' +
  '11bc3ac7a2cacdc2acd23a65f2afa11e14a3f2a11f6ca9c4ac8ac2acacaca27ca3ca3c3a36cacac3a18ca3da5d24c6bc13bcac2a2c2da5d2' +
  '1ca45ca15c2a2f5a11e11aea3f2a12f3a2c2a8c4a2c10a2cac2a27ca3ca2c2a2ca37ca3ca19ca5c3d25c6bc5aca2c3bc3a2c4a4cd22ca60c' +
  'a4f3a13e9a5f4a15c2a8c2aca4ca2ca3c2a34c3a3c5a10c2a4c2a19ca24ca3cb3cd5a2d13c9ac2a5cac4bc3a3ca8d22ca3ca40ca35e7a6f7' +
  'aeaf3ac5a11c2a9c2ac2ac2a52ca2ca3c3a3ca15caca21ca3b4acd4a3d11c10a2ca3ca2c5b2c2a4ca6cd23ca80e4f2a7f6e2afefac3a12c3' +
  'a4ca63c3ac2a7caca14c2a8ca6c3a8cb3a3d4a3d8ac9aca2ca6c5bc2a2cac3a5d24ca80e3f4a6f4e5f3cbc2ac4a7c2a6ca6ca55c3a26ca9c' +
  '3a4c2a11c2ba4d3a2d8a3c5ac2a3ca7c2bc2ba5c3a7cd23ca33c2a19ca13ea12f4a9e7f3c10a5c3a7ca5c2a54c2aca8ca14c2a11ca2ca15c' +
  'a7d11a6c3a7ca4cacb5c3a3c2a9d23ca32c3a47fa11e5f2c2dcaca4c2a4c4a68caca11ca5c3a4c3a14c2a2ca4c4a6ca2c2d9a4ca3c2a2ca7' +
  'c2ac8ac2acaca9cd24ca3ca28ca28ca25f2aea2e2a2c4dc2ac3a2c2a4c4a14c2a2c2a49ca11ca2cac2a4c4ac2a5ca2c2a2c4aca2c4aca9c3' +
  'ad4cda2ca21cac3bc5a3ca11d23ca4ca71fa10f3e2a3c2dc6a12c3a14c5a2ca9ca54ca6c3a13ca2c3dc3ac6a3ca6ca2c4a2ca23ca2cacaca' +
  'c4aca10cd24c2a3ca51bc2a7f2a6ef5a5f5ea3c6a14c4a15c4a2ca8caca15c2a13ca11ca6ca9c4a3ca7ca2ca2c5a2c3aca38ca4c2a4ca3c2' +
  'aca13d25c2a3ca50b2c2a6f3a5f6a6fa3c4ac4a8c2aca4c2a19ca2ca9c2a15c2a23c4a5ca5ca2ca2c5a4ca3ca2c3a4cac3ac3a14c2a19ca1' +
  '2ca3c3aca8ca3cd25ca54cb3caca3f3a20cac3ac5a4ca2c5a25c4a10ca14c2a23c2a2ca5cacacac2a8c4a4cac3aca6c3ac2a2ca3ca6caca3' +
  '2c3ac2a3ca7ca4d25c2a53c2b3a6f2a24c6acac4ac2a3ca4ca21caca8c2a29c3a8c2a10ca7c6a2c3a6c3a3caca2cac2a8c2a15ca13ea5ea3' +
  'cac3aca9c2a3cd25c2a52b5a14c2a4ca2cac2aca5c4a3c4a2c2a2ca3c3a23ca8ca30caca8caca15cac2aca2c4a3c2ac3a4c2a3c2a6ca2c3a' +
  'ca3ca7cbca10c2a2c2a2ea2ca4cac2a2ca11d26c2a51b4a10c5a2c2a2c6a15c4a4caca3c3a19ca3ca39c3a7c2a3ca13ca4c2ac3a6c3a10c2' +
  'aca2c3a2c2a2cac3a7c3a9ca3ca2c6ac3ac4a9c2a2cd26ca51b4a8cac5a2ca22ca2c2a42ca4c2a9ca21c2aca4ca3ca11ca11c3aca2ca7c2a' +
  '3ca5c3ac5baca4c2a25c2ac3ac2ac2aca7ca3cd26c2a4ca45b4a11c5a18ca11ca10c2a17c2a9c2a36c3a6c3a5c3a4c2a11ca3c5a5c2a3ca2' +
  'cac3bc2b2c2bcbca3c2a2ca11caca4c4aca4ca2c3aca12cd26c2a49cb2a4cac2a5ca2ca10c2a10c2a16c3a17caca2c2a4c2a36ca9c2a5ca1' +
  '6ca2ca2cac3a7ca6c5b2c2b6caca2ca13cacdcac5a2ca2cac3a2caca5ca6d28c2a55c4a5caca5c2a23c3a8c2a18ca3ca15ca46c2a20c3a16' +
  'c4b3c2b5ca19ca2ca2c2ac4ac2a4c2a6cacaca7d27ca46ca9c3a9ca4c2a24ca9ca41ca53ca4c5a3c4a4ca9c2ab3c3b2cb2ca6ca14c2a2c6d' +
  'c2a2ca4ca17d28ca45ca9caca9c2a4ca4ca10ca3ca5c2a7c2a19ca10ca2c3a3c3a25ca31ca2c2a3c4a3cac2a7c2acb3c2b2c2b2a16ca3ca5' +
  'c8a8c2a3ca7ca4d27c2a56c2a10ca2ca2c6a3c2a11c2a2ca6c2a30ca4cac2ac2a50ca6c3a5c3acaca14cb5c2a9ca8c2a3ca6c2ac2aca3ca9' +
  'ca12cd28c2a57ca12cac5a2ca3ca10c3a2ca6c2a29c2a2cac2a43ca10c2a15c2a18cb5c3a6ca10cdc2a11c2ac2a3c2a3ca11ca6d28c2a50c' +
  'a5c2a8cac2ac4a3c2a14cac2a7c3a33caca15ca39ca15c3a17cb3cb2c4a4c2aca7cdcacaca6dca8ca5ca3ca12cd29ca39c4a15c2a2c2a4c3' +
  'a7ca11ca3ca2c3a5c3a30ca20ca4ca2ca16c3a12ca5c2a25ca3cb2c3a4ca5ca5ca3ca5ca4cd2a4c2a4ca5ca2ca12cd28c2a5ca31cac3a18c' +
  '2a22ca4c2ac7a37c3a5c2a19ca17ca2c3ac2ac3a2cac2a3c2a13c2a14cbc2ac2a2ca5ca6cac4a2caca3d3a2ca2ca2cac3a19cd29c2a4c3a3' +
  '7ca43ca3ca2ca4c2aca27ca5ca5ca34ca3ca3c2a2ca4c2a3ca2caca13ca16cac2acac2a11ca2c2a3caca2d3cd2c4a6c2a3ca15cd30c2a3c3' +
  'a73c3a6c2ac2a3c8a34caca42ca5ca9ca3c2a14ca18cac2a15ca2caca5cdc2d4ca14ca2c2a10cd30c2a3caca24c2a48ca4c2aca8cac3a56c' +
  'a15c2a2ca3ca3caca3c3a38ca5c2a8ca2c2ac2a3c5a2c4d2c2a15ca3ca3ca4cacd30c3a28c2a47ca5cac2a3ca5cac3a72c3a4c3a3c3ac2a4' +
  '1ca4c3a18c2ac4a2c4a3ca7ca7ca4cacaca3c2d30c3a3ca73ca4ca4ca5ca2ca34ca12ca28c5a3ca2c5aca2c6a6ca23caca2c5a7c4a13caca' +
  'c3aca4ca4ca7c2a6ca6cd31c7a24ca47ca7cac2a5caca30ca35ca9ca8cac2aca2ca5ca34c3bc4a9cacac5a6c3a9c2a5ca6c2a11c3d33c5ac' +
  'ac2a18ca48ca6ca3ca5c3a30ca45ca8c3ac3aca4ca33cab4c6a6ca11ca2c2a2ca8ca5ca3ca3ca7ca6cd34c10a68c2a8ca4cac3a4ca21ca34' +
  'ca13cac2ac2acac2a3c7a35b4c5a20ca2ca9c2a5ca4ca2ca4ca11cd35c8a70ca7caca2c2a27ca60c2a6cac5a6c2a10ca13b3c6a24ca7c2a6' +
  'c3a3ca7c2a9c2d35c8a66ca9c2a5ca3ca4ca16caca37ca20c3a5cacac5a4caca6ca18b4c6a8ca10ca4ca2ca5ca4ca14ca10c2d36c7a66ca1' +
  '1ca5c3a22ca52ca19c3a7caca5c4a15cbc3bc3aca6c2a10c2a5caca2ca5ca6ca5caca5ca4c4d36c6a67ca7ca2ca25ca41ca18c3a36ca14cb' +
  '3cb2c2a26cbcaca4c2a7ca20c3d37c6a63c2a29ca3c2aca58c5ac2a15ca16c5a14cb2cb2c5a22caca2ca11c2a11ca9c4d37c6a73caca17ca' +
  'ca45ca3ca6ca5c4acac2a33ca2ca10ca3cb3cbc2ac4aca8c2aca6ca16ca10caca6c2ac3d39c6a73ca2ca72c2a4c5a5ca2c2a24ca4ca12c2a' +
  '2c3b4c2ac2ac2a7c4a11ca3ca2ca2c2a4ca8c2a7c5dcad38c3bc3a66ca9c3aca2c2a50ca8cac3ac6a10c4a23ca4ca14ca3cb3c8ac4a2c3a1' +
  '5ca4ca16ca6ca2cac4ad39c6a55c4a7ca9cacac2ac2a49ca6c5a4ca3ca9c7a23c5a16ca2cb3c14acac2a15eaea7ca14cac2a3c4a2d38a2ca' +
  '59c4a7c2a7c2a4c3a55ca2ca8caca2ca6c6a23c2aca20c2b2cac3ac9a2cac3a3c2a5ca2e4a11ca7c6a3c4a2d39a10c2a48ca2c4a5caca64c' +
  'a5ca4caca3c2a2caca6c7aca19c2a22cb3c6ac3ac6aca2c3a2c2a4c2a2ea5e2a6c3a2c3a6ca3c3a4d38a7ca2c5a50c2a6ca7c3a6ca47cac2' +
  'a7caca3ca14c3dc2a45cbcb2c2a2c8a2c2ac2a2ca8ca17c3a8cacac2ac4a3cd39a5c3ac5a62c2a2caca58ca3c2a3c3a2cac2a10c6a45c2bc' +
  '9ac3aca2c4a8c2aca20cacac2aca3ca3c2a7d38a4c9a50ca12ca4ca48c2ac2a3ca2ca8c3a3c2a13c3a47cb2c4ac3a4ca4c3a7cacaca14ca1' +
  '0cacaca4c4a5cd39a2c10a50ca19ca46caca5c2a5ca5c2a4c2a4ca13c2a42cb2ca2c6a3c4ac2a2c2a3c3a35c5a2caca2d40c11a64ca49c6a' +
  '5c8aca4cac4a5c2a57b2ca2c7a4ca2ca3ca9ca8c2a4c2a4ca9c7a7cd39c5a2c3a65ca45c2ac4acacac3a3c3ac2a4c4dc2a5c2a2ca54b2ca4' +
  'c4a6ca16c2a7ca2cac2a3ca10c2ac2d2ca7d40c4a2c4a76c2ac3a28c2aca2c4ac8a3ca2c2a4c5a30ca24ca7cb2c2ac5a6c3ac2a3ca8ca9ca' +
  '6ca10c3ac4a5ca2cd39c4a2c4a77c6a19ca5cac2a6cac9a4ga2ca5c4a2c2a26ca25ca7b4c8a3c6a5ca11ca11ca10c2a2c4a5c2a3d39c4a3c' +
  '3a75ca2c4aca17ca2ca7c6ac6ac4a2g2a2caca3c2dc4a10c3a47cb6c5a3caca5c3a25ca7cac2ac2ac3a5c2a3cd38c4a3c3a64caca7ca3c5a' +
  'c3a7c2a2c4a2ca7ca3ca2c4a4c2a2g2a3c8dc4ac2a6c2aca10c3a34cb7c5aca3c2a3ca6c4a2cacac5a2c3a4c2a5ca5c2a8ca3d38c4a6ca63' +
  'caca7c2aca2c3a2c2a2c4ac2ac5a2c2ac6a4ca6ca5ca2ca3c10ac4a6c2a3ca11c2aca30cb9c11a9ca3ca16c2a5c2aca4c3a11cd38c2a73ca' +
  '10ca3c2a2ca2cac3a3c2ac3a3c2aca3c4aca4ca5c2ac2a4ca2c4a2c4a2c3a4c2a3ca6cacac3a23ca7cb7c3bc4ac4a6caca28ca3ca3c3a10c' +
  '4d37c3a81caca6c3ac2aca4ca4c9ac8a2ca7c2aca5cac2a4c5acaca18c2a26dca4c2b3cb5cb3c4ac3a4c3a2ca6ca23ca3c3a12c3d38c3a81' +
  'ca8c4a12cb2cac4a4c5a7cac5a7c2a6ca3c2a3c2a5ca2c2a32d2ca3c4bc2b3c2b3c9a40c3a2ca2c2a7c5d37c2a81c2a8c4a11cb3c3acbca4' +
  'cac2a5c4a2c3a7c2a13c4ac6a25ca9d3caf2c2b2cb3cb7c3aca2ca15ca3ca18c3aca2c4a6cac2d39c2a90c9a4c3b4c5bc2a5c3a2c2a2c2a3' +
  'ca10ca6ga6c3ac4dc3a2ca20ca9cd3cf3c2b2cb2cab6cac2a2c2a13ca7ca12c2ac4ac3a6ca3c2d41c2a70c2a17c3bc6a3c2acbcbc2acb3ca' +
  '6c4aca4c3a9c2a5c2a5caca2cac8a9ca5c2a6c2a8c2d3cf3c3aca3b6c4a2c2a4ca6c3aca4c2a10c5a2ca6ca2c6d43c2a88b2cb3c5a3c3acb' +
  '2a2c2b3c2a2c3a2c3a6c2a9c3h2a8c3a4cac8a6cac2ac7a13ca3d3cf3c4a4b5c2ac6a6ca2ca3c3a5c2a5c6a4ca6c2a3c2d45c2a87cbcb6c3' +
  'a3c4b2cagc2b2aca2ca4cac2a5c7a5c2a13ca3c3ac8a4c3a3c4bc2a14da3d3cf3c2a5c3b2c6ac2a5c3ac2a2cac2a8c4aca6c2a2ca4c3d48c' +
  '3a86cb7c4a5cac3aga15c2aca4cac3a6ca12c2a3c4a3c7a3c2a4cacac3a14d2a2cd3cf3c2a2c3b4c4aca3ca2cac4a2c3aca4cacac2aca3ca' +
  '3c4ac7d50c3a11c2a72c2b10ca5ca3ca2ga2cacaca6c3aca4c5a4c3a3caha4cac3a4cac2acac5a3ca4c2a4ca15d3a3d3cf2c4b6c5a6c4ac4' +
  'a2ca2ca4cacac4a4c3a8c2d52c2bca10c2a52ca18cb12ca3cac2a12ca5c5a9ca5c3a8c3a7c6a2c2a3c4ab2cbc2aca3ca2ia10d3a2d4cf2dc' +
  '2b8c4a2ca3c2a3c6aca5ca2c3a3c6a5c3d54c4a64ca2ca9ca4cb13cac2a5ca4ca6ca6c4a4c3a7caca7c2a5ca3c6a3c7b5c2a2ca5i3a9d4a3' +
  'd3cd2c2b9c4a2ca2ca2ca2ca2c3a7cac4acac3a2c6d56c4a66ca9caca3cb3c2b8cac3a2c2a12ca6c5a13caca6c3a9c9ac6b2c9a3i4ca10d3' +
  'acd2cd4c2b2cb5c4a2ca8ca3c2ac2a4c2a2c2a3c8d59c3a77caca4cb2cac2b6caca11ca6c2a5c5a8d2a12c3aca6c2ac3d2c9b2cfc2a3ci2a' +
  '2i2ac5a3dca3d5cd6c5b3cbc4aca5ca2ca6c2a4ca3ca4c6d62c2a65c3a4c3a3ca8cacb7cacaca16c4a2cacacdcd14a8c3a5c4a4c2a2c7b2c' +
  'f2ca3ci5a3c3a3d3ca3d4c2d5a2c3b6cbca16ca2c2ac3a2ca2c2ac2d65c4a63c2a3cac4a5ca4c3b6c2acdca10ca6c3a8d19a4ca8c4a5c3ac' +
  'a2c3b2cf3c5i4a3ca4d3cdca3d3a2d4ca2c6bcbcbc4a7c4a3ca2ca2c2ac2a2c4d66c4a17ca49c3a2c2a5ca2c2b4cb4ac6a23d25a2c3a5c5a' +
  'ca2c3ga5c3bf2gc2a2ca3i3a6d4ac3ad4a4d2ca3c7bc2b3c2a8c2a4ca2c4a2c2acacd67c5a17ca48c3a2ca10cb4cb3ca2c2dc2aca6c2a11d' +
  '10cd2c2dc2d13ca4c5a2ca2caga8cf2gca4c2aci4a5d4a6d4a4d4a2c5b7c3a8ca11cac2ac2ad67c5a62c4ac3ac5a6cb7c2acac3a10c2a7d1' +
  '0c4a2c2a2c4a2d9a5c4a2c4agca5c3fa2ca8ci2a5d4a4c2a2d5c3d4a3c5b8cac2a5c2a10c3a2cacd43ca2d20c5a2ca62cac3ac2a2ca6c2b6' +
  'ca8cacaca3c3a5d8cdc2a6c3a7ca2d7a2cac3dc4bca6cac3a12c2a4d5a6ca3d7cd4a2c5b8ca2ca5c2a14ca3cd41a5d16f4cfc3a3ca14ca38' +
  'c3aca2c7a2c2a7cb6cac2ac3acac2aca7d8a2c3a9ca10cd7a4c4dc3bca14ca6f3ca4d4a12d5cdcd4f2c5b8ca2c2a4ca2ca16d41a5d14f6cf' +
  'c3a2ca49c3a6ca3c8a8cbcbc4a2c2a4ca10d9a3ca12ca3ca7cd7a3c8b2c5a3fcaca8f4c2a2d4a2c2a10d7cd4f2c5b8c2ac2a5c2a10ca6d41' +
  'a2d11cf12c4a51c3a7ca2c2ac4a7c3b3c4a3ca2ca6d13a2ca11c2a2ca3c2a6c3a2d4a2c8b2ca4e2f3a2ca7fa2f3ad5ca14d5cdcd4f2c6b5c' +
  '2a4ca5ca12ca4cd53f13c4a19caca24c4a13c3ac3a8c5b2ca4c2a5d16a6c2a2ca3c4a2c3ac2a2c2ac2a4d4a2c8bca2c2ef4c3a6f2acf2d5c' +
  '4aca12d7cd4f3c4b5cbc2a2c2a3cac2a9ca6cd47cf16c5a2ca59c8a11c3b2ca3c2a4d17a6ca7c5ac2a14fd6cd2c5bc2acf6c3ac2a3c2ac2d' +
  '4cdc3bcba13d12f2c4b7c2a4ca4c3a14cd47f20c2a48c3a12c3ac3a13cb4a4ca5d8cd7a2caca8c5ac3a2ca7f6d7c6b2a3f7c4aca7d5c3b4a' +
  '14d5c2d5f2c4b6c2a4ca2ca2ca3ca4ca7d47f19cfc2a23ca13c2a7ca4cac2a12cac2a12cb3a10d8c4ad4a3ca7c7aca6c3a2f2a6d5a3c5a5f' +
  '5c4ac2aca3d7cfc2b2a11ca3d5c3d4f2cac2b6c3a4c2a2c6a8c2d48f21c3a5ca27c3aca7ca20c3aca8c2acb3a7c3d7c4a3d3aca7c3bc2bca' +
  '8cac2a2fac2aca3d5a3cacbc3a4f4a5ca4d4cf5cacba11ca4d8cd3fc5b2cb4c2a3c3ac5aca6cacd48f20cac2a21ca9c4a9c2a12c2a2c2a4c' +
  '2aca4cac4b3ca3c6d6c4a5d3a10c6ac2a11f2a4caca2d5a5ca7f4c3a6d5cf4ca3ca4caca5c2a3d5cdcd4f2c4bcb4c3a3ca4c4aca7c3d47f1' +
  '7dfa4c2aca2ca21c4a9c5a9ca2c2a3cac5a2ca4c9a2c3dc3dc10a4d4a7ca2c2a4ca4c2a6ca5c3a4d5a3cac2acaf4a2c2a4d5cd2cf2c2a10c' +
  '2a6ca3d5c2d5f3cb3cb4c2a4ca4c2aca3ca3ca3cd4gd41f14d5a2ca27c9aca2cac6a12ca3c2a2c2a2ca5c6a5cb2c5ac4a2ca6d4a9c4a9ca3' +
  'e3a5c4ac2fd8a7f3a6d7a2cd2fa11c3a12d5c2d5f2cb8c3a8c5a7ca3cd4gd17a3d20f13d5a3ca3ca3ca16c2ac2a2c5ac3dc6a7c2a2ca4ca4' +
  'c4a3c8a3ca3cbc2aca5eaca6d5a11ca10ca2e4a5ca3c2f3d10a10d8a4cdca28d5cad5f2c4b4c4a5c3aca2ca4ca3cac2d19a3c5a3ca3d11f9' +
  'd8a27c2ac2a4c4acacd2c10a2c3a4c2a4ca8cac9a3cbca6ca2ca6c2d5ac2a7ca4c2a10ea3c4a3cf3d28a3c2dc3a23ca3d4a3d5fcdcb5c5a5' +
  'c3a5ca4ca4c2d15a20da2d6f7d10a6ca2ca15c4ac5ac4a3c3dcac2ac3a5cac3a3c5a10c7a4cbca3c4a10cd5ac2a3c2a4c2a2ca13c2dca3f5' +
  'dcda3d19c4a2c3a31d4a3d8c2bc2ac6a4c2a2ca3ca6cacacd13a24d7f3d13a6ca16ca2ca2c3a5c2a4c5a13ca4ca2c4a9cac6a4c2a4c3a2ca' +
  '7cacd4a2c3acac2a2c2a3cb2a9cbc2a4f5c2a4cd16c3aca4c2a8ha23d4a3d7c5ac2b2c4ac2ac2a15cd13a24d22a7caca10c6ac2a2ca6ca3c' +
  '3a2ca2ca2ca3c4a5ca3cac2a4ca5ca2c5a9c3ac3a5cac2ad3a5c2a2cac2a2c2b3a9c3a6cf3ca4cbcad14ca10c3a6ca19ca3d4a3d6cdc2acb' +
  '2cb2c12a3c3aca3cd2cd11a21d12a8c5a4ca13c4ac2a5c2a5c2a4ca8ca2d2a8c2a4caca2c2ac2a3c2ac4a5c3a2c4ac3ac3a2c2ad4a14c2b3' +
  'a8c3a6c3fc2a3cb3ad5c7a3c4a6c5a3ca25d4ac2d7c2acb4c3b3cbc6acac5ac3d10ad2a21gd6c2adaca17ca10c8ac7ac4a2caca5gh2acad5' +
  'a7ca4ca2cac2a11c2bc2a2ca2ca2c2bc4a3c2a5d4aca12c3b2a5cac4a7ca2ca4b4ad4c5a2ca4ca8c4a4ca26d5cdcd6c2b5c3b3cb5c3a4c10' +
  'd5a27c3a2ca19c2aca9cac9a5cacbc2a5c2a2g3h2a3d6a11ca12c2a3c6a2ca4c2bc3a3c2a6d4a14b3cba3c2ac2aca10ca2ca2b3a2d4ac3ac' +
  'a6ca4c3a2c5a2c2a26d5c2d6acb5cb3cb5cb2c3a4cac8dca25c3a26ca7ca2c2a2c4b5a3ca4ca4ha3cacf4ca2d7a10c2a10ea3ca2c4a4caca' +
  '2c3a5ca9d3a15ba2b2a2c3bca12caca3b2ca2d4ac2acbc5a6c2a4c4ac2a29d5cd4a3c4bc4b4cb4c4a4c10a23ca3ca28ca3ca4ca7b6ca2c3a' +
  '2ca3ha4c2f4ca2d7a4ca5c2ac2a10c2ac6a4caca3c2a4ga3h3a4d4aca11cb2a2bc6a4ca7c4ad2a5d4aca3c2a6ca3ca2ca3c3ac2a3ca18ca7' +
  'd3c2d5a3cacb2cac2b6cbc5a3c2ac6a2ca17c5a26ca2c2a10ca2c3a3b3cbc3a3cac2a8cfc3a2d8a5ca5c2a4ea4c3a3cac4a4c3a3c5aga3h2' +
  'a2ca3d3aca7ca2cb3a4ca3ca6ca5cd5a6d4ac3a12c2a3ca3cacd2a12ca13ca4d10a3c2bc3d2b11c3a2c2a3c8a2ca9c2a2c2a27ca2ca2c2a4' +
  'c2a2ca3c4a3c6ah2a5c2a6c3d9ca5ca3c2a2c2aca4c2a4c3acac3a11c3a2ga7ca3d3a6c2aca5b2aca2c3a12c2d6a5d4acac2a9cac2a4ca5c' +
  'da27ca4d4c2d3a5cdc2d2b3cb5c3dc2a4ca2c7a9ca2c6a7ca16c2a2ca2c3ac2a3ca2ca4c3ac2a4c2ahaha3c2a3ca4dc2d8c3a9cac3a3ca2c' +
  '7agc3a2c2a9c3a4cac3aca3d4aca6c2a2ca2ba3c2ac2a8c4b3d4a2cacad3acac2a11ca4c2a6ca2c3a21ca5d4c2d5a2c2d5b6c6d2c2a3c2ac' +
  '10a5caca3c2a20c3a4ca3ca6cacacac2a3c2bca12ha3ca4ca4d7f4cbca4ca2ca2c4a2c2a2ca6g2bc7a8c7ac4a6d3a8c3acac2aca12cac3ac' +
  'b4d3acacad3a3c3a9c2a3c2a5c2a4c2a12ca14d6c2d4a2cd2c4bc3b2c2b2cdc3a9c6aca4c3a18ca8c2a4ca5c3a3ca7c3bca8c2a4ca3ca4d9' +
  'f6c2a3caca3c2ac2a6ca4eag2bca2c4a4c2a2c5a4ca8d3a2c2aca8ca10ca7c2acb5cdcac2ad3a5ca9ca10c2a35d5c3d4a2c2ac7b6c2ac2ac' +
  'a3ca4c7aca4ca6ca5ca8c2ac4ac3a3cacac10a2c2a3ca9c2a10d8a2f4cf2ca11c2aca12eag2c2a2c4a3c3a2c4a2ga11d3a3ca4ca4ca19c4b' +
  '3c2d2cac2ad3a4caca8c2a8ca38d5c2d5a4c7b4c10a3ca4c3a8c2a13c3a5c2acac3ac3a3cbc2b3a16ca7ca8d7a5f4ca2c7aca4c2a4ca7ca4' +
  'ca2c5a2c4a4ca3g2a5c3a2d4a6c2a3c3a12ca4c4ac2b2c4a4d4a2c2ac2a6c4a6ca4ca19ca15d5c3d4a2c13b2c8a3cac3aca16ca5cac2a3c3' +
  'a2c5acac4b6ca2ga20c3a4d10ca3cfc3a2ca5c3bgac3a5caf2a8ca4c2a3cdc8a4ga11d3aca6ca3ca15cac2a2c2ac2aca7d4a5c3a15c2a14c' +
  'a25d5c2d5a2c21b2a5caca10c2a7c2a2ca2c11bc2a2cbc2acac2b2cagac2a3ca9ca4dca3d12ca4ca4c2a8g3c3a5caf2a2ca11ca3c2a2c7a9' +
  'c2aca2d3a2c2a4ca3ca2ca14c2a2ca5ca2c2a4d3a6c3a37c2a7ca10d5c3d4a2c3ac10bc4b4acacac2a10caca5c14b2c2b3ca3caca5cb2ca2' +
  'ca6ca6c3a3d9a3cd4a3ca6c2a5c2aga12f2c4a11c2a4c4ac3a2c2ac2ac2a3ead3a3ca8c3a20f3a6ca4d4aca3cdc3a5ca37b2c3a8d5c3d4a2' +
  'ca2c15b4c2aca3ca5c2a4c3a3c4b2c4b4cb3c2b3ca8cbc2a8c3a11d8a6d4ca2ca10cacacac2a2c3a4cf3a13c5a2c6a6c6a6d4aca10c4aca1' +
  '1ca4f3a11d4a2ca3c2aca5ca2c4a13caca13b4ca11d5c4d3a2cacac12b6ca3c2a9ca2c3acac5b2cbcbcb4c2b7c2aca4c4aca7c3a6d8a8c3d' +
  '3a17cac2ac4a3c2f2caca10c6a2cbc4a5c2b4c2a6d3aca4ca21c2a4ef3a11d3a2ca4c2ac2a3ca2c4a29b4ca12d5c3d4a2c6ac4a3c2b5ca2c' +
  'a10cacac5ac3b2cb8c4b8a9c2a3ha6cd15ca8c2d2cda10ca3ca3ca2c3aca2ca2caca2ca8c7a2c4a5cac2bc2a6cad3a4c2a23c2a4f3a11d4a' +
  'ca3c3a3c7a15c2a16ba3ca12d5c3d6c2a2cac4a4c2b4c4a8ca2ca2c3b2c3b4c2b8cbcb4c2bca9ca2c2a5cd14c3a11d3a3ca6c2a6cacaca22' +
  'cac2dc2a5c2a5ca2ca10d3a5ca2c3a25fa12d4a2ca3ca5ca3c4aca20ca26d5c2d7c4a2ca9cb3c3a7c2ac3a2cacb2cb4c3b6cb3ac3bc2bca3' +
  'c2a4c2a2caca3d9a5dca5caca4d3a18c3a3ca12ca10c4a5c2ac2a6ca3c2a2ca2d4a6c2a4ca36d4a8ca2ca2c3d2c2a19c2a16ca10d5c2d7c2' +
  'ac4a3c2aca2cb4c2a3c6aca2c3bcb3cbc3dcb2c4b2ca4cac2a5c2a7c2aca3d5cda2c2a5caca7cd3a4c2a11ca8d7a9ca4ca9c6a3c3a3ca4ca' +
  '2d3a3cac6aca18ca5ca7fca3d3a8ca5c5a21ca22ca6d5c2d8ca3cacaca5cb5c2ac4ac2a2c7bc5d3cbc4b2ca3c2a3c2a9ca2c3a5d5ca2ca4c' +
  'a2c2a8cd3eac2a5ca7ca6d9a2caca2ca3e2a5ca6c3a6c3a2c4a2cad3aca2c7ac3a16c3a4ea2f5a2cad4a9c2a5c2a43c2a7d5c2d7ca5c2aca' +
  '3cb7c6a3c2dc10d3c3a3c2b2acaca6c4a5ca7c2acd5caca3c2a2ca10c3a2c2a3ca15d12a5i6eca5ca2ca6cac2acbc4aca5d3c14a18ca8f4a' +
  '4cad4a2caca3c2a4ca46c3a3cad6c3d4f2ca2c4a5c3b5c4a2c2ac5dc6dcd4ca5c2a14c2a4ca8cd6a4c2d3a14c2a19d15a5i2hihiea2c5a2c' +
  '2a3c9a2caca6d3c14a26cf3c3ac2a2d4a4ca4ca3cac2a2ca40ca6c2d5c2acd4f2cac2a9c3b3cac6a2c14dc2f2aca4ca8ca6ca13cd5a6d6a2' +
  '8d20a4ih2ih2a4ca3c2a5c7a4ea9d3c2b2c6ac2a21ca4cac2ac2a5d5a3c3a6c3a2caca20ca21ca5cd6c2d5f2c2a3c2acac5b3cacac2a3c4d' +
  '2c9dcf5a5ca8ca7ca10c3d4a5cad5c2a23d12f2dc3ad4a2d5ha10c2aca3cac6a13d3c3bcbca27c2a7c2a6d6a3ca8c3aca9ca10ca3ca13c2a' +
  '5ca4c2d6c3d4f2c4a2c2ac9aca3ba2c7dc8f7a2c2a7ca6ha3caca2ca3c2a3d4a8ga24d13f6a4d7cdca3c2a7ca7c5a14d4cb2c2a29c9a9d5a' +
  '4c2a5ca2ca10c3ac2a4ca2ca27c3ad5c2d5f2c5ac5a3cac2a3b3ac16f10ca7c2a6c2a15d4a8ga3ca16d11a2c4af6a4d5cd5cdca5c2a8c5a1' +
  '1c2ad4ac5a30ca3ca12d5a2ca2ca19c2aca4c3aca32d5c2d5f2c8a5ca2ca3b3a3c5d4c5f11ca6c2a6c2a2ca13d3a9ga16d11a5c3a2c2f2ca' +
  '6d4cd2cd4a6c3ac2a4c5a9c4a2d3aca2ca6c2a23ca2cf3a7c2a2d5a4c2a17cac2a4c2a33c2a2d6cd5f2c4b3c2a11b2a4c5d3c4f12acaca11' +
  'c2a9cg2a4d4a3ca2ca15d4cd7c3a21d6a12c5a5c3a6c2a2ca5d3a3c3a2c2a26cacf5a6c2a3d5a4ca5c2a21ca8c2a21cac2d6c2d5f2cd2c3a' +
  '13bc2a3c7d2c3fcf4c4a4ca11c2a11g3a4d3a6c2a2ca8d7c3dcd4c2a3ca2ca14d5a14c3a6c3a4cac4a6d4ac2bca12c4a17eaf3a12d6a8c3a' +
  '4c3a28ca12cba3c3d7c2dcd3fdcd2c3a14ca2c8dc6fg2faca6c2a2d4acac2a10cag4a3d3a16d8c4d2c2d4ca2ca2caca14d4a11cac3aca3c2' +
  'ac2a17d3ac5a10c2a2ca20fa9ea3d7a7c2bc3ac2a8ca4ca5ca9caca4b2a2bab2caca3c2ad5c2d6cdc2bc3a7c2a2ca4c5d4cdcdcdg2fa11d5' +
  'a3ca6ea3ca4gcea3d3ac2a8d12c2d3c2acd2ca3ca20d3a8cac2a2c2a5c2ac2a5ga2ca8d3a2c2dca2caca2ca2c2ac2a20ca5ca10d6a4c2b4c' +
  '3a8ca2c2a7ca15b8a5c4a2d5c2d8c5a7c3a6caca2cd5c2d3gfa10d6caca10ca6e3a2d3acaca4d15c3d2cacd3a25d4ca3c2ac3a3c2a3cac6a' +
  '4g2a7c2ad4ac2d2ca12ca23f2a10c2a3d5a3cb5caca7ca2ca7ca4ca12b3a2c2ba2ca2c5a2d4a3d3c4d3c2a8c2a6cacac2d5c2d2f3a10d7c3' +
  'a7c2a4ca2e3a2d3a5d14cacdc5bcd5c2a23d4a5c2a6ca2c7a4caga4c2a2c3d5c4a8ca2c4a21cf2a6ca4ca4d6acb5a3ca5ca14ca14b2a5ca4' +
  'cac5a2d4a3d3cbc7a5ca2ca4c2a5d7cdcf4a7ca2d8ca6c2a2cac2acaea8d16ca2c3acb3c2a5ca24d3af3a10c7a2ca4caca4ca2ca3d5cdc2a' +
  '5cac4dca23f2a4c2a4cac2a4d6cb3ca9ca14ca18ca6c2ac3d2ca3d3a3d3cdc5a9c2ab2c2a9d3cd2f5a4ca4d9a10c2a2cbcaca4d9a4c2d4a3' +
  'caca2c2bca6ca6c3a7ca5cad5f3a6ca3cb2c2ac5a3c2a2ca2c2a5d5c2a11c3ac2a2c2a15f4a9ca2c2a4d6c3a14c2a31ca6c6a3d4a3d5c4a1' +
  '0cab3a4c2a5d2c2daf3a5ca6ecd6a6h2ac2acbca4d9a4ca3ca3ca3cac2a2c3a5cbc2a3cac2a6ca2c2a3cd5f3a6c6bca9c2a2ca8ca2d4a5ca' +
  'ca3ca5cac3a16g2f3a10c2a7d5a35ca21cdc3aca2d4a3d4c3a14b2a10c2d3ca3c2a4ca2eaca4d5a12c2a3d8a8c2acaca5ca4cbc3a4c2a5ca' +
  '11ca4ca3d4fa6c4bc2bc2a9ca5ca8d4a5c2a3ca8ca14c2a4gf4a7c2ac2a6d6a23ca8caca17ca2c4dca2cd5a3d3c3a12c2b4a8c4dc3a6ca7c' +
  'a4d4a14d7a9ca2ca2ca9c8aca8caca2ca4c2a9d5c2a3c2a2c6a10c2a14d4a2c3a2c2a3ha2c3a15caca4g2f3a5ca2ca10d5a11ca8c3a8caca' +
  '14c5a2c2dc4dcd7cd4a4ca8c2b6a4ca2c2dcbca13c3a5d5a7ca2d7a3cb2a2c2ac2a2ca6cacea3c2bc2a2c2a7c3a7c2a10d4c2a2cac2a2c2a' +
  'caca10c3a12d5ac2d2a6hca15c2ac3a7f4a4ca14d6a15ca13ca14c3ac2aca3c7d4cd7a3c2a9cb7a4c2a2c3bca11c2a7d6a2caca3d6a3cb5a' +
  '7c3a5c3aeacbc2a13ca3ga3caca9cad4ca3c2a9ca10ca10ca4d9a4h2c4a14c3aca4c2a3f2aca2ca16d4a14c2a26c2a5c4ac2a2cac4d11a3c' +
  'a6ca4b7a3c10a2e2aca6c3a2ea3d4a2c2a3d5a4c3b4a8c3a3c3bcb5caca7c2a5caga13c2a2d3a10ca12ca2c2aca6ca6d9a2hahaca9ca5c4a' +
  '3c2a8ca12ca8d3a16ca21c4a5c3dc3ac4a2c4d11a14bc2b5a2c3dc3dcaca21d4a4d5a3c2a4c3a8cac3a2cac2b4ca2ca8cbca6ca12ca4d4a9' +
  'c3aca12c2a3cac2d3a2c2d9a2h2c2aca4c3a10c3a3c8a2ca9ca5c4d3a17c2a16c2a2ca3c2bcbcd2c6a4c4dcd11a2caca9cb5a2c9a11c2a11' +
  'd12a4c2ac2a4ca7c4a2cac4a15c2a4ca6ca4c3a6d4a4ha5ca7c4a3ca2ca6d2a2c2d9ca3c4aca3c2a3ca7caca3c3ac2a4c3a3c3a7c6a35ca4' +
  'cac3b3c2d3cac2a2ca4c2d13ac2a2ca3ca2ca2b4ac11a7c3i3a2i3ca4d7cd5a5ca18cac3a7ca4c2a4cbcaca5ca6ca9d6ca9ca6cdca2c2a4g' +
  '2a2d3cac3d8caca3ca2ia8c3a8c6aca7c2a4ca7c4bca37c2acac3b4cd2c3f2c4a4c2d13a6ba2c2dca3bcac7dca8c4i7ca7d5c3d2ca11bca5' +
  'ga2c5a4c2a5ga7c5ac2a6caca13d5a4c4a9c3a2c3a2g2a4d2a3c2d9ca4iai3a6c2a9cacaca2c2a9c2a2ca4c2ac2d2cda14c2a11cac2a6c2a' +
  'c5bcbcbcd2cf3ca4caca2cd13a4b6ca4bc9dca4ca5c3i4c4a6d4c9a9bca2cacga11ca4ca2gaca6ca2c2a5cacag2a7c3a2d5c2ac3a5c2acac' +
  '2a5c3agaca4caca3d9cacai6a4caca2ca10cbc3a22c2d4a14c3a3ca3caca8ca4ca4c2bc2ac2f3c2a2g2ca2c3d15a2b9a3c11a4cd2ac3a2ei' +
  '2c3a6ca2d3c3b2ca5c2a5bc3a2ca2ca10cac3a2ga10c2a4cacac2g2a5hac3a3d4c2aca7c2ac2a3c2a3cbc2a5c3a5d8a5i4a4c2aca4ca4c9a' +
  '21c4d3a6c2aca4c3a6caca9c2a5c2a3c2ac2f4ca3g2a3c4d15a4b6cbcac2a2c7aca2d4c3a9ia6d4b3ca7cae2ab2c3a3ca4c2acaca2c2a6ca' +
  '4ca2caca2cacac2a3cg2a8ca3d5a2ca8c4a5ca2cbc2a3c3a2ca6cfd5a3ci4a4c2ac2a2ca5c5a5ca11ca7c2a2d3a6ca2c2a4ca19ca6cacacb' +
  '2c2f4ca5ca2c5d15a2ca2b8c3a3c2a2c5a2cd4ca2ca5i4a5d3bcb2c2a7b8ca3c2a2c5ac3a7ca19caca2ca5c2a4d4a12ca2c2a2ca4c9a9cf3' +
  'd5ac2a2ca2cac3aca2caca4c5ag2aca2ca6c3aca5c2a2d4a10ca7ca11c2a12cacb4f2ca5c4a2c3d17a4b8a2c2a2ca3c6ac2d2cdc2aca3i5c' +
  'a5d3b2c2a2ha3c2aba2c2b2cac7a6ca12ca13c5a5c5a5d3a2ca6ea3cac2a6c4bc3a3ca8f4d6c2acacacac5a2c2a3c6bga3c3a3ca3ca3ca3c' +
  'a3d4ca13c2a13ca2ca10ca4c2b3ca6cd3cac3d2cd15a2cb7a11c4aca3d5ca4i6a6d3cb2c2aca2c3a3cac4ac2a2c2a9ca12ca4f3ca3c2b2c2' +
  'a2c2a2cd3a4d3a2ca7c4aca8c3bca2ea13fa2d6ca10c2a2c2ac4ac3bga5c3a2ca6c2ac3a2cd4c3a23c3a18c2b4ead7c4d3cbcd15acb8a7b2' +
  'cac2a2c2a2d4c2a4i2ai2c2a5d3c5ac2a2caca5caca2ca3ca26f3ca4c4f2ca3cacd3a5d3a7c2a14c5a9cac2a3fa3d5c2a10cac7acacb2c2a' +
  '4ca4ea9c2a2ed5a2ca8c2a2ca9c5a15cac2b3ed3gd3c6d3c3a2d14cb10a4b3a7c2ac3dc4a6c2a7d7c4a6c2a7ca19ca10f4a2ca3f2ca5cd4a' +
  '2ca2d3ac2a2ca19c4a7cac2a3hfc2a2d5c2a8ca2c6a4c2bcb2c2a7ea4ca2caca3ed4c2a5c2a2c4a7ca2c5a13ca3cacb3d2g2d3c5f3dca6d1' +
  '3cb9a2c2b4a11cdc2dca3c2a4c3a3d3c2dc2a4c3aga31cda3d5f3a6f2cfcac3d4aca3d3a4ca2c2a2ca13c5ac5a6hac3a2d6a9cacacb3ca4c' +
  '2b3a16cac2b3caed3c3a2c4a2c4a10c5a20cb2d6c5df3cf4a6d10b3c2b5a2cb6a2ca6cd2c2dc2a9ca5d3c3a19ca4cac3a5ca4d13fa8fcfc5' +
  'd4aca4d3a19ca6ca3c4a5h3a2c2a3d6a13cb3a2cac2b3ca2c2a13cacb3cd4c2b2cbc3a2c3bca6ca2c4a12ca2ca6cb2d5c2acd2f2cf5caca4' +
  'd8cb11a2cb5a10cd5ca2b2aca6ca2d4a6c2a3ca7ca4ca3caca9d15ca7f3ac2acd4c3a3d4a15c4a5ca5c2a17d5a2ca3c4a2cb2cacac3bcbc2' +
  'b2ca16b5c3dc2b3c4ac2bc3a9ca24cb4d2fd3cd3f7c5a4d4c2d4cb2c2b5acb6a2c2a7c2dcbcb3a10cd4a5ca5ca6c3a5c2a5d20aca8f3a3c2' +
  'acd2cbc2a2d4a8ca7c2a4c4a5c2a9ca7d4a6cd4a2b2a3ca2c5acbcbcac3a2d4a3c3bc2bcbec2b3c6b4c2a9ca12ca11cbcf5d7f5bc5a4cd5c' +
  'd4cbc3b4acb7cac2a7cd2cb2cbcaca4ha4d4a8caca2ca4ca2ca6d24a4c3a2f2g2aca4c3acf4d4a8c2a2ca2cac2a2c3aca7c2a5c2a9d4ac2a' +
  '2cd4a7ca7gb2cbca3cad6a4c2b6cb3cbc4b2c2bcac3a5c2a11c3a4g2aca2cb2cf4d8b2cb2c6b2acd5c2d3cbc2b4cacb7a5ca6c2bc2b4a6ca' +
  '3d4a11c2a11d12a7ca4d4a3c2b2af3g2a2c8a2f3ad3a3ca4ca2c2a2ca2c3a12cbc2a5ca5ca3d3a6d4a2ca8c2ag3b4ca4d8a2c3bcg2b6c4b3' +
  'c3a2cbc2a4ca3c2a5c2bc2acag2c2ac2a2cbcf4d6b15d12bc2b3cbca2b7a3c3a6cbcb2cbca3caca5d5c2a7c2a8d10a15f6a3cb3c2f3gcaca' +
  '9f3ad3ac4ac4ac2a3cac3ac2aca8cb2c2a9ca4d3a4d5a2ca4ca3ca5b2c3a4d9a2c4dg2b2cbc5b3cd2c3bc2a3ca5c2a2c2acb2c3ag2ca7c4a' +
  '2d5b10cb4c2dcd9cdcab4ca2b9a2ca5cac3bcb3a2c4a4d6c2a4f3c2aca3d9a5c2a12f5aca2cb5c2fga2ca8ha4d3ac2a2c5a8c4a12cb3ca12' +
  'cad4a3d5c3a8c2a3cac2a6cd9ac4d2gc4b2ca2b2c2d3c2bc2a11ca4c2b3ca12c2a2d4cdcbc4abc3bca3c2bcd10a4b3a2b7cb7a4c4b2c2a9c' +
  'd7c2a2f4a5d7cda7c4ac2a2c2ac3f2ca5cacbac4a3ca10c2a2d3cacad6g2a4c3aca11c2b4a2ca12d3a4d5c3a10ca10cacd10c2dc2bac5a3b' +
  '2cd5c5a5ca5c4acb2c2a7c3a5d4cbcb2c4abc4bca2cb3cd4c2d3a5b2a2b4a3b8acacac3bca11c2d8c2f5ad7a8c3a2cbca5c2a6c2a7ca4ca2' +
  'c2a2ga5ca3cad3a4d2a2d2g2a4c3a12c3b3c3a5ca2caca2d4a5c5a21c3ac2a4d6cb3cbc2bc2a2c2acd2c3bca3c4ac2a3c2a3b4c2a13d4b6c' +
  'b3a3c5a2cb3c2d5cd4a4bca2b2a5b2cb5a3c4b2a10cbc2d10f2d7a16c3a8ca4c2a8ca5c4ag2a4c3acad3a9dca19c7a2ca3ca2ca2ca4d3a2c' +
  '2aca26ca2c3a4d6c3b4ca6c2dc2bcb2c2ac6a2cac3a3cb3c2a7ca3cd3cbcb8cacbc4a2c2b4cd9a4b2cab3a5b8c4ac4a2ea6c3a3d5c2d9a8c' +
  'a2ca14caca21c2a2g2a5c3a2d3a9ca2ca4ca13c6a2c2aca2ca2ca5d3a14ca3c4a12c2a5d9c2bg2a2ca4c5bcbc10a2c5a3c3b3c2a6ca2d5cb' +
  '7c3ac5a6cb2d11a4bca2cb2a3b5cb4cdca3c3a14d13a3ca3ca3cac3a30ca4ca5ga3c3a5d3a2caca2c4ac2a18c5a2ca14d4a4ca8ca3c5a5ca' +
  '2c2acaca4cdcad4c2b2g2aca3c10bc9a4ca3ca3b3cb2ca7d5cb8a2ca4ca9cad5c2d4a3b2cac2a4b6cb4ca3ca2ca5ca8d11a5cac3a3c3a13c' +
  'a10c2a7c3acac4a5c2da5d3aca2c6aca6c2a15c3a4cea10d3a13ca2c7a4c9a3cbca4d3cbca3ca3c8bc3b3c6a2c2a2gca3bc4b2ca5d5cb3cb' +
  '3ca22d2a2c2d3a4b2ca7b11c2ac2a4ca4c2a6d8a6cacaca5ca14c2a17c2a5c2a4c2ad3a5d3a11ca6c3a3ca3c2aca2c4a13ca2d4a10c3a3c7' +
  'ac2bcd2c2a6c2a9ca5ca2c15bc6a2ca2cga3ca2c3b2c2a2cd4cbcbc2bcb2a22cdca3d4a3c4a4cb8cbcbc2a2c2aca15d5a3ca2c2a4i4a18c2' +
  'ac3a5ca2c2acbc2a2cac4a2c2d4a2ca2d3a5caca10c2a4c4a7c2a7ea4c2a4d4a7caca3c2aca2cac5d3ca7c2a5ca3caca3ca3c4a6cac13aca' +
  '5cacb3c3a2d3cdb5c3b2aba21ca5d4a2cb2c3acb13cacac2aca3ga9cad5c2a4ca3cai4a2ca4ea4ga2c2a2ca9cac3a2c9acafcfd2gd2aca2d' +
  '3a19ca2cac5a5c2a3c2a6c4a4d4a7c3a4ca3c2ac5dcd3a6c2a6ca2c3a3c5ac2a8cf2c3fcac5a7c7a2d5cb10cb2a22d2a2cd3ac2b3c4b11cb' +
  'c3ac4a3ge2a4ca2ca2d4a4c2a5ci3a2c2a6ca6caca3ca7ca6cic2a2ca4f4dgda5d3a16ca2cac9a4ca4cbca2cac2a3ca4d3a6c2aha5c4dcac' +
  'acacd3a6c2a5c3a2c4a2cac2ac2a8c3fc3f2c3a2ca2ca3c5bc2acd6cbcb6c2bc2a7ca13d2a3d4cb4c3dc2b4cb5c5ac4a2cgea5ca4d4aca3c' +
  'a5ci2f4ca7c2a9c6a2c2a6ci2ca4c2aef3d3ca4d3a11c2a2cac2a4c2ac6a4cac3ac4a10d4a4c2a8c3ac2a6cd2a5ca4hac4a2c4a4cbc6a3ca' +
  'c3f6c3a9c2b2c4ad7c2b12ca6c4a2ca7d3a2d4cb4cb2cb13cbc2ac3a11c2a4d3a12cif5c2a3c3a11c2ac2a2ca7ciga7cef3ac2a5d3a11c2a' +
  '2c4a5ca3ca2ca5ca2ca8ha6d4a16c3a2c5aca2ca2c2a7c2a4cb2ca2c2bc5a3c2acb2c3f2c8a5c2b2c3d6c3b16a2c8a2ca6d5cd3cb2cb3cbc' +
  'bc6b8cacd2cacaca5ca2c2a2d4a12cgf3c4a5c3ac3a4c2a6ca6cic2a4ca14d4a3ca5caca2c3a3ca2c2a5ca3c2aca5ca10cd4a4ca2ha6ca2c' +
  '2a2cac2a4ca2c3a6c2bca2' },
};

/** the grid of an aerial, one ground kind per cell @param {Aerial} a */
export function aerialCells(a) {
  const out = new Uint8Array(a.w * a.h);
  let k = 0;
  for (const m of a.rle.matchAll(/([a-i])(\d*)/g)) {
    const c = m[1].charCodeAt(0) - 97, n = m[2] ? Number(m[2]) : 1;
    out.fill(c, k, k + n); k += n;
  }
  return out;
}
