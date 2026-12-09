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
  'ad8a2d2ad5gd2aca2d4c2a3cadc2ada2cacda3cad4ca4dcad4a3ca6fafc2afa10ca3c2a14f4afa7c3a4e7fa19b7a2b17a7fe7aca40c9ac6b' +
  'c4b2a3ca4cbcbc7a10c7ac4acac7a16bad9c2d6adgdacd3ada6c2ad3c2a2ca2ca3d4a7d6ca3c2a3d2af2acafa10ba2c4ac2a7iaf5afa3fad' +
  'a2e13f2a13c3a2b26a7e5a6ba6ca11ca19c6bc5bc4b3c2acaca5cbc7a11c8ac3ac8aca16cad2cad10cada2dad5aca3ca4d3ac2a3c3ad4aca' +
  '6d5cda4ca2d2a4fa2df2a12c3ac2a4c2ac2a3f2a10e14afa5c11a2b26a14fa2ea7ca17c2a13c8b2c5b4c2acaca4cbc4ac2a5ca2ca2c4a2c1' +
  '3a23dca2d9a3ca2d5a8cad3cd3c2dcad5a5cda2d4a2da10d2a2dad2afa9c2a3caca3iacac2aea4f3a5e15a7c6bc2bc2a2b25a6c3a3c2a30c' +
  'a14cac6b2c4b9a3c2a3ca4c2a5c2aca3c2a2cac4ac3aca13ba16d7ca3cd5c3a3c2a2d3cacad2c2acd5a2cac2ad5ada5fa6da3d5a2fda3da2' +
  'ca2ca4ca7c2aea3f3da5e9a4ca8c4bab3ca5b16a4b4c4a2c4a2ca3c2a26da16ca3c8b5c4b2a4caca9ca6c6a2cac2ac4a29d9ca3d4a7cad4a' +
  '2ca4d2ad5a4c2ad5ca10d2ad2a4d2a3c2a7c2aca2c4ac3aca11c3a4e3a3c3a6c2a4c3aba12b11a5cbc3bc4a2c2bca6ca26c2a21c7b6cbc2b' +
  '2a10ca3c4a3c2a3c8ac3a29d9aca2d3a4da5d4a6cad6cga5d4c2a9cd2adc2da3da4c2aca7c3a2c8a3c2a6c4bc4ac2a4ba3bca2caca21b10c' +
  '3b5c3bc3a2c4afa3ca15c2a21ca12c3b14a10ca4c3a2ca6c2ac2aca2c4a22ca3d5cd10ca9d4c2a3ca4d4ca4ca2d5ca6b2ad5cacadad2afa1' +
  '4cba5ca2c2a2c3a2c2a3c5a11ca2ca7c2a6ca16bc3b3c4bc6bca2c4a3ca17cbcbca4ca16ca9c4b6cb3caba10ca6c2acaca7c6ac2a23ba3d4' +
  'acad7ca5c2a2d3cac2a2c2had7c2a2cd4a2ca2ca6d3a2caca3fa8c2aca5dabc2dc3a4c3a5ca8ca12c2a3d2a3c2a13ca8c2b3cbc3bc5bc3a3' +
  'c4a21c5a5ca2fa24c2b5cb3cb2a3ca7ca3ca2ca3c3a6c5a3ca23bca5da3d5aca4ca2d5acacaca2dad7cbca2d4ca4ca5d4a2fa6ca2c4a2ca1' +
  '1c2dcbc3a2cbca3c3a6f2b2a11cd2ada4caca18c6b2c11a4ca3c4ae2a11ca31ca13c2b3cbc2a2caca9c2a8ca11ca31caca4d2ad5a7d5ca4c' +
  '3d5c2a2d2c2ad4a2ca5ca2d4af2af2acacacaf7af2acada6cb2c4a3c2a2ca8f2ac4aca7d3ada24c2b7c6a13c4a18c2a8ca2c2a30cbc3b2cb' +
  'aca9c2a56ca2d4cad2achc2ad3acda3cacd6c2a2cad6c2a3ca5d4ca3f3c6af3af7aca8cbcac2a2ca2caca11e4a5ca4d4adad2a20c2bcbc6a' +
  '3cgea29ia16c2a26ca4cac2bcb2a12c2a10ca13c2a28ca2d4c3d3cad5acba2cac2d5c2a2c2acd4acdcaca5d4a2cafacaf5a3f10acaca5da2' +
  'ba9caca11e10a5dad2a2cga21ca9ea13ca2fa17ia15c2a23ca11b2aca14ca9cac2a10c3a13ca14d5aca2c2d2a2d2aca4c2a2d5a8d6a4cafa' +
  '3d3a2f2ac2bc2af9e2f7a8d2ac3a7c2a5ia6e10f2a4fad5caca29ea3d3a6c2afafa22ca8c2a8fa20ca5c3a39c4a27d3ca4ca2d3aca6c3d5a' +
  '8d8a2cba3d2ada2fa4bcabaf7a3f2a3f2ef3a2fdad3a2b2ca6c2a4iaca2fa2e10f2a5fd2aca26fafa15c3a2fafa14fa7c2a7ca80ca21c2a6' +
  'da4ca2cd4aca3ca2cd5aca6d4c3d4a5d3a2f2abafa2fa3f6eafa2ca3efef2a4d6abcaca4c2a5ia4fa2e9a9d2fafca6ca3e3a5fa4f7a11c2b' +
  'c2afafa14fafa2ia4c2a4c2a4fa23ca17c2a10ca11ca32ca9ca3d3cd3a2c3a2da2daca3c2ad5acacd4af2d3a2c2a5fa2f2af6af4ac2a2ef5' +
  'ca3d5ac2bca4ba11da2e9a9d2fa2b2a2ca2e7fa4f2af2a3fa3ca4ca5cb2c2afafa13f2a2f2a5c3a3ca47c2a10ca52ca2cd4c3d2a2cad4adc' +
  'a3ca2d5a3c2ad5f2a8caf10acac2f2a3c3af6a2ca2d5ab3ca9c2a7e9a4fa4dafa2b2ae11fa4f3a2fefa14cbc4a2f2a11eaf2a11c5a47c2a6' +
  '4cd5ac2a2d2a2d4a3daca2d5a4c3adc2d2afa2f2a2fa2f3e2f4e2ca3ca7ca10cad5a2b3a4e7a3c3a5e5f6afada4b2ae12a4f2af5a7ca5c2b' +
  'c4a3fa11ea26fa34fa4ca5ca11ca3ca42d4caga3c2d3ad3ca6d5ca3c4dadc2ad2a3fa2fa2fe3f6a2ca3ba2c3a10cba3d6ac2a5e9a4f2a5e3' +
  'fa5f2ada2c2b2ae12fa4f2a5da4cac5a3c5a3fa7i2a6e2a10fa3fa6fa34fac3a21ca41d4ac2ad3c2ad5a4ca2d5c2ga2cad4ca4d2acaf5af4' +
  'a10f3c3bca3ba7bcba2d5a2da5e9af5a2f2e4a9dada2b3ae11fa4f2a7ca9ca3c4a3fa12ia3fae2a17fa37c2bca20c2a40d2aca3d4ada2d2a' +
  'da4cd4acaca4d5a4c2ad2a2f2e3f5a4c2a3if3c3bca5i3a2fdca3d6ac2a4e9f4afdf3e11a6cb3ae12a4f2a5cac2a3c2a2ca2cac4afa23e2a' +
  '8f2a43cbca62dcacad4adad6adacad3a5c2a2d3c2a6cad2a2faf3a8icaca6c2ac2adf3a4df2a5d6c2a4e9f8afe11fadca3b2cae12a4f3a2c' +
  '6bc4a5c4a30e2a6ca43c3a65d10cad3ad6a6cd5a9d5a4fa2ca8cad2f3d2a4f8cf4a2cad6a3fa2e9fef4a2f2e11a7b2ca2e11fa4f2c6aca30' +
  'da16e2a47c3a10c2a50dad3ad5cadad8c2a3cdad4a5c2dad7a6c2d2f3d2faf19a3fa2fa3fd6f3ae10f5afeafe11a2da3b3c2fe11fa3f3ac2' +
  'b2a28fa13ca57c2a13ca48d3ad8a3dad4ca2cacad4c2a7d11a2c5f7a5f2a2fa6f2a2fa3f3a3ca2d5f4e10f4a4dae11ca5b3a2fe11a5f2acb' +
  '5a3ca2cada13ca14faf2a2ca69ca48d10a5dad2adca3c2d4cgca3ca2d3a2dcd5a2c3ba3f2a2fa3f6aca2f14ac4ad6fa7e4f7efdfe11da5c3' +
  'bcae12a4f3ab5a2c2a11ca6c3a7fa3dfaf5a118d8a5d2a2d2ad2c2ad4ca4ca3d5acac3d4a3ba2f10ef6a2df8a2f4a2c2bad6a3c2a2fa5f3e' +
  'a4fe11aca3facb3a3e11fa3f3ab5a14ba8cba14f8a115d7ca3d8ad3ad3c2a5cd7c3ac3d4a6f10ef6a3f5a3c2afca2cac2ad3fd3a10ca3f2a' +
  '5e11a2c2a4cac3ae11f2a3f3cb3cef7a15c2a8fa8f5ac4a110d7a2d4acad3ad5a6ca2d6a2c3a3d6a2ca2f10a3f2a2cac2a2fac3bca3c6ad7' +
  'a4c3a2c2a4ca4fa8e3fa7fabc2ae11af3a2f2ab3ce7fab2a3ba3f2ae2aba8fa11f2c6a38ca12c2a56d8ad2adc2d4a2cacaca3ca2d8a6d4a2' +
  'd2a5ca4f2efadc3ac3a2c3fab2cacf2ac4acfad7a3ca7c5a6ca18b2cae13f2a2f2ab3ae7fa2ba2b2a3f2ae7a5f2a11fac6a4fa32c5a2ca3c' +
  'ac2a3ca55d8ca2d5ac5a5d11a4d3a5d2a4c6f3ac4a8cac3baca4cb2ca2d9af2af6a7caca16ca4c2a2e11fa2fa2f2ab2ae8a2b2ca8e9a4fa1' +
  '3c6a36cac4a2bca2cac2a56d6a2d3ad8c2ac3a2d15ad2a8da6c4a3bcac7a2c3ac4a4c3a4d12ad11a3fa23c2ae11fada3f2cb2ca4fa5b2a3f' +
  'a5eae8fa17c3aca38c4a2cba2c3a57cd8c3dada2d3a2d13a19d2a10dc2a2ca18f4a3d3ad27f4a9ca8c2ae11fda4f2a2b2a6c2a2b2afafaca' +
  '2c3ae7a3e3a13ca41cb2ca3cacbca58ca4d2c2ac4a2fad2a3ca7c2a6ca15d2f3a2f3a4f2a6c2a6da4da3d34fd2af2a9fa7bae12a5f2a5c2a' +
  '4ca3ba2f3a3cac2a3e4a3e6a51cb2c2a5c2a6c2a51dc6acbcbac2a2fd2a3bha6c3a4cacac6aca13d3ad7a2d20ad2ad25ad8a2f2a2ca13e11' +
  'ad2a5c2a3f4ea4f2afaf2a3ca12e9a37ca11bc2a7c3a3c3a51b3c6bdbdca8c4a20ia4ia5d13ad6a18d3ada2d27ad7a2f2a13e11fda5f10af' +
  '4afafaf2a15e13a5ia28ca20cac3a3ca52b4c2dbdcd3ca2ca3fa19ia5ia13d5ada4d31ad7ad9fd11ad7af3a8cae11fa5f9e2a4faf3a21e10' +
  'a35ca21c3a56bcb2c2b2cbcb2a10ia21f3acac5ac3ad2ad12ad3ad3a11f8dad10a4fa3d10ad2adad3af5a5ce8a9f5e6a2c4fa2ca23e7a50c' +
  'a7c2a56ca5c2b5ada2d2a3c7acac3ac2a2c3a2f3a8ca2bad2a8f11a9ca2c3a3f3ad8a2f10df4d2f4d5ad3af3d2afacae3aea2ca8f2afae6a' +
  'dc4afa28e3a27ca3c2a13c2a5ca63caca3c4dca2da2d3fac2da3c14a3f3ac3e4c4ad2afa5c6ac4ac3d3adc3ad2bc4af2d8f2a2dadad8fd3a' +
  'f2d2f2d6ad3fa20f3acae6a2c2a3fa14fa2fa28caca2ca6ca13c4acbc2a3ca63dc4acd2cbdaf3a5c7ac5dc3bdc2a7e8aca2d2a3c2da2c2a5' +
  'cd3cdcd2cd5c3bc2b2cafda2d3adfa2d2a2dad5a3d2a4d2ad10ad2f2a17f4a6eafa5f2a14fa29c2bcba2c3a18c2bc3bcacdc4a8c2a51bcdc' +
  'ac2d2bd2a9cd2c19a2fa3e8a2cad2a3c2dac5a3c5a3c13bc2afd2ad4a7d2af2adca3d3acad3a2da2d11a18f3a7fa5f2a17fa26cb3ca15c5a' +
  '4c4acac2bcb2ca8ca54cdcacd2c2ac2a3dacac3dc2a2e10a10e8ac2ad2afac4b2cdbca2cacadcacdc2acac3dcac2abca4d4a8da3d3a5dada' +
  'd3a3d2a3d10a5ca10f11af6a39ca2cbcb3ca15c3b2a9c2ab2c2bca61db3cdcd3c2dcda2d3acac2da2e15fa5e8fc2bd3a2c2ac6aca2caca3d' +
  'a8d3a2gcb2a4d4ad2a2ca2dcacd3a2dada4d2a4d2a3d2a2d9a11fa4f15a19fa10fa10c5bc2a15c2b3ca11cb3ca62d2ad2a2d2ac2d8aca3ca' +
  '2e15a2c4e3a2e3fa3d4a4c2a7d21a2b2a4d4a2dada2d2ca2da4d3a3dad2a3d3a2d2a3d2ad5a2d3a4ca2fafa4f11a21fa9fa8c2a3c4a16cb4' +
  'ca11c5a62d20aca4cae2a7e6a3e6afe3fa2fd7a2fa6d2acad13a3d3c2a4d4a2da4d2a2cd2a4d3a3dada3d2a2cd2a5d13a11ea2f9a20fa18c' +
  'a4c5a16c3a14ca66d17cd2ac5a2e2fa5e7a4e6fe3fa3d11afa4c2dc2a2ca2c5aca4d2a3fa2d4a8dcacada4d2aca2d3a4da2cad2a4d4a2d10' +
  'a9faf9a24fafa11ca6c4a17ca82d16acd2acac3dae2a6e7ae8a2e3facad5a2d8a3c3a7c2a8d2a3fa3d3a3ca2dadcacd3a3d3a9d2a4da5d2a' +
  '5d6a5da5fa3f7a24f2afa10c2a7ca7c2a22c2a69d7c7a3cd2a2cdc3ae15aea3fe8facad3a8d7a3cafa3cb2cac3a3d2a3fa3d4a5d3a4d2a4d' +
  '7ca3d2a3d2a3cada5d8a3d2a8ca3f4a38ca16c3a3ca8c3a6c2a83c3a2da2c3da3e14afa3fe8facad2a9ca2d6a7cb4cb2acad2ca2fa3d3a2d' +
  'ca3d2a3da4cadaca3d3cad2a2d3a7da3dad5ada2da3da4da6fa38ca18cba2c2a7c2b2caca74cad5cad8ad2a3c2a2bcia4ba4ba2fcaic2ae5' +
  'a3faca2dc2ac2a2c4afad10a3ca2b3acad2a3fa3d3a2daia3da10d4a2da2cad2ahdada2dcada3ca4d4adada6da4da3f2aca36ca18cbc4a7c' +
  'bcbc3a74cad18ca2dca2c2a8ca5ca3cae5fef2ac2adc2ac4a6f2a3d9a2ca4cad2a2cfa3d4ada5da2cad2a4d2a3d2a4da5dadadada5da3dad' +
  '3a10da2d4a4c3a16fa34c5bca3c2a3c3a77d20cac4a2c2a11c3fa2cae5fefa2c2ad2c2a4e4abcf5a3d6a3cbacad2cacfa3d4a4fa2da3da6d' +
  'aca7d2a3cd2a5dada7d4a4dadga3d2ad4a3fa4c3a10f3a34c4aca3cbca4c2a77d15cdc2dcac3aca20cae5fefa5d2c2ae7abcaf2a2f3a2fad' +
  '3a2b2a2fd3acfa3d4ada3fadga2d3ada2d2a2d2afa3da4d3cadadadaca3dad4ad4ca4dada2da7dada3c3a7f3a34c3bca5ca84d3ca2d7cdcd' +
  'cad2adcaca12c6a3cae4a2efeaca2d2c2ae7acbcf2c5ba2f2ad2acba2fd2c3fa3d4ada5dca3d3a2d2a4da5d2a2d4a4dada3da3d4ad5a6d3a' +
  '4f2ada9c3a42c2bca90c4a15d2acac3a10c7fa2cae4a4ea2cad2bdae8abcf2e3a7fad2abaf2ad2cba4d4a2da7da2da4d2a4da2dad2adacd1' +
  '0a2d2a2d8a2da7da20c3a14ca26c2a96c8d3a2d2acad2c2a5c4ae5a4cae4f2eaea2cad2c2ae8a2f2ae10fad2a3f2ad2a2fa3d4a2da3d3a2d' +
  'ada3da2cacada2fad2a2cad4cd6ad2a3d2a13da25c3a130d11cd6ad2acac14e5a4cae4f2eaeac2ad2a3e8a5e10fa2d2a2f2adaf3a3d4ad2a' +
  '10da4da5d2a4da2dad4cd6ad10a40ca76c3a49d19cdacac2a9e8a6e4f2e3ab2ad2a3e9fcbae10f2ad2acaeaf2acfa3d4a7dca3d3a3d2ada8' +
  'd2ad13ad11a2dada14da4da6faf2a81c2a50d21a3de18fa4cae3a2e3ac2ad2a2ce9fc2ae9af2ad3af2afac2fa3d4a7d2a3d2a4dada2d2a4d' +
  '2a4d4ad6ad10a5da18d2a6fafa12ca14c2a105d16c2ad2a3ce18fac4ae8a2ead2a3e9ae9a3cafa2da5cdacfa3d4a2d2a3da2cada3dfd2a5d' +
  '2acada3d5a2d5ad13a2da26fafa28ca4ca100d14c5d2a3be18a5e10a2ead2a3e7ac2ae8fdaf7a2cadad2a4d4a2dafad2a4d2a4d2a4d2a4da' +
  '2d12cad14a31fa12fa71c2a63ca2d2acabe28a3e2fa4d2a2e10ae6a6f4ad2a3dc2bca3d4a2da2d2a5d2a10d2ada2dacd6ad6ad15a29fa13f' +
  'a43i3aia72c4d5a2d3c2da2d2abf2e7a6e6a6e3a2fe2a4d3a2e8f2a5e6a3ca3d2acadb4a3d4a2da2cada5da5d2a2dada3d3ad6a2d5ad3a2d' +
  '7ada34da9fa37ia6ia75d9ad4cd3ad2acacae6a4eae15a3e2a4d3c2e8f8af2e2acae3a2da3da2ba4fd3a5dad2a8d3afa2d2a3d3a7dada28d' +
  'a30fa3fa2c2a37i2aia75d21acaca2e5a6e11ae8aca2d3ae10af3c4a2efe7fd2a2da7d4a4fad3a8dad2aca7d2a4da4da53ca5fa3fa3ca35i' +
  'ai3a28c3a45d7cd9c2d2a7e16af2afae8a2cba4e10af3c2adcae7fefd4a2ba5d4a7dcaca6d3a4d2a2cad2a3d2a4da27da26ca7f2a37i3ai3' +
  'a28c3a45c5dcd2cdca2dcdc3daca5e2a10f5a2ca2e8acb2a3ie11af2ac2be10afa2d2a4fa3d4a7da10d2facda6d2a3d2a4d3a54da5f2a37i' +
  'aia79c4a2c2a12d2aca3cafa4e2fa8f2acafd4a5c3a5e10af2acbcae9a2fd2a5fa3d3a7d2fa10d2a3d2ca3da3ca6d3a101ia26ia52fa11c7' +
  'd3aca2ca6c10aia5fa3dacac3aca3c2e2ae8f3acbce10afada5fa5da8dada7dada3fd2a4da4d3a3da53ca6icfa118f2ad21a3cac3b2c2a8i' +
  '2a13fc3a5ca4e8af3abcae9a2fd2a4fa5da3da5da10da2dad2ca3da5d2a3dada41fa17cfa114caf2a3d21aca2c2bca7ia24fa9e8f4cbae10' +
  'afd3a3fa5da3da4d2a5deadada4da5da5da4d3a3da37fa2da15fa114f2a2d8a2dad3ad2adadca2ca8c2ac6ac3a9caca3ia5c2a4e8af3abca' +
  'e9a2fd3a2fa2ia6da3d3a3da5da2da2d2a4d2a4da4d3a41da17cfa112f2ad6cd2gdcacadc2ac3dadca6cac3aca22c5a6bca2cae8f4b2ae10' +
  'a3d3afa2ia6da6da2d2a3d3a4d2a3d3a4d2a3d2a28da32f2a108ca3d3cada8cdcaf2acacadafa2c4ba31c4a5ca4e8afa2c2be10a2da2da4i' +
  'a6da16da6da2d2a5d2a4d2a47fa5fa6f2a104c2a4d5a4f2c2afa3c2a2cac2aca2bcb2ca13b3a21bca5ca3e8aca3bae9a4dca4iada10dca2d' +
  '2a5da4d4ada4cad2a4d2a60f2a103ca3d6a8c3a2c4a3c4bcabca12babc6a19c3a5ca2e8ae2a2bce8a2facdca12caca7da5da4d3a2d3a2ca7' +
  'da48fa12fa106d6a7d2ac9a2c6a2ca8c11a22caba5c2a2e11fcbae9fadc2a11c3acacdca2da5da5da2cd2a5d2a3d2a59cafa98bca3d6a7d5' +
  'ac4ad2c8aca10ba5ba8ba18caeaf2a4cae11facae9fac3a7ca3ca3ca4da5cada8ca5dad3a2d2a39da21fa96ca3d7a7d5ac18a2fa4ba3ba11' +
  'fa21ca3f2a4c2e2ae7a2fae10fc2ba26dad2a4da6da4d2ada2da5da10da22da20f3a92c2a3d6a9d5a2c3ac2a8e3c2afa14ca28c2a3c2a3ca' +
  '4e5ac2faefe9a2c2a17c2a6dad3aca2da2cada2ca7da2ca58f2a91ca3d8a6d6a2fa2ce16aca3b2a7c2a3c3a32ca3ca3e3ac2a2f2afe9a3da' +
  '6fa10b2ca3da3d2a4d3a2d3a4d2a3d3a58cf2a60c2a25ca5d7a7d7f2a2ca2e4fe2ae8a5ba8f11a29ca3c3a3c2af5acae9acda6fa2c2a2faf' +
  'a12da4d3a3da5d2a3d3cda28fa10da13d3ca3c4a54cb2ca20c2a4d8a9d5af2ac3a3e4fe11ac2a3ca7f11a30ca3c2aca3f6abce9a2cfa5fa2' +
  'b2a4fafa9dada4da4d3acd2ada3d2a52ca2d2c2ac2dc3a54cb2a24d9a7d7afa6ca3e15a2c4aeaba5f6df2d2a34c2acfaf6a2bae7a4cfa5fa' +
  'cb2a3f4a5da6ca8d2a3d3a4da4da20fa4fafa14f3a3c2a5c2d2c4a54c2a20d9a8d6a3fa6fa5e15a2c3aca8fa4f2a35ca3cafaf5a2c2a3e5a' +
  '4c2fa5fc2a2c2af4aca2d2a4da5da4d3a3d2a4daea2da20fa6da20cac2a3c8a64ca8d9a11d4a2f2a7fa6e15ac6aca48ba2f7a10e4fa5cfa6' +
  'c7f3a5d2a2cada3cd3a4d2a3da4d3a3d2a8da18ca19d2c3a3dc2da71d10a11d5a3fa5f4a8efe13c3bc5a14dad2a2ba27caf6a2cb2a3ca4f3' +
  'a5c2fa4dcbc3acaf3a2da8d2ca2d2ada2d3a2d3a4d2ca2d2a15ca2ca3ca2ca2cac2aca2c2a2ca2cacadc4a2cd2c3a48ca17d11a11d6a2fa2' +
  'fa4f3a5c3a2e15cb2c2b3ca13d2ad3aba27f6acab2a5ca3faca13c3a3faf4a3cadacacadaca8d3a2d3a3d2aca3da6cadca5c2ac2a2ca22c6' +
  'a4c5a16cb2ca23c2ac4a6fa3d13a11dad3ada8f2af3a7cbc3e10a5cb2acb2cbc2a2ca10da4ba23caf8abcb2a9cbc15afac2a3fa6fa2cacad' +
  '2a5ca8d2a4d2a2d3a4ca2da8ca9f2a21ca7c4a4c7aca3cb2ca23cbacbca6d10ad2a6f2a4daca2d2a3c3a4cbaf3a5c3acbcb2a6e4ac3a6cbc' +
  'b2c2aca5c4a10b4aba5ba9f2a26f3a5f2a7caf2ada3ca7da8da2da10da3da8ca11d29a27ca2cbca14ca5f3a4bad15a9fa3d3ae2a7c4a4ca9' +
  'c2a2cbc2ba6e4aeae5ac2a4cb2ca8f3a6c6a42c8afa5ca7fa5ca2da4daca6ca6da2da2daca14dad57ad2a2dfa23d21a5ca2f2a4d5ada10c5' +
  'afa16b2cba4caeae2ae14cbc3fa4d3ada6d3a2dc2da2cdada19ca4c3ada2da3d2ca3cfa10fa2fa5ca2da3d2acda9dad3adc2a2ca9d18ad4a' +
  '17d65a3da4faca2f3a3d8a7cbca4cbc2a13ca5cb3a6efe2ae14cb3a2f2a6c2a2c2ba6c2a2cb2cbc2aca8fa12ca5d2c2bdc2a6ia6c2af3a4c' +
  'a2dea3da2fa8dadad2ca8fa2d17a2f9a10fa2f12a7d9ad4a3d11a2d4a3da2d2a7f2a2c2a8d3ad6a3f2ac2a3c2a5c3a9c4bca3c2bc2a3fae5' +
  'ae8acae3b3cafa4b3ac2b2cb2a6c2a3cb3a12fa18c2bc6a5ia10fada2fa2d2ca4dca2fa9da2ba7d11ad2a7f2a6f3d8a3d3a7da10d3a3fa2d' +
  '2a5dada2da5da15ca14d7adada3fa3ca2cba8fa10c7bca2cb3c2a6efe2ae7a2c2ae2a2ca7b3a7ca2c8fb5ca10fa5c2a11b3ca17ca3f2daf2' +
  'a11df2a5c2a2ca6d13a4c2af4a3d32ada3da2d3adaf4a16fa9caf5a7d5a3d2adadf3b3a2c3ab3ca7fa12cbcb6c9a6e4a3e5a2bcdb3ca2fa2' +
  'c2ab3a2c5a12cb4cfa9fa18ca2c2a3c2a11caca2fdaf2a4caha5fa4ca2ca6d4ad5a3fa3f2a6da2d6ad4ad5ad17ad13ada2da31da2d8ada3f' +
  '3b3a3c2a6b3ca5fa14b11c2a4c3a2cae4a2c4ac4b2c3afa4cbcbca2f2af2afaf2a3fa2f2cb4cfa9fa16ca5fa10ia5ca3f2daf2a3c2acada5' +
  'da10d6a12d13fdadf15df5dadfa4da3dad17ad21a2d6a2dadf6cb2ca3c6a8c2a4fa11c4ab10ca7c5ae4ac2a3cac3ac2a3fa4c3a2ba2f5g8f' +
  'a2fb6fa9fa14cac3af3a4ca3d2fa5ca4fdaf2a4c2a2da2ca8d7ad3ca10d6fdf8a5fa7faf5a8f3af9af3afafaf2d2ad3a4da5d4a2da3dfdf9' +
  'a5cb3ca17ca3fa10c4b2ac6b2c2a4f4e16ab2c2ac2a2fa4ba4b2a2f4g9fa2fb6fa9fa14c2bcaf3a2e3ca12ca3fa3fc2a2ca6ca5bad4ada2f' +
  'ac3a4d3a2df4af5a16fafafaf3a22f2ababa2f29a3fa4cac2a5cb3a16c3a2fa10c2b4ca7ca4f4afae16acbca2bca7ba8f4g9f3ab5afa9fa1' +
  '3c2a2f2a3e5a2ea8ca4f4afa8c2a5b2d4cda6d2ad6f6af2a20f3a2f3a3f2a2fa8f2aca2ca3ca2c4a12fa2fa11c11a5fac4a4ca5ca5c3af2a' +
  '10cb6ca10fa2f3ade5fe10ac3a2c2a3ca11f2a2f2g7fa5cb2c2fca5iaf2a14f3a3e7aca4da10fa10c2a5bd7a4fd5adf8a4fafa20f3gfa5b2' +
  'f3a8f2a4ca3ca2ca4ca3c3aca3ca2c3a2ca2c11a24ca4c4a2fa10cb6ca2bca6fa2f4de17c4a4cac2a9f7g7a7fa4c2a4ia4fa12f3ae10ca4d' +
  'a6fca2fa8c2a4dbd7a5d6f6a36fafa4fg2a9f3ca2c2a15c3a3c4acdca2ca2ca20ca2c2aca6ca4bc4a5f2a5cb6ca2bca3c4a3f3de17cbc4af' +
  'c4ac10af4g7a3e4a4fca7g2a13cf4e10acfa2f2a9fa4c4a5bd5a4fa2da2df3a2fa32f6a11fa10f2a28ca3c3aca12cba12bca9c2ac3a2cfa8' +
  'da3c4bca3ca3c6a4fae17c5acacb3a4e7af4g7a2e5ba3faca6g2a13caef2e11ca4d3a5f3a2cabca3dabcad4a2f2adad2af4a4fa18c2a11c8' +
  'a4fa15f3aca2ca25ca13ca2caca9c4a4ca5cacbca3ca6c4a2ca3b2ca7c3aca5fae15aeac2ac3ab3cae10f5g7ae6ca3fa8dgfa5ca7f5e10ca' +
  '5d2a6fa4ca5bcd5a2fad4af4a9ca10c3a2e22a7fa3ca6faf3ac2a2c9bc2ba5f5a2ca2ca2c3a2cba2c3a2ca8b3caca5ca11fa5cb3c4a3ca8c' +
  'bc3a2ca2dae15afa3fc5bcbae10f5g7a2e5ba4faca5fgfa14f2efe10aca4dad2a4fcaca7d2a2da2fadad2f5a17c3a3e23a2ga2ca4fa9ca2f' +
  '3a6ba3b2a5c2a10c2a2c4a2ca4c2ba12c2b2cac2a8ca5ca6cb3ca14fac2a4c2a3e12ae3a4faca2cb3ae9af5g8ae5bc2a10fgfa12c3af2e2f' +
  'e4ae2a7dadca2f2ca6cada4fad4af4a15c3a2e12ag18a6fa12f5a9ca2cacbabcf4a16ca2c3a11ca5c2a11ca3c3a6cb3c4a9c3ac2a9c3a4c7' +
  'a2f2a2fa5b2caea2e3a2e2faf3g8ae5a7fa5dgda12cbc2af6e2a2eac2a4dad2a2f2a3babaca4fad3ad2fa19e10ga2g6a2e18a2ia13faf3ac' +
  'a4ca2bcaba2cacaf4a3f2aca11c3a2caca10c2ac2a15bc2a3fa3cbc3b2c3a4fc8a4ca2fc4a3c2b3c2a2fa3fa6bcaeae8fa2f2g8ae5a2c5fa' +
  '5dgda12c3a3f7a4cbca3da7cb2c3a2cafad4f3a14c3a3e5ag9e25a12ca5f4a3ca10f14a13c2a2c3a4fa5cbc2ba4c2a10caca3fa2ca3cbc3a' +
  '2fa3c4b3c2a3ca2fc5adbcbcbc3afa3fa9e10a2f3g8ae12fa2ia2dgfa14f4afaf6a2cb2a3f2a3da2ba2dca3fa2d3f2a19f2ea2g6ae5f3e24' +
  'a12da5f4a4faf9a9caf2a16c4a4fa6ca7ca16fa3ca4ca6fa2c5b2cac5a3c3a5cd2ca3faf3a9e11af3g8e13fa5g2da9c3a2ca3c6a2facb3a2' +
  'fa4d3a2cdaeafa2d3f2a17c2a3c3g2ae13ae23afa2f2afia8faf6a3f5a2c2a2ca4e3af2aca15caca4f2a29f2a12f2afa3c3ac9a6d2ad6a2f' +
  'a4fa3c2a2f2e4ae5f5g8e13a6g2fa10c2a2faca3f3a5cac2a4fad6ahafa2d3f3a17cafg2a2e18fe2fe20afa10ba4faf11a2c2a2e11af2aba' +
  'c2a11c3a14ba19cafa7ca4f2a2fa3ca3c5ac3a5dadad2ada2c2a8cb2ca2fe4ae4af5g8e13fa5g2fa9caf3a2e2a5f3ac4af2a2d7a5d3f4a14' +
  'ca3caf2e19ae25a4ia2f2a3bafa3f9a2c2a2e14af2a3ba12c4a12c3a18c2fa7ca3fa3f2a3cad2c2ac2a2c2a4da3d4adabc3a6cb2ca2de4ae' +
  '4a4f2g5ag2e13faia3g2fa10f2da2e8a5b3cafd15af2a10d2a4ca4g2afe19fe25a6fa4fba2fa2f6a6e10a5f5a2ca14c2a6fa6c3aca20fa9c' +
  '4afa3c5aca3c2a6ga2d2acad2aca9ba3f2e4ae5f2af9ga2e11fa5g2fa10fa2e10caeacb3ca3d13f2a12c3a3f4a3f2e19fea2e22a6f3a9f5a' +
  '3e10a2f5af7a16c2a6fa6c3a19ba2f2a8cbca3fa4ca2c2a2c3a6ga2d2a2d3ac2a4fa7f2e4ae4af8a2f3afe11faia3g2fa3ia4ca3e11ae3cb' +
  '3cd2ad12afa9caca2f4a9fe21f2e22a6efa2fa7f3a2e9ae4f2a4ca3ca2f2a11cac3ba13c2a5ca14ca2f2a4f2a2cb2ca2f2a10cbca4dacac5' +
  'da3cbca2cac2a5fde4ae4f3a12fe11f2ia3g2fa7c2a3e14c5ad13a2fa8c3a3f2a12f2e20f2e22a9f2a7fac2fae6a2e2f2aca2bcac2a2ca2c' +
  'f3a8c2b2c3a4ca8c2aca18c2faf2a2fafcacb2c3f4a8c5a2da4c2d4acb3c2ac4a4f2e4ae4f3e3fae2fe3a2e11f2a4g2fa7caea3e11ac2af2' +
  'd4afd9a2fa7c4g2f2a6fd4a2f2e19a3e22fa3f2efa8c2acafafe4fef6aca13cafa6b4ab2cba3c2a8c2a20c2a3f4a6cacaf6a4c2bc2aca3da' +
  'dad2ad3ab10c2a3f2e4ae4fafae3a2ea3eafe2a5f2af2a5g2fa7ca2ea3e9cacaf2d4a5d8afa8fg5fadad8a3fe44a4f2afa7caeaf14aca16c' +
  'af2a5b4a2c3a13c3a16ca3cafa2f3a9f9a3c2bcac2a4da3ca4c2bc2b6ca3f2e4afe3f4ea8fa4fa4f4a6g2fa8ca5e8c2af2d5a7d7afa4ca3f' +
  'g5f3a2d8a2fe44a4fa7ea2e4f11ca20cacf2a5bcb2c2aca14cb2a21f3afa8c2f10ca3bca6ca9cb2c2b5ca3cf3efaf8a7c2a3c5a5ca2da4g2' +
  'fa10c2a3e5bc2af2ad4a2dac3a2da2dad2a4ca4fg5f2a3d8a2fe44fa8ce9f8a24ba3f2a5bc5ba29c2a7f2a3cbca5caf10c4bca6f4a6c2b2a' +
  'b4ca2ca10cada2c3d3ac3dcaca2ea3fadcd3a4g2fa5ca3ca7e2ac2fad5fda2cdcb2aca3dca3c3a5fg5f2a3d8a2f2e43a9e11f6a4f2a23f2a' +
  '5c3ac2ba13caba8ca2c3bc3a4f2a3b2ca2facaf11c3b2a2cafe3fea2da2dacbc2ababc2a5d3a3cdcada5d3ad9ad3ad3a7g2da4c2a4fa7c2a' +
  '3d5ad2a2c2b2a5d2a3cg2afa2facg5dfa3d8a2f2e37f6a9e11f6a28f4a4c3acbca24cbcac4aba4f3afcba3f2caf11c2abca2c2fe3fea3dad' +
  'a3ca3cac4a2c2d2ad5ad2ad3ad6ad5ad3a11g2da4caca4fc2ac4afd5fd3a2caba2f2a2fad2c2g3f2a2fa2g6fa3d9a2fe37f4afa8e13f5aca' +
  '26f4a4c3a2b2a25cbcb2c2a2ca4fa2faca3f3a2f4af5abcba2c2bfe3fea8d2cac4b2cac3ad3ad4adcac2a3da9da14g2fa2cdacaca2c3acbc' +
  'a3d5fd3a2cabcaf3a2cfac2g3daf2af3dg5fa4d8a2fe24a3e10a2f2a5fia2e4a3e6f4acaca27f3a4c2bc2ba27bc3ac2ac3a2faf3a4f3a2fa' +
  'f7a2bcbcac3f2a10c2dadc2bc2b3c5a2d3a4da2cac2ac4a9ea11g2da2dc5a3c2acbafad4a2d2adc2ba2caf3c3ac2g3da2f3a3dg5f2a3d8a2' +
  'fae18a7fa2fa2f3afa2f2afa4f2e4ae3ae3f5aca30f4c2bcb2c3a29ca2c3a3baf3af5afa2f11ac4aca8ca4c3d2cdc2dae7ac12a10fa4d2ac' +
  '3da8g2da2c3ba5c3a2fad4fd2a3c2bc3aeaf2caecag3d2a2fafa4g5f2a3d8a2f2e18adfa3fafa4f3a2f4afa3fa3e5feaef6ac4a9f2a15c2a' +
  'f3cba2cb4ca22ca8ca5baf3af5af2af11abcabca2ca10c2b2cdcdc3ae10ae17afd7aca11fgfa4ca5caca3d5fd3a2c2ac2a2eacacae3f2ada' +
  'daia2fafa2g5f2a3d8a3fe18afaf3a7fa3f7a3f3ae2aea2eaeaf4ac3aca5f5a2f5a10caf3acac2b4a22c2a11c2a4fa3fa4f14ac2acbc3a11' +
  'c2b2adcacbce28a2d5ca14fgfa9c2a2fad5ad4c2ac3afa2c3ae4a3d2ada2fa5fg5fa3d8a3fe14af3a6fa4ia9f4a5e3afef2e2af3ac3dca3f' +
  '4i2ah3ai2af3a8dcf3ac3bca25ca12c2a4f2caf2a6f6af4a3c3b3a9c2a2c5ab2ce29a2cda6fa11g2a9c2a3d4ad4acdbcacaf2acace7cfada' +
  '2da7fg5fa3d8a3fe9a4f2a2fa5faf4afa4f5a8e7ae3f2dc4af5aih11iaf2a4fa2c2af2ac4a10ca2ca25c3a3f2a2f2a4caf8af2a4c2bc2a8c' +
  '2a3c2aca2cbce29a4cacda2fad2a8g2a7c2a4d3afad3ac2dc3aeac3ae4ae3a2fd2ada6f2g5f2a3d7a3fe4f2a2fa5fa2fa5f10afa2fa7faf2' +
  'e2a5e3f2a6f4ih16af2a2fac2daf2a13c6a11caca5ca4cac2a4fa2f4a4f7a2fac6bca7dac5b3c2dca2e29a4dad2a2fad2a8fgfca3c2a4d4a' +
  'fad3cdcda5c3ae4fa2e4cfad2a3f2a2f2g5f2a3d6a4f7af2gfa2faf2afa3f11a3f2afa5faf3e2aeae3f3c2a5fih19if2af2c4f2a12c8a21c' +
  'acaca5f2a2f2a6f9acb3c5a8cbc4b2cbdca2fa2e26a2cd5aca2da9fg2ac2adcafad4a2dad2ac3acf2acace6af3e3a4da2dafa2f2g5f2a3d4' +
  'adada2f7a2f2af2a2f4a6fa2f10gfafa5f2a2f3e4f2a3f2a3ih14ih6if2a3c3f2a13cadac3a23ca3caca2faf3a6f9acb4c3ba5ca2c2b2cac' +
  'b3c2dcada2e25fd8ca13g2aca2caiad3afd4acbc3a4c2ae4a4f3ea3ca3dadafa4fg5a5d5a5faf4af2af2afafa2fa9f14a4f2c6afef3acf2a' +
  'h8ih17if2a2c3f2a15cdac3a3c4a12ca2ca6c2af2afa3ca2f4aca2fabcb2c3bca8cb3cacb3c3dabce26a2d7ca13dg2aca4d3afdad2cdcac2' +
  'afac2ae4a4f6a3dcahd2a3da2f2g5a5d3a6f8a3f2ada2f4af2a2daf2df11da2faf2ac3ad2af4caf2ih2ih19ih4afafc3afca2ca7caba2c6a' +
  '2c2aca14c2a7fa4f2a6f2ac4acb4c2b2ca5g2a2bc3a2b2ca2bcacae26a2c2d5ca13cag2c2a2d3afaca2dcbacafa2c2e5a3f9a3ca2d2ada3f' +
  'a2gf2da16f5afa2f2a2f9a2fdf2af5g3af2a5f3a7f5a2f2ahi2h11fih7ah3iaf2c3afa6c2a3bc2bcbc3ac2a2c2a12cac3a7faf2a2fa6f2ac' +
  '5b8c2a8cac3a10dce26c5a5da2ca11g3c2d2af2d3cdcbcbafac2a2e3a2caf5aef3a3dca2d2adaf2af2a4f2a7c2a4f5afafa5f9a3c2a8ca2c' +
  '2ac3afa2e6ca2f2a3fh3ihah4ah4fih11i2f2c2dafa6c2a3bc2b4c4a2c3a2ca9ca2c2a9f3af3a4fa2c5b4c2bc2a4ce2a3ca2ca4caca3dca1' +
  '7e12a2d8a12cg3ca2f2d4abac2aeacae5fgaf6a4f3acaba2d2ad2afa3eca2fa4ca9f7a2f2af10a4c3a15ca4e6a3f2a3fha2h6ah5ih12ihf2' +
  'c2dada5c5acb3cb4c2a2c4aca8c2a10cafaf2af4a5c6acb5ca19c3bcac2a4c6a7e4f2e6afa3d5a14g2c2afd3ab2caca2c2e4a2f7a2fea3f3' +
  'a4ca2d2adafa3ea19fa2fa4fa2f11a8ca4c2ac5a5e6f5d2f2h7a6ha3h11ihi2a3fa3fa2cdb14c6a2c2ac2a5ca2caca9faf3a3c5a2c10a20d' +
  '2c3a2ce11ae3aeae3a3eae2a2fa3d4a4fa9cg3c2d3afbaca2c2ae4a3f6a5faf5a3dcad4a25d3a3eafafafaf7a2ea2da2dadfa2dad3ada6e6' +
  'fef3d2f2hah3a2b7a3b4aba2h3i2hif5e2fa2c2b13c4a2c6a10ca4ca5f6a2cb2cbc4bc2bca17ha2ca3cd2c2ac2ae16ae3acaea2ea2fafad2' +
  'a13d3acg3c2da2cacagcae5afef5aba6f7a3ca2d2a2dfaf2a27faf2af3a6e2adfaf2d6ada3da6e6fef3d2f2hah3f2cb8a2b6ah6if5e2fa3c' +
  '3ac5b3c3aca5ca4ca6c2a4ca6f6a2cb2c2abcb3cbcaca12faca2c3a2cbc2acdcae16ae3a2caea6fad3ad2a4cafad4a3g2aca2c2a2c2e4aef' +
  'af5a2faca3f5caf2a3dca2d2ada10fa13fa2fa3faf2a4dada3e2a6da5d2a10e6fefafd2f2i4hf2b9ab7ah3ih2if4ae2fa8c4b3c2a7ca4cac' +
  'a18fafaf4ac5b2cb3c3a3c3a17c4ac3ae5fe10a2c5da4ca2fad6a7d3a4cag2c2a3c2ae5hfef6a3fa2f5a4f5aba2d2ad2ba6f2a17fa3fafa7' +
  'da3e2f2a4da5da9be7f4gd2f2h5iab9a2b6ah3ih2if8a8b9ca13c2a3caca6ca3f2a3f4a2c9bc2a4b3a5da11bc2bcadcae6a3e7fbd2c2d2c5' +
  'a4dad4a3fad4a4d2cg3c4ae5aefaf4af2a2caf4a6gf6a2fa2dadaba5fefa17da11d2afae2fa11d2a9e7f4gd2f2i3h3ab7aba2b6ah6if5e2a' +
  '10cb2cb5ca12c2a5c2a4caca5c2a2f2a4c2adc4a5c2b2a9ca7b2cbc3dce6a3e7fcda2cda3c3d4a3da4fad4a2fad3a2g3c2e5a3f10agaf4a8' +
  'f6a2fa4d2a7efa19fa10fafa3fa11da7ca2e7f4gd2f2h6ab9a2b6ah6if4aea12c3b6c3a17caca6ca4caf3a4c4bc2a5b2dc2a4ga4ca3cac3b' +
  '3ac3ae6f2ae4fe2fba2cacaca2c2d2a3c2a4fd5a2fd3ab2a2g2ae5fa2f4a2fe2f3af5a7f8af3a3da7fa19fa9dfa2f2gf2a22e7f5d2f2h6a2' +
  'b6a3b2a2b2a2hi2h3if4aea14cb3cb5acaca3ca3c2a4ca13caf3a4c4b2ca3fac5a4gaca2c2ac2ac6a2dcae16a5c4a4da4c2a2fad5afadcad' +
  'fa3cge4a2f7a3eaf8af3cfgf10eaf2ada2da4f3a23ca8f3gf2a5d2a15e7f4d3f2h6ab16a2hfih3af4aea12cac2bcab5cac2a4c2a2caca4ca' +
  '4cac2a4f4a2c6b2ca3cac2acba3ca2c2a4cacac2d2c5ae16afafafadf4da3c4afa2d4a2d5fa4e4a4f7af2ea2f4a2fa2f2a2f3afa2fef3afa' +
  'fd5a5fa30caf3gf2a4d2a5da7cfae6f4gd3fah6ab7aba3b4a2hfih3af4aea12c2bca4cb4ca7c3a2ca3caca5c2afa2caf2ac7b2cafabcb2c3' +
  'a7da6cdacdc2bcac2e3fe12afaf9adac2a6d3a3dad2cafa4e5af11af5af2a2faf6a4ef5edafad4a5fa12fea13ca3f6a5d2a5da7cfae7a2fg' +
  'da2fah6a2b6a4b5a2hfih3af4dfa12cb3a5cb3ca4ca3c3a8ca6fa2ca2fa2c9afa2bc4bca6c4ac5dcdc2bc2dce2ae5a2e4aea2ca3c4a4caca' +
  'fa2d3a3d5a2f2a5e4af8af6afaf2a3f6a4ef7af2a2d4a4fa11faea12c3a3f3afdad4a2d2ada2da5cace6fagaf2a2fah6ab7aba2b5a2hih4a' +
  'f6a5fa7c3a7cb2c2a3ca4ca14ca4faf2ac9afa2cbc3b2a4caca2c2ac4d3c3ac3ea2e2aea2ca2ea2ea3f2ab2c2a2fabcafad3a4dad3a3f2ac' +
  'a4e4af4eafaf6cafa2fa2f4afa2e2f10a3d5a13ca3fa10c3ad2af4aea6ca10da2cace6f5d3fah6ab6a2bab6a2ia2h3f6ea4faca12c2ac3b3' +
  'ca4ca2ca15ca6fac8af3ac4b3a6c9dc3aca2d2c9dcdcd2cac2af2acda2fa3ca3d4a3dcd3a4faca4ce5af2a4f6a6f5a3fe2f11a5d4a4fa11f' +
  'a10c2a2fdf6afa21fce6f5d3fih6ab7a3b6af2hah3f6ef2a2f2a14cacbc2bca4cbca25c9af2a3c5ba6c6d4ca5cad2ad2cdc4aca13f3ca2fa' +
  '2d3afad2cd3a4da9e4af3af8aefaf6a4f8acafada2da2d5a3fa10fafa2ca4c2a2d3f7a3da19fae6f3afd3fih6ab7aba2b2ab2af2ih4f6ea2' +
  '3cbaca5c3a25cb2c6fa2cac2b2c2ba6c5dcac3a7da2ca2cda2da5ca5fa2f2a2cafad3a4d2c2dcaca5c3a4ce2a2gaf11cf9a3f7a5da2d2af3' +
  'a3da3fda7fa2fa5bc2a3fa2f7a4dad3ad2ad2ada3da2cfce6ad2f3d2fih6ab7a4b5af2ih4f7a27c2a31cb2c6a3ca2cb5ia2ia2ca2dc5aca6' +
  'ca8caca13f3bcafad3afa2dacb2a2fa2cada3cacba2c3a3f9efa2f4a2fe3f7a5da2da5f2d2ada3fa16c2a3f6af4aga6d2a4d3adada2cfce6' +
  'ad2f2gd2fih6ab7a3b6ai2hah3f6ea5fa11ca9bc3a22ca7cac6a3ca2c4b2a4fa12c2ad3a10cad4a3d2a5ca5d3afad3cbcafa3ca2da2da2cb' +
  'cbca2caf5af2ef2af6a2fef8aca2da2d2a4f5a2d2a7fa10ca4f6a2f5gfda4da11d2acfce6ad2f2d3fih6ab7a3b6a2h2ah3f5aeafa3f2a9c3' +
  'a6c2b3ca22c2a7c4bca2c6a2c2baf4ad3ad35a4cafad3a2fad2cb2c2a2cacbca7d2c3a2dca2f3aef7a2efe3f9a3da6f4a3fa3dafafa2ca5c' +
  'a3ca4f5a2fa3f4gfa11d2a4d2a2fce2ae3fd2f3d2fih6a2b6abab5a3h6f7afa3f2a15ca2c2bc2a23ca7cbcac3ac5bc2ac2ba3fd2ad6cd4a3' +
  'd5a3d2c5da2da3da2c2a4d2a3fd2adaba6c2a2c2a5d3aca2cbaf14efe3f6a2f2ada2dada3faf3ad2fd3a2f2a10c2a4f4a3fa2faf3dgfa6da' +
  '4d2a4dadcfce6fd2f2d3fihih4ab7a4b5a2h2ih3f6eafa3f2a15bca2cbca25f3a4c6a2c2b5c3b2da3d2fadcd2aca2d3a2c2d3a3cd2adac2d' +
  '3a2d3ac2fad4afa2dcdbac2acac3a3c2dca5d3cac3af15e2f5a5d2ada3d2a4fa2d2a2fd4fa9c2a4f5a2f2a3f3af2gfa5d2a5da4dac2fce6d' +
  '3fgd3fihih2a4b7a2b5a3h6f6efa3f3a13caca2cac2a26f2a3cbc2bc2ac2b3cb3c3bd2caf3acd3ca2c2d2a5d2a4d4a2cdad3adca2fad4afa' +
  'd2c4a3ca3cba4c5a2da4dc3bf21a5dad2a3da6d4a5d4ada5c2a4f6a5f2af6gfa5d2a4d2a6cafae6d3fgd3fihih2f2b8a3b5a3h4ihf4a2efa' +
  '3f3a53b5c2acdc7bc2bd4af3a2d3ac2acd2ca3d2c2a2d4a2h2ad2c2acafad4afad4caca2ca5c6bacbca3d2a2dca3f9e2f7a7d2a5da4d7a3f' +
  'd4f2a2c4a5f6a3f8df4a5d2a4d2a4dacafae6fd2fgd3fih4f2ab8a2b3ab2a2h6f4af3a4f2a48fa4cb4c2adc8bc3ad3caf2acad2caca2d3a3' +
  'cd3aca2d2a5dac2afa2d3af2d3acba3c2a4c9a5ca3d2ada2cf7e2f7a6dada10d10a4dfdafac3af2a3f3a4caf5a3f6da4d2a4d2a4da3fae6d' +
  '3fgd3fah4ia3b8ab6a2h6f4afefa4fa49ca5bcb2ca2c8b2c3ad2c2af3a2cd3a3cd2c4d3ca2cad5ada3fad5afd3afba2c4a12c2aca4ca3dad' +
  '2a2ef4ef8aca5d2a11d11adf2dada4eafafa5ea3caf3afa3f3aea3d3a3da3d2a3daca3e6d3f2d3fh6ia2b15ah7f4a2efa4f2ca54c3a3c2b2' +
  'c4b3cbacd2a5fa2d3ec3d3c3ad3c2a2d4ada5d3ac2ad4fa3c3a4ca8ca7caca6dce2fe2f8a6d2a6f2a4d13cafdad2a2e3f6a7f3a6f3afa10d' +
  '2ad6aca3e6d4fd3fh6ia2b13abah7f4a2efa4fa14c2a40c2bac3b2cbc3b3c2acd5a2f2cd5acad3ca3d3c2d4ca6d3a4d4fa3c3a21cacbca5d' +
  'a2fef7a20da2d8hd6a2dada2fe2a2f4a2e3f2a2f3a2faf3afa18caca3e6f5d2f2h6iab13ab2ah7f7a19c3a18ca7c2a12cb3c3bc6b2c3adcd' +
  '4caf2a3d3acacd2a3cad2acad2ac2afad4a4d3fa5c3a3cb11ca6ca2cbca4da3f6ac2a2dad2a15d14c2fd2ada2fe2f7eaf3a2f3aef5afa6ca' +
  '13ca3e6f5d3fh6a2b13a2bahah5f6ea19cbca17cbca7ba12cb4c2b2c9a2c3d4af3a2d3c5d2aca2d5acacafad4acad3a5c4a3cb15a4ca2cac' +
  '3a2d4af4a8d2a14d4ad5cd5a2fadada2fea2ba2f2a2f2a3ia2f2e2f4a6d2ad2fd2ad5a2ba3e6f5d2f2h7ab16ahfh5f4af2afa2faca2ca9c2' +
  'a17c2b2ca10bc2a6cbcb5cbc5bcbcda2gad2ca2f3a2cadc3ad3c2a2d3a5fad3a4d4a4ca5cb19ca5c2ac2a2d4afa2ca6da15d3a3dad4adad4' +
  'ad3ada2fa2baf5a6ef9ga2da3d3a4d6adca3e6f4gd2f2h6a2b16ahfh4if4af3a3fa3fc2a27b2c3a10b2a8c2b5c4b2cac3da3cad4af3d2a2d' +
  'ca3d3a3dac2a2fad4a4d2adacac2a5b23a6c4a2d4aca5da15ca2d5a3d4ada2d4a2dada2fc2a5fa5fa2f9g2fa5d2a4d2a4daca3e6f5d2f2h6' +
  'ib17ahfh4if5e2f2a4ca29cb2c3bca9bca8c2b5c4b2c4ad2a4d4caf2ad5a3d4a2d2a3fad4a4d3fa3c2a5b25ca5ca2cad4a2c2a2d2a19d3a2' +
  'd8a2d4a3dada5f2a2fa4efef5af4g2a6da5d2a10e6f3g2d2f2h6iab16aih5if5e2f2a33c6bcb2c3a2c3ba6ca2cb4c5acbcac2ad3ac2ad4af' +
  '3ac2d3a2c2d2a2ca5d3ac2ad3a5ca5cb24ab2ca4bcaca2da2c3a4da19d6a2d11a2fdad2a2f3adaf2ae2f6agaf4g2a12d2a10e6f4gd2f2ah5' +
  'iab16aih5if5e2fa14c2a17cbcacbca2cb5cb4a6ca3cbc13bad4ca3d4af3ad4a2cd2c2a3fad4a2cad2a3cac2a5cb29a7c2a8fdada20d3a3d' +
  'ad12a2dad2f3a5f8da3f5g2fa12da6da2e7f4gd2f2i3h3ab17ah6if8a14c2a17c2bc3a3cb5cb3ca10cbcacb3c2b2cbc2ac2d2a3cad4af3d5' +
  'a2d2c2a2fa3d2a3d3a5ca6b32a4ba2ba7dada21dad3a4d5a3d3cafd2adafa4eaf6afa5f3dgf2a11d2a4da2fae7f4gd2f2i3h3ab17ah4ahif' +
  '5e2a35b2a4ca2c2bcb5ca10c10bc2bca2c2d3a4d4cf4ad5ca2cf2ada6d3a5ca6b33a4cba2c2a3fa2d2afa21d3a3d6ca2d5afda2da5feaf4a' +
  'cea3haf3dgf2a5da5d2a4da2fae7agag2a2f2h6ab2ab14ah6if5e2a6c2a26cb2ca2c2a2cb2c2b2ca13c4bc2b2c2b2ca2c3d2cac2ad4cf3ad' +
  '5ba2fad4a4d2afa3ca7b35a6cac4af2d2a24d11afad5afadada3c2a3f3a4fa3f4dg2a6da5da5da2fae6f2a2fga3fhah4ab5ab11ah6if4dea' +
  '6cbca16ca16cac8ba9cafacbc4b3c2ac2a4c2d2c2a2cd4af3ad2ca3fad3a4d4fa3ca7b37a4ba2babc2fad2a23d7ad2caeafa2d4cfda2da5f' +
  '2af3afaf8dg2ada19fae7f4gd2f2i2h4ab6a5b6ah6if2af4a5c3a15c4a17c3b2c2bc2ac2a4ca2c3b4c5a6cac2d2a2c2ad4af3adcafa2d3ca' +
  '3d4a4ca7b39a4baca7da24d6a3e4fad6a4da3ca3f5ef12ada2d2a2d4a2d4a3fae7f3g2d2fai4h3a18h3ih2if2af2e2a6c2a13ca2cbca13c2' +
  'a3cb3cb3a3ca3fa2c2b6c4afa2c2dc2adad2a4d4af2dfa2fad6cad3facaca8b36cb3a6c2a6da26dad2cae5a2cad4afa3da2bca2f10af5e2a' +
  '9dada2d3adacfae7f4gd2fahi2h28if4ae2a26ca13c4acb3cb3a7fa2cb9cafa3c2d2cadad2a3c2d4af2da3d3a2fad3afacaca4ca3b41ca6c' +
  '3afdada25d2a3e8a3cd2a3fdad2a6f8af7e2a12c6a2fae6f4g2d2fahi2h16a2h2ih4ah2af4aefafa21ca18c2ac5b3ca7fabc3bcb3c2fa4c2' +
  'd2adca2d2a2c2d4af2d3a2d2f2a2d3fa3ca7b45a5c2a2fda26fd2ae11ac2d3a2fadada3ca4f4a4faf28e6f4gd2afahaih8ih7a2h10af4a2f' +
  'a6cdca14ca23c3acbca4ca4c8bca4c3bcd2a4cd2c2ad2cda3d3ca5d4a4ca10b43ca5ca2fda26d2ae12a4d3cafda2da3cadaf5aeaef18a7f4' +
  'e3ae2f4gf7ih16a2h10af4a8c4a53c6bc4a4c4acd2a5d6ca2fad3fa4d2afa3c2a5ci2a2b45a2ia5fda27da2e12fac2d2aca4da3ca2f6eaf6' +
  'af2af9ae7f4ef2a4f6af5h28f5ae2a5c5a53cbc6a5c2ac2acd3a5d3cacafadad3a2d3a5c2a6bai2a2b45a7fa28f3e12a2gd5afda2da5fa2f' +
  '7afaf4af10e7f4a2fa5f5af6h23i2a2f5ae2a4c5da13c2a26cbca7facbc5a5c3a2cac2d3a3cd3a2fcad4a4d2a5ca8b2aia2cb44ca6fa29f2' +
  'ae12a2d4a3fdad2a7f7a3faf13e7f4af2a5f5af6ah12ih8if3a2faf2ae2a3fac6a12c3a24cb4a7fac2a7c3b3cbdac2d2cacdca3fad2a3da2' +
  'd4a3ca10ba7b20cb22a7fa30f2e13ad6afadada3cafa2f3if4afaf15e5f3a2fa5faf13ah18ifaf2af5ae2a5cdc3a13c3a24cb4a4ca4c3a5c' +
  '2bc5bd2cd2cd4c2afa2d2a5d2a5ca16ia2b44a18ca17cfa2e12a2d4a3fda2da7f8acaf18e2f3af2a3fa13f4ih15if5af6e3a5c2dc2dc2a10' +
  'ca27cb2ca9c2a4c9a2d2acd5a2fa2d2a2fa2d4acac2a9ba7c2a2b42a7fa15ca15f2e13a2d5ca2dada4fagaf7a2f19e2fa2caf2afa16f4ih1' +
  '1a2f6af6e2a8ca3cda10caca25c3a7ca2c2a4cb3ac3ba2da3d3a3fad2a4d5facac2a9b2a11cb41a3cba2fa32f2e12a2d5cafa3daf3a2f6a5' +
  'f17aea4ba2fa20fa6h2a2i2f9af6e2a6ca5ca12c2a38ca3fa2c3acbc2a2d2cd2ca11d4afa3ca10b3a10cacb11ca8b19ca2cb3a34fa2e12a2' +
  'd5a2fdad2f2acaf6a2fafaf12a2f3ea29cda3c2ac3f4a7f9a24c2a31ca4faca4c5a7d5a2fa9d2ada3c2a6ba3b2a3ca11b9a12cb16a2cb3c2' +
  'a2fa2fa31e13ad5ada2dada6f7a3f19a30c5a4ca19ca57ca2cafa6ca2ca8d3ca2fada6d3a3cacdba4b7cba3cb3a8b8a13cb13a3cab2caea1' +
  '0ca24fafe12a2d6afda2da4cf5af22a12fa18e7a2ea18c2a5ca56fa6c2a10d2acafad2a4d5a4cb2a4b9a6cba6cacb6a15cb11ca3dcbcafe2' +
  'a9ca25f2e13a3d4ca2dada6f9af18afa35fea9da5cacaba5c2a64c6a3caca5d2a5d4acacda6b10a5c2a11b4a8ba8cb2ab6a2cbd2c2a4f2a3' +
  '4f3e6ae6fad4cafa3da6f4a5f7af9afa32ia14da2ca2caca8c2a14c2a47c6a3ca3fad3a4d3afacac2a6b9cb2ca6ba9b4a7b3a7cba2b5a2cb' +
  '2c2a2ca2f4a34fa2e4a3e5a4d4afa2d2afa3f5a2fef5a2f8a10fa2f4a34da5b2a2c2a5c2a13c3a44c4aca4c2a3fad2a4d4a5c2a6b11cba7c' +
  '2a9b3a6b5a7ba2b3a3cb3c2e2a3f4a35f2ea4dce5a2fad3a4dada3ca2f10dfagf7g4aca4fa2f6a39cbc5a5ca60db2c2a2c2a2c2aca2d2a4d' +
  '5a3c2ba5b7ab9a4c2a10cb2a5b7a7b4ca2b4ca3ea2f5a35fa3d5ae2a3f3ad4afd2ada4cf9a2f5ef3ag2a11iaf5a31ha17c2a21ca35fafab2' +
  'ca3c4aca2d2adca2d5acacda5b20a18ba3b4cab3a5b4a4b3ca2b2af7a3fa15ca16da2d5cacaf5a2d3ga2dada3ca2f7a2ef3a2f2af2a2c3a2' +
  'fa2fih3if4a33da7ca36ca31fa2c2acac2a2c2a2d2a2cad4a4ca6b19ab2a17b2a2b3ciab3a4b4a4ic3a2c2a2f8a2fca34d4acaf8ad4afada' +
  'da6f4a2eaf5af3a12h6f5a76c2a35c3a4caca2da4d4a4ca7b23a13ca2b2a2cb2a2cb3a3b3ca3baica3bcaf10a2fa33d2ad2ca2f8acad4afd' +
  'ada6f5ef8ea12ih5ahaf5a30d2a3ca2ca36c2ac2a6ca21fa3c4ac4a5fad3fa3c2aba3b26a17b3a2b2ab3ca2b3a3b3c2aca3f12a37f2d2af1' +
  '0ac2d4gfadada6f8a3fa2cba10hchca2h3if4aca29da5c2a5c2aca30c3a4c3a18f2afa3dc2ac2b2c2fafd3a5c2ba4b25ab2a6ca6fa2cb3ab' +
  '5a2b4a3b4d2cacaf2af10a2fa16ca16cafadaf11acd4a2fda2da7f6afa12fihac3a3h4f2a32da2c7a3c3aca30c3a4c4a17f2a6c2a5f2a2da' +
  '2da4cb2a4b11cb14ab3aba3ca3cdca4b3aca4cb3ca3ca2c2adbca5f10a2fa25ca9f2cdaf10ad5ca3dada7f4ef2a2ca5fa2fa2hab4ahaih3i' +
  'f3ha30dae7fc2bcdc2a37c4a17f2a4faca3f5ad2adacac2a2ba3b12cb18agafa4cdcbcfa4b2abda3b2ca2e2a2ca3bcia6f7afa28ba10fada' +
  'f7a3d5c2a2fd4a3c3afafafa6fa5ihac2b5ha3h3afih2fa27d2ae7fac6a5ca52f3afa8f4ad2a4c2ba5b11cb21a2fa3cdcdcbafa3ba7ba3e3' +
  'a2ia2ca2cba3f8a11ca30f2d2af6ad7aca2fd2ad2a3e2af4a6fa3fiha2c3b5ch2ah8a31e7fac5a6c3a42c4a8fa3c3af3ac2a5c3a5b35afab' +
  'acba2cbca5ba6cae4a2i3a4b3a2fbaf7a44df3a3d5ad3a2dafd2ada2fe2a2faca5fa2faihac3acb4c2ah11a28dae7fac4a5c2b2da42cb3ca' +
  '10fa3fa2c3bacac2a2c2ab19ab18cfacabac2ac2af2a3ba2ba4e3a2i3aia4b3a2faf7a2da6ca2ca10ia16cad3afa4d2cd2ad7afda2da3e2a' +
  'caba2fa4fihac2bacb5cbcah4ah7fa26dae7fac7a4cba15ca6c2a19cb3ca9da7bc3a2c2a5b40a2c4adca2f3a5ba6ea3i2a2cb8a4f4afa2da' +
  '39d4afa4da5d6afadad2afa3ba3fa6hac4b10c2h11ia28e7fac6a2ca18cbca5c3a4c2a2ca10cb2ca16fac3aca7b41acdacacdca2fafa7f2a' +
  '3efa5b10a4f3ifa43d4a5cda3d6babad2ada3ca3fa2cafihacbcacb11c2h2ah9a25da2e7fa3c3ba21cbca4cb2c2a2c5a11cbc2a15fac5b2a' +
  '3b44cacdcac3a3f3a5f3a2ef2aiab5ababab2ca4f2afa43dad2a4d3cd7aba2badada2fa5caf2ia2b3c2b10c2bc2haih8a25da2e7fa15c2a1' +
  '1c2a6c4a3c4a11c2a14d2a3c2a2b2a2b9cbcb35a2cdcab2ca3fa4daf3a2f2aicbab4abab4a5f4a17ca27d2a4d7a2d3aba4dadaf2a5f2ahcb' +
  '16c2b2c2ia2h8ia23da2e7fa5c2a8da17cba2c2a2c2a35c5ba2b48a3cdacdcba2f3ea3f4a4ca5b2a2b2a2b2a5fa3da41cfd2cda2d6a3d4a5' +
  'da2df2a3f4acb2cb16cbc2hi2h6ada24d2ae7fca4bcaca24c4a3c2a3c2a27fa3c3a4b11c2b3ab34acdcabcb2dc2af2a2f4aiaba7b10a5fa2' +
  'da19ca23d4a2dcd4a3d4a2ba3dadafaf6hcb3cb19ch8ifdafa24e7fa5c2aca24ca6ca4c2a26caf2a2c2a3b16a2b35acdacbc2d3a2f2af3ai' +
  '2a10b4ab4ca4fa2da43d5ca3d4ca2d4ab3a2dadaf7hb4c2b2cb15cah8f2aia24e7fa5bc3a24c3a7c3a25cac2f2a2ca3b54cac2ac2d3cafaf' +
  'a4i2a11b9ca4fa2da43d4cae3adacdad3a4b2a2dad2f3a2f2hcb4cb15c2bc2h8a2h2fa23e7aca3cb2cbca33c2a24faca4fa2c4b13a2b22a2' +
  'b2ab10cba3dac2a4facf3a2i2a11b10a3cfa7ca7ca31dcae3fea2cad4acba2c2a2d2ada6fa2b5cb2cb16ch11ia23e7aca3cbcac2a25cac2a' +
  '3cbca30c3a3c2b13a3b3cb17ab2a2b13a2c2af5ac2af2a2ia12b10a4fada5ca21ca17dae7ad4aca3c3b3adad2a5f2hcb4cb9cb8c2ah11aca' +
  '19dae7fac3aca31c3a2ca9c3a17ca4bca4b14ab4c3b15a2b16a3cf6ac2af3a14b10a6dfa3ca6ca16ba16d2ae5ad3ca4c6abad2ada2ca3fia' +
  'b5cb15c2bc2h11a21dae6fa3c2a5c2a25c4a12cbc2a16c2a2cbc2a2fb21cb15aba2b15a2f2d2f3ac3af3aiaba9b9a7dfa3ca40d2ae3a2d2a' +
  '3cae2ab2c2bcad4ada6fa2b5cbc2b12cb2c2h11ia19df2afa4fa8cbca8c2a31c4a8c2a4fa5c2bca3b21cbcb13a4b2ab13a3f6c4af3aica8b' +
  '10ca3fa48cd2a3d4a3e2a3bc3bcd2ad2ad2a5fahcb4cb2cb13cbc2h12a18d2f2af4a10cbca9ca3ca29c2a7cb2ca7ca2cb2ca2b21c3b14a2b' +
  'a3b15af7cdc2afa4ba7b2ab7a6da6ca38cad7c2a2e2afa2bcbc3da3d2ada6fa2db4cb2cb15c2h2ah8a15ba2dadf2a3fa9c4a6c3a3c2a4ca3' +
  '3cb2ca11cbcafb38a2b19a2fac2af2ad2caf2a9b2a2b2ab4a6da47d5c3ae2afea3c2bca7dadcfa4f2hcb4c2bcb16c2ha2h8a17dafa6c3a5c' +
  'bca8cb2a5ca2ca35c3a6ca2c2aca3b42cb16a5c2afac2dcafea2cacb13caca2d2a7ca14ca25d3cacae4a7c3a6badaca6fihcb4cb15c2bc2h' +
  '3ah8fa15da5cac2b2cdca3c2a8b3a51fcbc5a2c2b54cb2a9cafacdcfafa3b7a2bab3ca5d2a7ca41da3e3afea2ca3fa2d2a5bad2ada5f2a2b' +
  '5cb15cb2c2h2ihah6a15d2a6b5cb2ca12cbca10ca42ca2cbca2dcb41c2b10cba14fa3fafa4b2ab7ab2a6da2ca10ca34cadadcae2a5e3a2da' +
  'da6b2adad2a5fahcb4c2bcb13cbc3h2ah8ia13da2fada2cb3c2bc2a12c2a5ca5ca44fca4c2b54a6bca9fa2fa6bab6ab2ca3fa2dca7ca5ca3' +
  '5dca3e2a3e5ad7a3cb2d2ada6fihb5cb16cbc2h2a2h8a12da9cbcac3a19ca50ba8b6cb45a8ca4e3acaf2a7icb2a3b4a4fa54c2a5cae7cd3a' +
  'da5b2adad2a5f2a2b5cbc2b16ch4ah6ia11da9c3a12c2a60c3ac3a2b5c2b45a6caf2a2e5acaf3e2a4iab7a61ca5e9ad6a4b3adada6fahcb4' +
  'c2b18cah10ia19c3bca6ca5c2a6c2a48ca2fa5c2a2b50a7ca2fa2e6a3f4e2a6b4ca4fa4c2afa14ca34e2a3e11a2d4a4b3a2dada6fiab5cb2' +
  'cb12cb2c2h8a21c2acbca5cbca4c3a4dc2a51fa2ca3ca2b49a7caf2ae9af6ea2ia3b2a6fa3dca23ca29e3a3e11adad3a4b3adad2a5f2hab4' +
  'c2bcb16c2h5a9c4a8c4dca2c2a3c3ac2a2c2acac2bc2a51faca6b29cbcb16a6ca2fa2e11af5afa2ia2c2a10ca4ba10ca4cabca31e3a2e11a' +
  '2d5a4b3adada6fahcb4cb19ch4a7c2ac4ac5bc5dc3a4c2a3cba3ca3cbc2a52fac2a3c2b44a9ca2fa2eae11f6a4ia6fa10b4a7ca40e3a3e11' +
  'adada2c2a4bad4fa5fa2b5cbcb12cab2c2h2ia6c3dc4ac2b2cbc2ac3ac4a2c3ac3aca6cbca54c4dcdb27c2b15a8ca4e2fe12afaca3faci2a' +
  '4fa3da4cab5a13ca12ca22e3da2e5a2e3adad4ca4b2adada6f2hcb4cb13cac3ahiac2a4c8a2c2b2cbc5a2cb2ca2c3aca11ca50ca5f2ac3b2' +
  '7cacb13a10fa2e17aca5fa6fa5b2a3b6acacia3ca44dae11a2d4a5b2ad4a6fihcb4cb2cb8a2c2a6c3dc7ac2a2c3b2cbcabca2c2bc5a64c3a' +
  '4f2ac3b28cb13a7ca5efe15a2caca4fca8cba4b6a4ca13ca38e5f2e4a2d3a6b2adad2fa5fa2b5cbc2b5ca2c2ahia4c11a2c2a4cbcbdaca5c' +
  'ac2a7ca58c4a2fafac3b41a7ca2dae18a11fafa5cb2a4b6a57e4afe5a2d5a5b2adada3ca2f2hcb4c2b5c5ahia5cbc14a4c4a10cbca65c3dc' +
  'af2a5b36a2b2a7caca2e18a10da4d3ab3abab7a17ca35fa5e11ad4a2ca3b2adad2a6fihcb4cb4adc2a2ha6c11a2c6da2caca10cbca66c3a2' +
  'f2aca3b35a4ba5cafcace18afa3ea3dad3a4cbaba2b2ab6a7ca2ca5caca41e10a3d4aca3b2ad3a2ba4fa2b5cb2ac3aha7c20a3da6dbca3c2' +
  'a67c2a6c3ab35a2b3a4ca3ca3e15f2a4ea7dada3ba4b2ca2b3a9ca48ba3e11a2d5a5b2d2adaba2caf2acb4cb2c2aha3ba3cac5bc3ac8dca1' +
  '0cbca3bca49c3a18fa2facb2ab14cbcb23a3cadaca3cae12afa3ca6c2ada5faba9ba24c2a3ca34e4afe5a3d3a4cabad3a2ba3f2iab5cbcah' +
  'ia9c2b2c3bcac6a2ca12c2a3ca2ca47c2a20faf2ac2ab16c2b21a2cafd5a3cae11c2fada7ba2d2a2b2a2b3a2ca12ca17c3a29ba3ca3e10a3' +
  'd4a7d2ada6f2a2b4caha2ca7cacbc3ac3a2c6ac2a11c2a5ca49ca20fafa5b32a2b5a4d2a2d2afa2cae8a2cad3a8dada2b4a2cb2a3cba23ca' +
  '4dc2ea5fa21ca7e5fe5a2d4a6bad4aca2cf2a4ca2hia2ba3d2acdb2c2acacbca2c10a63ca26f2a3cb37aba6ea4f2a2ce7fa3d3a4da3dadab' +
  '7a6caca11c3a7ca15faca28e10a2d5a4cb2d2ada6f3aia2ia2ba3d2a4cbc4ac2bca8c4a4cac2a54c3a25fa2facb30a9fada3ea4f3a3e4afa' +
  '3d4ada3da3dcb10a3c2a10ca19c4a5fa24fa5e5f2e4ad5a2da2bad3ada4caf6a6d2a2d4b2c4ac3a7c5a4cacb2a6ca46c3a32b28a7ca2d2ca' +
  'f3eaf2a2f4ae2af2ad4ad2ga2d5bab10afa2ca15ca24fa27da2e11a2d5a4d4a4cfa2f4a6da2da2dac4ac2ac2bca4c5bc2a4cacb2a11c2a65' +
  'fafaf2afa2b27a10d2ae3f3eafaf5a2f3a2d5a3da3daba2b11a2c2a2c5a5ca17c4a6fa30e6fe4a2d5a3d6ada5f2a2ba3da5d2ac2bc2aca2c' +
  '4aca2c4b2c4a2cacb2ca52ca24fa3fafa2facb23a9fad2a2e3f3aeafa5bcafa2iad2a4d2a2dca3b12a5c6aca12ca13ca4fa25fafa2fe11a2' +
  'd4a3d9aca3fa8dada4dc5a3cb2c7bc5a4cacbc2bca77f3a3fba2b22a7ca3d4ae4f3e2a3ea2c2a2cad2afa3da2d2c3b14a5c3ba7c2a20cda4' +
  'fa30fae8a3d5a4dad4adafaca5da5d2a2da2cbc3a4cbc5ac2a4c2a6c4a17ca61f4afba2cb19a8ca2d7ae4f3ea2faea3fa2d3afa2d2adacac' +
  'ab13a6c3ba8ca23ba30fa3fe7ada2d9af2d3a2da6da2ca3dada2dadc2b2c4ac2bcbc3aba14ca18ca4ca32c3a21faf2a6b18a11dfdad2ad2a' +
  'eae2f3ef4eaf2ad4a3dad2a3c2ab2a3b7a2ca5c3a9c2aca15ba5faca27fada2e4a3dad6ada3f2d4ada4da3cbad2a5da2c8a2c9a2ca4c2a18' +
  'ca10c4a29c3a19fafaf2acfca4b15a7ca3d4a2da2dae3f4e2f4af2d3ad3a2d2c6a4c2a13c2ac3a3ca7c3a13ba39fe2a5d8a6fd5ada11da6d' +
  'a2c6a3c2a2c3a2c3a4cba28cb2c2a30dca20f2af3ada4cb14a10d2ad5a4dae2f5e2f3a3d5a2d2ac6a5fa7ca5cbc3a4ca2ca5c2a14da2da2f' +
  'a31fa6dad9acdca2fd5a2dfa16da2c4aca7c6bcacacb2a29c3a31c2a22f4ad2a5b11a9fa4d5a2fead2feaf5efa3dad4ad3c2dc4a19c7a12c' +
  'a15ba4f2a28fa3fa6d12ada5d4adafa10d4a4c3a10c6da71ca22faf2ad3a5b9a7ca3d6fa2f2aea2da2ef5a5dad5a3c5a21c3abc2a2ca2ca2' +
  'ca24fa29fa10d10a2df2caf2ad3a2da11d5a3da11c5a73cba24f3d3a6b7a7ca2d9af4a2fad2e2f4a3dafad4a3c4afa25c3a7ca54fada3d2a' +
  '3d8a2da2f3a3f2d4ada5da3d2ad4a8c2a6ca42ca34c2a23f3d4a4bab2ab2a9d12fdf4a5e2fa8d3cacac4af2a23c4a2ca31fa26iafa5da2fa' +
  '2d6ada2f3af2a2f2ad4ada4da2da3d4a2dca4c2a22ca54ca4c3bca24fd5a5b2a2ba7fd13f5a2dad2a2dafa5dac2a2c4ae2fa2ca20cbc2a10' +
  'ca9ca39fa2fa8fa3d6ac2afaf5a5d3a2da2da2d3a4dacac2a3c3a77bcaca2c4a24fd5fa8ba4ca2d3ada2d8f2a4d5a4dada2c2ac5abe3fada' +
  '22c3a3c3a28fa28f2da11d4c2afa4f4a3fa2d3a4da3d3a2dcaca6caca4cda71ca6c2a24f2d6aca13d3a4d9f3a2d4a4d5a2c6a2ebeae2fd2a' +
  '16c2a3c2a35fa27f2a12da2c2ae4a3f6a4d3a2da4d4a4ca3ca9c2ba14c2a62c2a25fd7a11fad4a3gcd9ad7ad2a2d6ac4af2eadfaead2aca1' +
  '9ca62caca13cac2e7a3f5a2f2ad3a3fa5d2ada4c2a10b2a14dbca61c3a22fafda2d5a7ca2d3fd3ca2cad11ad3adad9a4f4ad4fd3fa3ca47b' +
  'a43facae11a4f4a4fad3a4da2dada5cac4a7cbca13cbca87f2da2d6a5ca2d3afad2a4cad2fdfd6cd3a2d12a2f2ad10fa55fa37fa2e14a4f4' +
  'a4cd3a15c7a14ca8ba89fdad7aca3fad4ca2cd2acacad4f2d4a2fd3a2d16ada2d6faca17fa35fa35cacae17a4f3a4dad2a5d2a7c3bc3a10c' +
  '6a32ca63cad8a3cafd4ada4d3c2a3d3f2d6a2d2ca3d25fa89c2ae12fe5a5f4a4fada5d2a6dc7a7c9a32cbca37cac2a20cad10f3d3fc2ad2a' +
  '4dacgdc2d3ad8ac2a4d14a3d9a18ca47bda8fa11ce5a2e15a3f10ada5da7c4a4c2a4cdcbca35c5a36cac2a22d11f3dacdc2d2a5dad3a2d9c' +
  '2a5ca2d11a2cdad10c4a60da2da17fae22a6f2a2f3ad2a9da4c5a2ca6c2a7cac2a26c2bca39c2a18fa3dad10adada5d2ca3d5a2d9c6a3c2a' +
  'd11ad9ad3c5a61b2a9ca8e23af2a2f3a2fa2d3a9da3c5a20c3a27ca27c2a35da2d8cadada2dfad2a2da2d9ad3c14a5d14fd5ac3a64cac2a2' +
  'dca9e25a3f4ea5d2a9c2a2c8a9ca7c4a54c2a35d11a2da2d2a4d2a3cd5fd2ad2cb3c10a2c2aca2d20aca66c3acada5d2ae26af4a2fa5d2a3' +
  'da5dc2ac8a16c3a71c2a5c3a5fa4fad14a3d2adcad2a4d4a2d3cb2c7ac5a2c4a2d20ca7ca59ca3d2a4d3a2e24af3a4fa6d2a7d2c11a15ca3' +
  '1c2a47cb2ca2cafa4fc2d3ad4ad6a3da3cadacacad7b2c13aca3cd2acd4a2d3a2d9aca6ca39ca23da5d2adae23a10fa5da9dc9a49cbca33c' +
  '2a5c5a2cb2c2a2fac2a2cbd8a2d5a3d2ba2cada4fdad2b3c2acac7aca5c3adad3cd4ad10faca3ca63d2a3fa3d3a2e20a11f3a5d2a6cdac7a' +
  '41ca9ca26c4a3dbca9c2ac5a8c2d3ad5a2d4ca2cdabda2d2cdfd4cbc7acaba2c4a5c2dc2d21ca68da2fa9e18a2ea2fa2da4f5a6d2a3c12a2' +
  'c3a3ca4c3a22c3a35cbcb3ac5a25d3a2d10afa2d5c2d2a2d3bc7b2c11a4ca3dad21ca66ea6fa7e16a4f2a2d2a5f5a4da4c8ac4a2cb2ca2c2' +
  'a3cbca22cbc2a34c2ac3ac3b2ca24da5d11adad4a2d5c11bc3ac7dacacac2acd21ada46fa18f2afa11e14a3f3a2d2a6f2a2f2ca9c4ac8ac2' +
  'bcacbca27cb3ca3c3a36cacbc3a18ca3da5d5a2d4fdad3a2dad3c6bc13bcac2a2c2da5d21ca45ca15c2a2f3afaf2a8e11aea3f2a3fa6faf3' +
  'a2c2a8c4a2c10b2cac2a27cb3ca2c2b2ca37cb3ca19ca5c3ad5ad6ad9b2c6bc5aca2c3bc3a2c4a4cd22ca46fa13ca4f3a13e9a3faf2afa15' +
  'c2afa6c2aca4ca2cb3c2b2a32c3a3c5a10c2a4c2a19cb3a20dca3cb3cad4a2d13c9ac2a5cac4bc3a3ca8d21aca3ca40ca22fa7fa3fe7a4f4' +
  'a3f2aeaf3ac5a11c2a9c2bc2ac2a52cb2ca3c3a3ca15cbca21cafab4acd4a3d10ac10a2ca3ca2c5a2c2a4ca6cd22aca45fa19fa9fa4e4afa' +
  '7f3a3e2afefac3b3a9c3a4ca63c3bc2a7caca14c2a8ca6c3a6facb3a3d4a3d8ac9aca2ca6c5ac2dacac3ba4dad22ca45fa21fa11fe3fa2fa' +
  '3fa2f2a2e5fa2cbc2bc4a6dc2a2fafaca4faca55c3b2a24ca9c3a4c2a8fa2c2ba4d3a2dad2fd3a3c5bc2a3ca7c2ac2ad2a3c3a7cd22aca33' +
  'c2a10fa8ca4ba8ea10faf4a6fa2e7a3c10a5c3a7ca5c2a54c2acba7ca14c2a11ca2ca10dafa2ca3da3d5ad5a6c3a7ca2dacacb2a3c3da2c2' +
  'a9d22aca32c3a9fa31fa5fa3fa2fa4e5a2c2dcacb2adc2a4c4a68cbca11ca5c3a4c3a14c2a2ca4c4fa5ca2c2ad8a4ca3c2a2ca5d2c2ac8ac' +
  '2acaca9cd19fd3aca3cafa26ca10fa13ba3ca12f2a11f2aea2e2a2c4dc2ac3a2c2a4c4a14c2a2c2a49cda10cb2cac2b3ac4bc2a5ca2c2a2c' +
  '4aca2c4aca9c3ad4cda2ca21cac3bc5a3ca11d23ca4ca52ba8fafa2fa4fa3fa3bdaf3e2afac2dc6a12c3a14c5b2ca9ca50b4cb6c3b4a8bca' +
  '2c3dc3dc6a3ca6ca2c4abcada21ca2cbcacac4aca2da6dcd16fd7c2a2dca38fa12bc2ba6f2a2f2a2ef5a3dafaf3ea3c6a14c4a15c4b2ca8c' +
  'bca15c2a13ca11ca6cb9c4b3ca7cb2ca2c5a2c3bcba8f2a5da8dada10ca4c2a4ca3c2aca13d24ac2a3ca37fa12b2c2a6f3a2fa2f7a5fa3c4' +
  'ac4a8c2aca4c2a19cb2ca9c2a15c2a23c4a5cb5cb2ca2c5a4ca3cb2c3a4cac3bc3a8fa5c2da3da6da3ba3ca12ca3c3aca8ca3cd24aca3baf' +
  'a35fa12cb3caca3f3a5fa14cdc3ac5a4ca2c5a25c4a10ca14c2a23c2b2ca5cbcbcac2a8c4ba3cbc3bca5bc3ac2a2ca3ca6cacda31c3ac2a3' +
  'ca2da4ca4d25c2a3dafa34f2a11c2b3a4faf3a23c6dcac4ac2b3ca4ca21cbca8c2a29c3a8c2b2a8ca7c6b2c3a3b3c3a3cbca2cac2a7bc2a3' +
  'd3a9ca13ea5ea3cac3aca9c2a3cd20ad3ac2a2b2afa34fa11b5a4fa9c2a4ca2cac2aca5c4a3c4a2c2b2ca3c3a20b3ca8ca30cbca7bcbca15' +
  'cbc2acb2c4a3c2bc3a4c2a2bc2a2fa3ca2c3acbdaca7cbca9dc2dac2a2ea2ca4cac2a2ca11d25ac2a2ba2fa45b4a10c5b2c2a2c6a15c4a4c' +
  'bca3c3a19cb3ca39c3a7c2b3ca13cb2a2c2bc3b2a4c3a10c2aca2c3a2c2a2cbc3a7c3a9ca3ca2c6ac3ac4a9c2a2cd25bca2ba2f2a44b4a8c' +
  'bc5b2ca22ca2c2a33b5a4ca4c2a9ca21c2aca4cb3ca11ca11c3aca2cb2a5c2a3ca2b3c3bc5bdca4c2a25c2ac3ac2ac2aca7ca3cd2ad22ac2' +
  'a3bcfa32fa11b4a3ba7c5a18ca11ca10c2a17c2b5a4c2a36c3a6c3a5c3a4c2a11ca2bc5a5c2a3ca2cbc3bc2b2c2bcaca3c2a2ca11caca4c4' +
  'aca4ca2c3aca12cd26c2a3bafa43cb2a4cbc2a5ca2ca10c2a10c2a4ia11c3a17cbcb2c2a4c2a36ca9c2a5cb2a5ba8ca2ca2cbc3a7ca6c5b2' +
  'c2b4a2caca2ca13cacdcdc5a2ca2cac3a2caca5ca5d29c2a2b2af2a29fa10b2a6c4a5caca5c2a23c3a8c2a18cb3ca15ca46c2a20c3a9ba6c' +
  '4b2ac2b5ca19cdaca2c2ac4ac2a4c2a6cacaca7d26aca6f2a38cab2a6c3a9ca4c2a4ba17b2ca9ca19b3a19ca53ca4c5a3c4a3bca9c2ab3c3' +
  'b2cb2ca6ca13dc2dac6dc2a2ca4ca17d27aca45cb2a7caca9c2a4ca4ca10ca3ca2b3c2a7c2a19ca10ca2c3a3c3a25ca31cb2c2a3c4a3cbc2' +
  'a7c2acb3c2b2c2b2a16ca3cda4c8a8c2a3ca7ca4d27c2a2ba40b3a10c2a10ca2ca2c6a3c2ba10c2b2ca6c2a30ca2b2cac2ac2a49bca6c3a5' +
  'c3acaca14cb5c2a9ca8c2a3ca6c2ac2aca3ca9ca12cd28c2a6fa35b3a12ca12cac5baca3ca10c3b2ca6c2a29c2a2cbc2a43ca10c2a7ba7c2' +
  'a18cb5c3a6ca10cdc2a11c2ac2a3c2a3ca11ca6d21ad4a2c2a40b3a7ca5c2a8cac2ac4a3c2a13bcac2a7c3a33caca15ca39ca15c3ba16cb3' +
  'cb2c4a4c2aca7cacacaca4dadca8ca5ca3ca11dcd26a3ca2bda35c4a15c2a2c2a4c3a7cba10ca2bca2c3a5c3a30ca20ca4ca2ca16c3a12ca' +
  '5c2a9b2a14cda2cb2c3b4ca5ca5ca3ca5ca4cada4c2a4ca5ca2ca10dacd22ad5c2aba3ca31cac3a18c2a22ca4c2ac7a37c3a5c2a19ca17cb' +
  '2c3ac2dc3a2cbc2a2dc2a13c2a9ba4cbc2bc2b2ca5ca5bcac4a2caca3d3baca2ca2cac3a19cd29c2a4c3a37ca43cda2cb2cb2a2c2aca27ca' +
  '5ca5ca34ca3cb3c2a2cb4c2b3ca2cbca13cba9ba5cbc2bcac2a11ca2c2a3caca2d2aca2c4a6c2a3ca15cad28ac2a3c3a28f3afa40c3a5bc2' +
  'ac2ba2c8a34caca42cb3a2cb9ca3c2a14ca15b3cbc2a15ca2caca5cdc2dad2ca14ca2c2a10cad28ac2a3caca24c2a2f2a42b2ca4c2bca6b2' +
  'cac3a56ca15c2a2ca3cb3cacb3c3b5a33cb5c2a8ca2c2ac2a3c5a2c4a2c2a15ca3ca3ca4cacad27adc3a28c2a3f2a42cba4cbc2a3ca3b2ca' +
  'c3a64ba7c3a4c3b3c3bc2ab5a35cb4c3a13ba4c2ac4a2c4a3ca7ca7ca4cacaca3c2d28adc3a3ca2fa20da49ca4cb3aca5cb2ca34ca12ca28' +
  'c5b3ca2c5bca2c6a6ca20fa2cacb2c5a7c4a9ba3cacac3aca4ca4ca7c2a6ca6cd27a2d2c7a24ca47ca5b2cac2a5cbca30ca35ca9cb8cac2b' +
  'cb2ca5ca34c3ac4a7b2cbcac5a2ba3c3a9c2a5ca6c2a11c3ad27ad4c5bcac2a18cafa46ca6ca3ca5c3a30ca45cb8c3ac3bca4ca3ba29cab3' +
  'ac6a6ca7b2a2ca2c2a2ca4da3ca5ca3ca3ca4ba2ca6cd28ad5c10a19fa48c2a8ca4cac3a4ca21ca31ba2ca13cbc2bc2bcac2a3c7a35b3ac5' +
  'a20ca2ca6da2c2a5ca4ca2ca4cba10cad33bc8a18fa49b2ca7caca2c2b3a24ca33b2a18baba4c2a4bacac5a6c2a10ca13b2dc6a24ca7c2a6' +
  'c3a3ca7c2a9c2d27a2d6c8a16fa49cb2a7c2a5cb3ca4ca16caca37ca13ba6c3a5cdcac5a4cacba5ca14fa3b2dac6a8ca10ca4ca2ca5ca4ca' +
  '14ca10c2ad26a2d7c7a14f2a50cb2a9ca5c3a22ca52ca17dac3a7caca5c4a11fa3cdc3ac3aca6c2a10c2a5caca2ca5ca6ca5caca5ca4c4d2' +
  '7ad8c6a67ca7cdaca25ca41ca18c3a15ba17b3ca14cb3ca2c2a26cbcaca4c2a7cba19c3ad35ac6a2fa60c2a9dba18ca3c2aca58c5bc2a14b' +
  'ca16c5a14cb2ca2c5a21bcaca2ca11c2a11ca9c4d36ac6a73cbca17caca45ca3ca6ca5c4acac2a33ca2ca10ca3cb3cac2ac4aca8c2aca5bc' +
  'a16cba9cbca6c2ac3ad31ad4a2c6a4fa68ca2ca67ba3dc2a4c5a4bcadc2a24ca4ca12c2a2c3b4c2ac2ac2ba6c4a11ca3ca2ca2c2a4ca8c2a' +
  '7c5dca2d36ac3bc3a66ca9c3aca2c2a50ca5ba2cdc3bc6da9c4a23ca2dbca14ca3cb3c8bc4a2c3a15ca4ca16ca6ca2cac4ad38ac6a55c4a7' +
  'ca9cbcac2ac2a49ca6c5b4cadacb2a7c7a23c5a16ca2cb2ac14acbc2a15eaea7cba13cac2a3c4a2d38a2ca58bc4a7c2a7c2a4c3a13iaia39' +
  'cb2cb6a2cacb2ca6c6a23c2aca20c2b2cac3ac9a2cac3a3c2a4bca2e4a11ca7c6a3c4a2d39a4f2a4c2a48ca2c4a5cbca14ba49ca5cb3dcbc' +
  'a3c2a2cbca6c7aca19c2a22cb3c6ac3ac6aca2c3a2c2a4c2a2ea5e2a6c3a2c3a4daca3c3a4d38a7ca2c5a50c2a6ca7c3a6ca47cbc2a4b3ca' +
  'ca3cb2a3da7dc3dc2ada43cbcb2c2abc8a2c2ac2a2ca8cba16c3ba7cdcac2ac4a3cd39a5c3ac5a62c2a2cbca55b3ca3c2a3c3a2cbc2a10c6' +
  'a45c2bc9bc3aca2c4a8c2aca18bacacac2acadaca3c2a7d36ada4c9a50ca12cba3ca48c2ac2ba2cb2ca3ia4c3a3c2ba12c3a47cb2c4ac3ba' +
  '3ca4c3a7cacaca14ca10cacaca4c4a5cdad37a2c10a50ca19ca46cbca2ba2c2a5ca5c2a4c2a4cda12c2a42cb2ca2c6a3c4ac2a2c2ba2c3a3' +
  '5c5a2caca2d40c11a64ca44fa4c6a5c8aca4cac4a5c2a57b2ca2c7a3bca2ca3ca4b2a3ca8c2a4c2a4ca9c7a7cd39c5a2c3a65ca41fa3c2ac' +
  '4bcbcac3b3c3ac2a4c4dc2a5c2a2ca54b2ca4c4a6ca16c2a6bca2cac2a3ca10c2ac2bdca7d40c4a2c4a76c2ac3a21fa6c2aca2c4ac8a3cfa' +
  'c2a4c5a30ca24ca7cb2c2ac5aba4c3ac2a3ca7bca9cba5ca10c3ac4a5ca2cd39c4a2c4a75b2c6a19ca3b2cac2a6cac9a3fga2ca5c4a2c2a2' +
  '6ca23d2ca7b4c8a3c6a5ca6ba4ca11ca10c2a2c4a5c2a3dad37c4a3c3a75cb2c4aca17ca2cab2a4c6ac6ac4a2g2a2caca3c2dc4a10c3a47c' +
  'b6c5a3cacb2a3c3a25ca7cac2ac2ac3a5c2a3cd38c4a3c3a64cbca7cb3c5ac3a7c2a2c4a2ca2ba4cb3cbac4a4c2a2g2fa2c8ac4bc2a6c2bc' +
  'a10c3a34cb7c5aca3c2a3ca6c4a2cacac5a2c3a4c2a5ca2ba2c2a8ca3d38c4a6ca63cbca7c2bca2c3a2c2a2c4ac2ac5a2c2ac6b4ca6ca2ba' +
  '2ca2ca3c10ac4a6c2a3ca8d3c2aca30cb8ac11a9ca3ca16c2a5c2aca4c3a11cad37c2da72ca10ca3c2a2ca2cac3a3c2ac3a3c2acb3c4bca4' +
  'ca5c2ac2a4ca2c4a2c4a2c3a4c2a3ca6cacdc3a23ca7cb7c3bc4ac4a6caca28ca3ca3c3a10c4dad35c3a81caca6c3ac2aca4cba3c9bc8a2c' +
  'a6bc2aca5cac2a3fc5acbca18c2da25dcafa2c2ab2cdb4cb3c4ac3a4c3a2ca5bca23ca3c3a12c3ad37c3a80bca7bc4ba11cb2cbc4b3ac5a7' +
  'cbc5a4f2ac2a6ca3c2b2ac2a5ca2c2a32d2ca3c4bc2db2c2b3c9a15ba24c3a2ca2c2a7c5d37c2a81c2a7bc4ba10cb3c3bcacb2a2cac2a5c4' +
  'a2c3a4f2ac2a8fa4c4dc6a25ca9d3cafac2a2cb3cb7c3aca2ca15ca3ca18c3bca2c4a6cac2a2d37c2a90c9a4c3b4c5bc2a5c3a2c2a2c2a3c' +
  'a5fa4ca5bgf2a4c3ac4dc3a2ca20ca9cd3cafac2a2cb2cab6cac2a2c2a13ca5baca12c2ac4ac3a6ca3c2ad40c2a70c2a17c3bc6a3c2bcbcb' +
  'c2bcb3ca6c4aca4c3a4d3fac2a5c2ab2a2caca2cac8a9ca5c2a6c2a8c2d3cafac3aca3b6c4a2c2a4ca6c3aca4c2a10c5a2ca6ca2c6d43c2a' +
  '88b2cb3c5a3c3bca2fbc2b3c2a2c3a2c3a5ic2a8fc3h2a6fac3b2abcbc8a6cac2ac7a13ca3d3cafac4a4b5c2ac6a6ca2ca3c3a5c2a5c6a4c' +
  'a6c2a3c2d45c2a87cbcb6c3a3c4a2cagc2b2aca2ca4cac2a5c7da4c2a7f2a4cab2c3ac8a4c3a3c4bc2a14da3d3cafac2a5c3b2c6ac2a5c3a' +
  'c2abcac2a8c4dca6c2a2ca4c3d48c3a86cb7c4a5cac3fgba14c2aca4cac3a6caba7fa2c2a3c4a3c7a3c2a4cacac3a14d2a2cd3cafac2a2c3' +
  'b4c4aca3ca2cac4a2c3aca4cacac2aca3ca3c4ac7d50c3a11c2a72c2b10ca5cb3ca2gfacacaca6c3aca4c5ia3c3b2acahaia2cac3afa2cac' +
  '2acac5a3cba3c2a4ca15d3a3d3cafc4b6c5a6c4ac4a2ca2ca4cacac4a4c3a8c2ad51c2bca10c2a52ca18cb12ca3cac2a2fafa7ca5c5a3ia5' +
  'ca3fac3a8c3d2a3f2c6a2c2a3c4ab2cbc2aca3ca2ia10d3a2d4cafac2b7dc4a2ca3c2a3c6aca5ca2c3a3c6a4dc3d54c4a64ca2ca9ca4cb13' +
  'cac2a5ca4ca6ca6c4a4c3a7cbcbfa2ia2c2a2d3ca3c6a3c7abab2c2a2ca5i3a9d4a3d3ca2c2b5db3c4a2cdaca2ca2ca2c3a7cac4acac3a2c' +
  '6d56c4a66ca9cbca3cb3c2b8cac3a2c2a12ca6c5af2a7fa2cbca3f3c3a9c9ac6abc9a3i3aca10d3acadcada2c2b2cb5c4daca8ca3c2ac2a4' +
  'c2a2c2a2dc8ad58c3a77cbca4cb2cbc2b6cacba5da3dca6c2ia4c5afa6d2a6f3afac3acada3bc2ac3d2c9a2cac2a3caia2i2ac5a3dca3d3a' +
  '2cd4a2c5b3cbc4aca5ca2ca6c2a4ca3cda3c6ad60ac2a65c3a4c3abaca8cbcb7cacbca4dafa8bc4facacacacd14a3f2a3c3a2d2ac4a3dc2a' +
  '2c7a2ca2ca3caiai2a3c3a3d3ca3d3ac2d4afac3b6cbca16ca2c2ac3a2ca2c2ac2ad63ac4a63c2a3cac4a5ca4c3b6c2acdcba9ca6c3afa6d' +
  '19a4ca4fa3c4a5c3aca2c3a2ca3c5i3a4ca4d3cdca3d3a2d4cafc6bcbcbc4a7c4a3ca2ca2c2ac2a2c4d66c4a17ca49c3a2c2a5ca2c2b4cb4' +
  'ac6a6da6fia5fa2d25a2c3a2fa2c5dca2c3ga5c3af2gc2a2ca3i3a6d4ac3adad2a4d2ca3c7bc2b3c2a8c2a4ca2c4a2c2acacd67c5a17ca48' +
  'c3a2ca10cb4cb3ca2c2dc2aca4dac2afa9d8a2cd2c2dc2da2d8a2cf2adc5daca2cagd2afdab2cf2gcda3c2acai3afa3d4a5fad3a4d4a2c5a' +
  'b6c3a8ca11cac2ac2ad67c5a62c4ac3ac5a6cb7c2acac3da2b2a4bc2a4fa2d9ac4a2c2a2c4a2d7a2f3a2c4a2c4agcf2b3c3fabca8caia2f2' +
  'ad4a4c2afad4c3d4a3c5b8cac2a5c2a9dc3a2cacd43ca2d17a3c5a2ca60dacac3ac2abca6c2b6ca4d3acacbca3c3af2a2d8cac2a6c3a7ca2' +
  'd6afacac3dc4bca4fbcac3a12c2a2f2ad4a6ca2fad4a2cd4fac5b8ca2ca5c2a10da3ca3cd41a5d14a2f3acbc3a3ca14ca38c3fcdac7a2c2a' +
  '7cb6cac2ac3acac2acafa5d8a2c3a9ca10ca2d5a4c4dc3bca13fca6f2aca4d4a11fd5cacd4fac5b8ca2c2a4ca2ca7d2a7d41a5d11a3f5acb' +
  'c3a2ca49c3a4faca3c8a8cbcbc4a2c2a4ca10d9a3ca12ca3cba6ca2d5a3c8bac5a2dfcbca8f3ac2a2d4a2c2a9fd5a2cd4fac5b8c2ac2a5c2' +
  'a10ca6d41a2d11caf9abc4a51c3afafa3ca2c2bc4a7c3b3c4a3ca2ca3fa2d13a2ca11c2a2ca3c2ba5c3a2d4a2c8a2ca4e2f2ab2ca7fa2f3a' +
  'd5ca2ba10fd5cacd4fac6b5c2a4ca5ca10daca4cd51a2f11abc4a19caca24c4a3f4a6c3bc3a8c5a2ca4c2a5fad14a6c2a2cbabc4a2c3ac2a' +
  '2c2ac2a4d4a2c8aca2c2efa3c3a6f2acafad4c4bca11fd5a2cd4fa2c4b5cbc2a2c2a3cac2a9ca6cd47ca2f14c5a2cba43b3a3f4a2f3c8a11' +
  'c3b2ca3c2a4f2d15a6ca6bc5ac2a14fad5ca2c5ac2acaf3afc3ac2a3c2ac2ad3cdc3bca13fd5a2d5fac4b3d3bc2a4ca4c3a14cad46a2f16a' +
  '2c2a48c3a12c3ac3da12cb4a4ca5fd7ca3d4a2caca8c5ac3facafa3f8ad5ac6aba2df6ac4aca7d5c3b2a15fd5c2d5fac4b2d2b2c2a4ca2ca' +
  '2ca3ca4ca7d46af19cac2a3ba19ca13c2a7ca4cac2a12cac2a12cb3a6fa3fd7c4ad4a3ca6dc7bcafa4c3a2f2a4fad5a3c5a3d2f4ac4ac2ac' +
  'a3d5a2cac2a13ca3d4ac3d4facac2bdb4c3a4c2a2c6a8c2d47af19a2c3a5ca27c3aca7ca20c3bca6bac2acb3a7c3fad5c4a3d3aca7c3bc2b' +
  'caba2fa3cac2a2fac2aca3d5a3cacbc3a2fa3faba4ca2fad4caf3acaca12ca4d3a5cd3fc5bacb4c2a3c3dc5aca6cacad46af19acac2a21ca' +
  '9c4a9c2a12c2a2c2a2b2c2bca4cbc4b3ca3c6a4d2c4a5d3a10c6ac2a2f2a5iaf2a4caca2d5a5cab2a4faf2c3a6d5caf2aca3ca4caca5c2a3' +
  'd5cdcd4fac4acb4c3a3ca4c4aca7c3dad30ad13af17dfa4c2aca2ca21c4a9c5a9ca2c2a3cac5b2ca4c9a2c3dc3ac10a3fd4a7ca2c2ba3ca4' +
  'c2a6ca5c3a4d5a3cac2acaf4a2c2afa2d5ca2cf2c2a10c2a6ca2fd5c2d5fa2ca3cb4c2a4ca4c2aca3ca3ca3cd4gd3ad36af14d5a2ca27c9a' +
  'ca2cac6a12ca3c2a2c2b2ca5c6b2a3cb2c5dc4a2ca3f3ad3a7b2c4a3ba5ca3e3a3iac4ac2fad7a7f3a6d7a2ca2fa11c3a12d4ac2d5faca4b' +
  '4c3a8c5a7ca3cd4gd17a3d20f11afd5a3ca3ca3ca16c2ac2a2c5ac3dc6a7c2b2ca4ca4c4a3c8b3ca3cbc2aca3baeaca4f2a2d3a8b2aca4ba' +
  '5ca2e4fa4ca3c2af2ad9a10d8a4caca3fia23d4acad5fac4b4c4a5c3aca2ca4ca3cac2d19a3c5a3ca3d10af9d8a27c2ac2a4c4acdcd2c10a' +
  '2c3a4c2a4ca8cac9a3cbca6ca2ca3ia2c2ad4ac2a7ca4c2a10ea3c4a3caf2a3d24afa2c2ac3f2a21ca3d4a3d4afcacab4c5a5c3a5ca4ca4c' +
  '2d15a20da2d6f7d10a6ca2ca15c4ac5ac4a2dc3dcac2ac3b2a3cac3a3c5a10c7a4cbca3c4a10ca2d3ac2ab2c2a4c2adca2ba2fa7c2dca3f4' +
  'abcafa2d17a2c4a2c3ab2f2a14da11d4a3d4afa2c2bc2ac6a4c2a2ca3ca6cacacad11a21da3d6af3ad12a6ca16ca2cdac3a5c2a4c5a13cda' +
  'daca2c4a9cbc6a4c2a4c3a2ca7cacad3a2c3bcbc2a2c2a2bcb2a4d2a3cbc2a4f4ac2fa3cad13a2c3bcba3c2a8ha23d4a3d4afac5ac2dbc4d' +
  'c2ac2a15cad13a23d7ad11b3a7caca10c6ac2abcba5cba2c3a2ca2cadca3c4a2da2cafacac2a4ca5cb2c5a9c3ac3a5cac2fd3a3bac2b2cac' +
  '2bac2a2bab2a2f2a2c3a6cafacafa2cbcad6a6f2cb4aba4c3a2iaiaca19ca3d4a3d4afcac2acb2cb2c12a3c3aca3ca2cad10a21d2ad5ad3a' +
  '8c5a4ca13c4ac2a5c2b2a3c2aba2cf2a6ca2d2a8c2a4caca2c2ac2a3c2bc4a5c3a2c4ac3ac3a2c2fd4fa10ba2c2iaba2b3a3c3a6c3fc2a3c' +
  'b3ad2a3c7a3c4a6c5a3ca25d4ac2d5fac2acb4c3b3cbc6acac5ac3a3d4ad2ad2a20dgd2ad2ac2adaca17ca10c8ac7ac4a2caca2f2agh2aca' +
  'd5afa3daca4ca2cac2a9b2c2bc2a2cb2ca2c2bc4a3c2a2f3ad3aca9ba2c3b2afb3cac4a7ca2cad2ab4ad2adc5a2ca2iaca8c4ba3ca26d4ac' +
  'acd4fac2b5c3b3cb5c3a4c10dad3a27c3a2ca19c2aca9cac9a5cacbc2a5c2a2g3h2a3d6fa7fa2ca12c2ab2c6a2cb2a2c2bc3a2bc2a3f3ad3' +
  'a10b2a2b3cbf3c2ac2bcafa8ca2ca2b3a2d2adac3aca6ca4c3a2c5a2c2a26d4ac2d4afacb5cab2cb5cb2c3a4cac8aca25c3a26ca7ca2c2a2' +
  'c4a3b2a3ca3bca4ha3caca2faca2d7a6fa3c2a10ea3cb2c4a4cbca2c3a5ca8fd3a8b2a5ba2b2a2c3bcabafa8caca3b2cafd4ac2acbc5a6c2' +
  'a4c4ac2a29d3abcd4a3c4bc4b4cb4c4a4c10a23ca3ca28ca3ca4ca5dab2ab3ca2c3a2cba2ha3fc2ba3ca2d7afabca5c2ac2fa9c2ac6a4cbc' +
  'a3c2a3dga3h3a4d4aca4b3a2bacb2a2bc6ab3caf3afac4ad2a5d4aca3c2a6ca2bca2ca3c3bc2a3ca18ca7d3c2ad4a3cacb2cac2b6cbc5a3c' +
  '2ac6daca17c5a26ca2c2a10ca2c3a3f2acbc3a3cac2a8cbc3a2d8af2a2cafab2c2a3fea4c3a3cac4a4c3a3c5agfa2h2a2ca3d3aca4b3cabc' +
  'b3a4ca3ca3ba2cafafacad4a4bad4ac3a7i2a3c2ia2ca3cacaba12ca13cafa2d3a3d4a3c2bc3d2b11c3a2c2a3c8a2ca9c2a2c2ba26ca2ca2' +
  'c2a4c2a2ca3c4a3c6ah2a5c2a3fafc3a2d7ca3faca2dc2b2c2dcf2a2c2a4c3acac3a11c3a2gda6ca3d3a6c2acaba3b2aca2c3a5bab3a2c2d' +
  '6a2b2ad4acac2a7iacac2aia2ca5cda27cafa2d3ac2d3a5cac2d2b3cb5c3ac2aba2ca2c7a9ca2c6a7ca11ba4c2a2ca2c3ac2a3ca2cia3c3a' +
  'c2a4c2ahaha3c2a3caf3ac2d6a2c3a9cbc3a3ca2c7agc3a2c2a9c3a4cac3aca2fd4aca6c2a2ca2ba3c2ac2bab2a4c4bafd4a2cbcad3acac2' +
  'a5ia5ca4c2a2f2a2ca2c3ba20ca3fad4c2ad4a2c2a3dab6c6a2c2a3c2ac10a5caca3c2a20c3a4ca3ca6cacacac2afac2bca5d2a5ha3ca4ca' +
  '4d7a2f2cbcaba2ca2ca2c4afc2abcd2a3fg2bc7a8c7ac4a4fad3a8c3acbc2bcab2a9cac3aca4dadacbcad3a3c3a7iac2a3c2a5c2a4c2a12c' +
  'a13fad4ac2d4a2ca2c4bc3b2c2b2cdc3a9c6aca4c3a18ca8c2a3bca5c3abaca7c3acba7c2a2iacfa2ca4d7a2fa2f2ac2ab2caca3c2ac2afa' +
  'b3cad2aeag2aca2c4a4c2a2c5a4cda5fad3a2c2aca7bcb2a3b2a3ca4f2ac2acb4acacbc2ad3a5ca4iaia2ca10c2b2a32fdad3c3d4a2c2ac7' +
  'b6c2ac2aca3ca4c7aca4ca6ca5ca8c2ac4ac3a3cacbc10a2c2a3ca9c2a5fa4d8a2f3acf2ca11c2aca2fab2a2d2a2eag2c2a2c4a3c3a2c4a2' +
  'ga11d3a2bca4ca4caba17c4b3c2a2cbc2ad3a4cacai2a5c2a4i2a2ca2ba34fd5c2d5a4c7b4c10a3ca4c3a8c2a13c3a5c2acac3ac3a3cac2a' +
  '2ba4fa11ca7ca4f2a2d7a5f2a2ca2c7acafabc2a2ifca2fa4ca2b2ca2c5a2c4a4ca3g2a5c3a2d4a6c2a3c3aba4fa5ca4c4ac2b2c4ba3d4a2' +
  'c2ac2a2f2a2c4a3i2aca3bca19ca14fd4ac3d4a2c13b2c8a3cac3aca16ca5cac2a3c3a2c5acac4b3a3ca2ga18f2c3a4d8a2ca3cac3a2ca4b' +
  'c3bgfc3a4fcaf2a8ca4c2a3cdc8a4ga6b2a3d3aca6ca3ca8fa6cac2d2c2ac2aca7d4a5c3a15c2a14ca25d5c2d5a2c21b2a5caca10c2a7c2a' +
  '2ca2c11ac2a2cbc2acac2a2cagbc2aiaca9ca2f2aca3d7a2f3ca4ca4c2a5b2ag3c3a4fcaf2a2ca4faf2a3ca3c2bac7a2fa6c2aca2d3a2c2a' +
  '4ca3ca2ca6fafa5c2b2ca5ca2c2a4d3a6c3a4ba5ia26c2a7ca10d5c3d4a2c3ac10bc4b4acacac2a10caca5c14a2c2dabca3cbca4bca2cbac' +
  'a6ca5bc3af2a2d7a3ca2f2a3ca6c2a5c2agaba10fac4a2ifa3fa3c2a2b2c4ac3a2c2ac2ac2a3ead3a2bca8c3a20fbfia5ca4d4aca3cdc3a5' +
  'ca37b2c3a7fd4ac3d4a2ca2c15b4c2aca3ca5c2a4c3a3c4a2c4b4cb3c2a2bca8cbc2a8c3a2fafa6d8a5ba4ca2ca7ia2cacbcbc2a2c3a2fac' +
  'f2ba7fa3fac5a2c6a5bc6a5fd4acba9c4aca11ca4fafi2a8fd4a2ca3c2aca5ca2c4a13caca13b4ca11d5c4d3a2cacac12b6ca3c2a9ca2c3d' +
  'cac5a2cbcbcb4c2ba5bc2aca4c4aca7c3f2a4d8a3f2a3c3d3a13ia2bcac2ac4a2fc2facaca10c6a2cbc4a5c2b2a2c2a3f2ad3acba3ca21c2' +
  'a4eb2fa11d3a2ca3dc2ac2a3ca2c4a29b4ca12d5c3d4a2c6ac4a3c2b5ca2ca10cacac5ac3b2cb8c4ab4a2ba9c2a3ha6ca2d11a2ca2f3a2bc' +
  '2d2cda8baca3cba2ca2c3aca2ca2caca2ca4fa3c7abc4a5cac2bc2a6cad3a4c2a23c2a4f3ia9fd4aca3c3a3c7b2a13c2a16ba3ca11fd4ac3' +
  'd4fac2a2cac4a4c2b4c4a8cadca2c3a2c3b3ac2db7cacb3ac2bca9ca2c2a3faca2d9a3c3a8da2d3a3ca6c2fa5cacaca4fa13fa3cac2dc2a5' +
  'c2a5ca2ca10d3a5ca2c3a25faia4ia3f2ad3a2ca3ca5ca3c4aca3fa16ca7ba17fd5c2d5fac4a2ca9cb3c3a7c2ac3a2cacb2cb4c3db5cb3ac' +
  '3ac2bca2bc2a4c2a2cacaf2a2d7a3f2aca5caca4d2a2fa16c3a3ca6f5acda9c4a5c2bc2a6cfa2c2a2cbad4a6c2ada2ca22fa12fd4a8ca2ca' +
  '2c3dbc2a19c2ba15ca10d4ac2d5fac2ac4a3c2aca2cb4c2a3c6aca2c3bcba2cbc3acb2c4b2ca4cac2a5c2a7c2bcf3d5cda2c2f3a2caca7cd' +
  '3a4c2a6da4ca8d6afa8ca2b2ca7bac6a3c3a3ca3bca2d3a3cbc6dca18ca5ca7fca3d3a8ca5c5a20bcba21ca5fd5c2d5fa2cadacacaca5cb5' +
  'c2ac4ac2a2c7ac5d2acbc4b2ca3c2a3c2af3a5ca2c3b2a2fd5ca2cba3cdac2a8ca3ebc2a5ca2ba4ca6d9a2caca2ca3e2ba4ca6c3a6c3a2c4' +
  'a2cad3aca2c7dc3a16c3a4ea2f5a2cad4a9c2a5c2a10ba32c2a7d5c2d5a2ca5c2aca3cb7c6a3c2dc10d3c3afdc2b2acaca4fac4a5ca7c2ac' +
  'd5cacb2ac2a2ca8fac3bac2a3ca15d12a2ba2iai3aecba4ca2ca6cac2acbc4aca4fd3c14ba17ca8f4a4cad4a2caca3c2a4ca46c3a3cafd5c' +
  '3d4faca2c4a5c3b5c4a2c2ac5dc6dcd4ca4dc2a7ifa5c2a4cafa6cad5a3bc2ad2a10fa2bc2a19d15a2f3aihihieb2c5a2c2a3c9a2cacda3f' +
  '2d3c14a26cfa2c3ac2a2d4a4ca4cdadcdc2a2ca21b2a17ca6c2a2d3c2acd4facac2a9c3b3cac6b2c14ac2afaca2b2ca7fca6ca4f2a7cad4a' +
  '6da2d3a28d10a5d5af3ih2ih2fa3ca2dc2d2a3c7a4eada3da3d3c2b2c6ac2a21ca4cac2ac2a4fd5a3c3fa5c3dacacafa17bca21ca3d2cad5' +
  'c2d5fac2a3c2acac5ba2cacbc2a2bc4d2c9acaf4a3baca6faca7ca2f2a6c3d4a5cad2a3c2a23d10a2f2ac3ad4afa3i2hia8dc2dca3cac6a1' +
  '3d3c3bcbca27c2a7c2a4f2ad5a3ca8c3aca2fab2a3ca10cba2ca13c2aba3ca4c2ad5c3d4fac4a2c2ac9aca3ba2c7dc8af6a2c2a7ca6ha3ca' +
  'ca2ca3c2fa2d4a8gf2a22d10a3f6a4d4a3cbcia2c2a7cd2a5c5a14d4cb2c2a29c9a5f3ad5a4c2da4ca2ca3fa2b2a2c3bc2a4cb2ca27c3ad5' +
  'c2d5fac5ac5a3cac2a3b3ac16af8aca4ia2c2a6c2a11f2a2d4a8gfbaca16d11a2c4afa3f2a4d4acba2b2cdca5c2d2a6c5a10bc2ad4ac5a30' +
  'cb3ca3fa4fa3d5a2ca2ca8fa6ba3c2aca4c3bca32d5c2d3adfac8a5ca2ca3b3a3c5d4c5af9aca4fac2a2ia3c2a2ca8fa4d3a5b2afgfa15d1' +
  '1a2f2ac3a2c2daca6d4cb2cad3a6c3dc2a3bc5a9c4a2d3acdbca6c2a23cb2caf2a6dc2a2d5a4c2a6fa10cbc2b2a2c2b2a31c2a2d4abcd5fa' +
  'c4ba2c2a11b2abadc5bdac4a2f5af4acacafa3f3a3c2ada2da4cg2fa2fd4a3cbacbfa13d4cd5a2c3af2a6da2d2afa5d3a3f2a2dada3fac5a' +
  '3b2c3a6c2a2ca5d3a3c3a2c2a26cbcaf4a2f3ac2a3d5a4ca5c2a8b4a6b3ca8c2a17ba3cac2ad4ac2d5facb2c3a13bc2badc7d2c3dcf3ac4a' +
  '3bca2fa3f2abac2a2da7bg3a4d3a6c2a2ca8d7c3dcaf2ac2a3ca2ca4d3a2fa4d4af3ada6fadc3da4bc3a4cac4a3f3d4ac2bca12c4a17eaf4' +
  'a2f2a7d6a8c3a4c3ba9b3a15ca4ba7cba3c3a2d4ac2dca2dfacb2c3a13bca2c8dc6fg2adcd3a3c2a2d3afcbc2d3a3fadacag4fafd3a16d8c' +
  '4b2c2af2aca2ca2caca3da4f2a4d4f3a4da3cac3dca3c2bc2a5fa7f3ad3ac5a10c2a2ca20fa3fa3daea2fa2d5a7c2bc3ac2ba7ca2b2ca5ca' +
  '9cacaba2b2a2bab2cacda2c2ad4ac2dad3acbc2bc3a7c2abca4c5d4cbcdcag2ba2d3af4ad5a2bcad3a2efa2ca3dgcea3d3ac2a8d11ac2ab2' +
  'c2aca2ca3ca13fa4fad3a8cac2a2c2a5c2bc2a4fgfaca8d3a2c2dca2caca2ca2c2ac2a20caf3acdadaf5ad6a4c2b4c3a8ca2c2a7ca15bab3' +
  'ab2abd3c4a2d4ac2d3a2b3c5a7c3a6cacd2cd5c2da2gadada3f4d6caca2d4afa2ca6e3a2d3acaca4d10a3fac3b2cacad2a18fa6d4ca3c2ac' +
  '3a3c2a3cac6a3bg2a3da3c2ad4ac2bdcb2a10cda22fa11c2a3d5a3cb5caca7ca2ca7ca4ca12b3a2c2ba2cd2c5a2d4a3d3c4b2dc2a8c2a6ca' +
  'cac2a2d3c2a2f3a10d7c3a7c2a4ca2e3a2d3afa3d10a4cfcfc5bcadad2c2a15fa7d4a5c2a3fabca2c7b2a2cagba3c2a2c3ad4c4b3a5ca2c4' +
  'a21caf2ada3ca4ca4d6acb5a3ca5cbaba11ca11ba2b2a4dca4cdc5a2d4a3d3cbc7a4bcbaca4c2a5d7cacf4a4b3ca2d7acaf2a2fc2a2cac2a' +
  'caea2fa5d10a2f3acafc3acb3c2a2dadca12fa11d3af3a7fabc7b2ca4caca4ca2caf2d4acdc2a5cac4dca5da17f2a2d2c2a2dacac2ba3d5a' +
  'cb3ca9cb2a3ba8ca12b2a4ca6c2dc3d2ca3d3a3d3cbc5a5b2a2c2ab2c2a9db2cdaf6a2bca4d8af4a6c2a2cbcacafa2d9a4c2f4a3caca2c2a' +
  'ca6ca3f2ac3a7ca4bcad4af3a6cab2cb2c2bc5a3c2a2ca2c2a5d4ac2a11c3dc2a2c2a15f4a3d4a2ca2c2a2fad5ac3a10b2a2c2ba19ba10ca' +
  '5dc6da2d4a3d3b2c4a10cab3a2bac2a5b2c2daf3a5ca6ecd5af3a3h2ac2acbca4d9a4cb3ca3cfa2cac2a2c3d2adacbc2ba2cbc2a6ca2c2a3' +
  'cad3af3a6c6bca2ba6c2a2ca8ca2d4a5cbcafaca5cac3a16g2f3a2dad2a4c2a2f2a3d5a4da7ba3b2a17ca2b2a16dcdc3dca2d4a3d3bc3a14' +
  'b2a10c2b3ca3c2a4ca2eaca4d5a4fa7c2a3d8a2f3ab2c2bcaca5ca4cbc3a4c2baba2ca11ca4cafad3afa6c4bc2bc2a9ca5ca8d4a5c2a3ca8' +
  'ca14c2a4gaf3a3da3c2ac2afa2fad6a2da10b5a5ca8cbcda16ca2c4dcd2cad4a3d2bc3a12c2ab3a8c4bc3a4faca6bca4d4af5a8d7a5f2a2c' +
  'b2cb2ca9c8aca2b2a4caca2ca4c2a7fad4ac2a3c2a2c6baf2a6c2a2bda3iaia4d4a2c3a2c2a3ha2c3a2fa2fa9caca3bg2f2afa4ca2ca3ia6' +
  'd5a11cab2a5c3ba7cbca14c5a2c2dc4dcd7cd2bda4caba6c2ab3aba4ca2c2dcbca3fafa3da2bc3a5d5f3a4ca2d7a3cb2a2c2ac2baca6cbce' +
  'a3c2bc2a2c2a7c3a5dac2a10d4c2a2cac2a2c2bcbcaf2a7c3b2a7f3ad4ac2afa6hca5f4a6c2ac3a6baf3a4ca6ia3f3ad6a15ca13ca14c3bc' +
  '2aca3c7ad3cd7adac2aba7cbabab3a4c2a2c3bcafa2fa6c2a2ba3fad5facbca3d6afacbababa7c3a5c3aeacbc2ba12ca2bgfa2caca9cad4c' +
  'ba2c2a4b2a2bca10cbaba7caf3ad4a3fa4h2c4a5fa7bc3aca4c2adaf2aca2ca5ia4f3a3d4a14c2a26c2a3bac4ac2a2cdc4d2ad3ad4a3ca2b' +
  'ab2ca4ba3b3a3c10a2e2aca6c3a2ef2ad4a2c2a3d5a3fc3b4a7bc3a3c3bcab4cbca7c2a5caga13c2a2d3a10cb2a6f2a2ca2c2aca6ca3fafa' +
  'd4af3a2hahaca9ca5c4a3c2a8ca12ca8d3a15bca21c4a4bc3ac3ac4a2c4ad5ad4a7b2a5bc2ab4adc3dc3dcaca15iafa3d4a4d5a3c2fad2c3' +
  'a8cac3a2cac2ab3ca2ca8cbcf2a4ca12ca2f2d4f3a6c3acafaf3a6c2a3cac2d3a2c2ad5af2a2h2c2aca4c3a10c3a2bc8a2ca9ca5c4ad2a17' +
  'c2a6ba9c2a2ca3c2bcbca2c6a4c4acd4ad6a2cbcab2a5bcb5a2c9da3f2a4bc2a3ia7d10a2f2a2c2dc2a4ca7c4a2cac4a15c2a2baca6ca4c3' +
  'a2f3ad3af2a2ha5ca3fa3c4a3ca2cafa4d2a2c2a2d4af2ca3c4aca3c2a3ca7caca2bc3ac2a4c3aiac3a7c6a25ba9ca4cac3b3c2ba2cac2a2' +
  'cba3c2d13ac2a2ca3ca2ca2b4ac11da6c3i3a2i3ca3fad6cda4f2a3ca3da14cac3ab2a4ca4c2a4cbcacfa4ca6ca7iad4faca8bcafa4cdca2' +
  'c2a4g2a2d3cac3afd4a2caca3ca2iafa4fac3a8c6aca7c2a2baca7c4bca28ba8c2acac3b4ca2c3a2c4a4c2ad12a6ba2c2dca3bcac7dca8c4' +
  'aia2i3ca3f3ad4ac3a2ca5d2ad2abca3iaga2c5a4c2a4fga7c5ac2afba3caca13d3a2ba3c4a9c3a2c3abg2a4d2a3c2f2ad4a2ca4iai3fa5c' +
  '2a9cbcaca2c2a9c2a2ca4c2ac2a2ca15c2a11cac2a6c2ac5bcbcbcadcafaca4caca2cad12a3db6ca3dbc9dca3dca5c3ai3c4af2a3d4c9a5d' +
  'a3bca2cacga11ca3bcafgaca6ca2c2a2fabcacag2ada5c3a2d4ac2ac3a5c2acdc2a2ba2c3bgaca4cacd2af2a2d4acacaiai4a4caca2ca10c' +
  'bc3a12da9c2bafa15c3a3ca3cbca8ca4cab3c2ac2ac2a3c2fag2ca2c3a2d13a2b9a3c11a4cd2ac3a2ei2c3a3ia2ca2d3c3b2ca5c2a5bc3ab' +
  'ca2ca10cbc3a2ga10c2a4cbcac2g2a5hac3a3d3ac2acadada3c2bc2a3c2a3cbc2a5c3d3a2fa3d4a5i4a4c2aca4ca4c9a21c4da8c2aca4c3a' +
  '6caca9c2a5c2a2bc2ac2a2dbcafag2ba2c4ad14a2dab6cbcac2d2c7dca2dad2c3a9ia6d4b3ca7cae2abac3a3ca3bc2acaca2c2a6ca4ca2cb' +
  'ca2cacac2a3cg2a6iaca3d3a2f2cd2ad2afac4a4dca2cbc2a3c3a2ca5bcfad4afaci4a4c2ac2a2ca5c5ab2a2ca11ca5iac2a2d2a7cb2c2da' +
  '3ca19ca6cbcacb2c2afb2ca4bcb2c5ad3a2d9a2ca2b8c3da2c2d2c5a2cd2a2ca2cba3i5a5d3bcb2c2a7b4ab3ca3c2abc5ac3a3i2a2ca8ba1' +
  '0cacbacai2a2c2a3fd4f2a2d2a4facb2c2a2ca4c9a9caf2ad4fc2a2ca2cac3aca2caca4c5fg2acb2ca6c3aca5c2a2da2da7b3ca7ca11c2a1' +
  '2cacb2a2fbca5c4bac3a2d15a4b8a2c2a2ca3c6ac2dacac2aca4i3aca5d3b2c2a2ha2bc2aba2c2b2cac7a6ca2i3a7ca4ba3ia4c5a3iac5af' +
  '3ad3a2ca2da3efabcac2a6c4bc3a3ca8faf2d5ac2acacacac5a2c2a3c6agfa2c3a3ca3ca3ca3ca3d4ca8b2a3c2a13ca2ca10ca4c2a3ca2da' +
  '3cb3cac3a2cd15a2cb7a4da6c4aca3d2a3ca4i5aba5d3cb2c2aca2c3a3cac4ac2d2c2ba8ca2ia9ca2baf2aca2fc2bac2a2c2a2ca2daf2ad3' +
  'a2ca7c4aca3ba4c3bca2ea13fafd4a2ca10c2bac2ac4ac3aga5c3a2ca6c2ac3a2cadadc3a23c3a18c2a2baead4abac4a2dcbcd7ad7acb8a7' +
  'b2cac2a2c2a2da3c2a4i2aiac2a5d3c5ac2b2caca5caca2cda2ca9b3aiaia3f2a5f2aca4c4abca3cacad2fa4d3a7c2a8b2a4c5a9cac2a3fa' +
  '3d4ac2a10cbc7dcacbac2a4ca4ea9c2a2ead4a2ca8c2a2ca9c5a15cac2ab2ead2gd3c6ad2c3a2d4ad2a2d5cb10a4b3a6dc2ac3dc4a6c2a4b' +
  'a2d3b4c4a6c2a7ca12ba5fcbaf2a6fa2fa2ca2dfaca5cadfda2ca2d3ac2a2ca2f2a8b2a2ba2c4a7cac2a3hac2a2d4ac2a8cbac6a2d2c2acb' +
  '2c2a6fea4ca2caca3eadadc2a5c2a2c4a7ca2c5a13ca3cbcba2d2g2da2c5af2aca6d2ad2a2d5acb9a2c2b4a10dcdc2bca3c2a2fac3a2fd3c' +
  '2bc2a4c3fga5fa14fab2a3f2b2cafa2d4af3a4d2f2cfcbc3d2f2aca3d3a4ca2c2a2ca5b3a2ba2c5ac5a6hac3afad4af3a6cbcaca3ca4c2ab' +
  '2a5da3f3a4cac2b3caedafc3a2c4a2c4a6b2a2c5a18b2ca2d4a2c5af2acaf3a6d3a3d4ab2c2b5a2cb7acda5cd2c2bc2a9ca5d3c3a12i2a5c' +
  'a4cac3afa3ca2f2a5d7afa5da2fcfc5daf2acaba2d3f3a6fba5b3ca6ca3c4a5h3a2c2a2fad4af2a9daca2ba2cac2ab2ca2c2a5f4a4cbcb3c' +
  'a4c2b2cbc3a2c3bca6ca2c4a12ca2ca4b2ca2d3a2c2aca2facf4acaca4d4a2d2cab10a2cb5a5da4cd2b3ca2b2aca6ca2d4a6c2a3cai4a2ca' +
  '3fcfbacacaf2a6d14aca7f3ac2acada2c3a3d3af2a13c4a5ca5c2a3faia9f2ad4faca3c4a2ca2cacac3bcbc2b2cd2a5f2a7b5c3ac2b3c4ac' +
  '2ac3a9ca23bcba3d2fabacad2a2f4ac5a4d4c2dadacb2c2b5acb6a2c2da6c2dcbcb3a8facad3a5ca3faca5ic3a5c2a5d20aca8f3ab2c2bca' +
  '2cbc2a2d3af3aia3ca6dc2ba3c4a5c2a2f3a4ca6fd4a2b2a2cdad2a2b2a3ca2c5acacacac3a2d4afac3bc2bcaec2b3c6b4c2a8bca12ca11c' +
  'bcfaf3a4d3af2a2bc5a4cd3adcd3acbc3b4acab6cac2a7ca2ca2cbcaca4ha3fd4fa7caca2ci2a2ca2caf2a3d24a4c3a2f2g2aca2b2c3aca2' +
  'f2d4fa3ia3c2a2ca2cbc2a2c3bca7c2af3ac2a8fd4ac2a2cd4fa3f2aca6fgbacbca2bcad6a4c2b5acab2cbc4b2c2bcac3a5c2a11c3a3fg2a' +
  'cabcb2ca2f2afad5a2cb2c6b2acd4ac2d3cbc2ab3cacbab5a5ca6c2bc2ab3a6caf2ad3a11c2ba2f2a6d12a7ca4d3afa2c2b2af3g2a2c8aif' +
  '3ad3a3ca4cbac2a2cb2c3ab4a7cbc2fa4ca5ca3d3a6d4facf3a3fac2ag3a4ca4d8a2c3bcg2a3b3c4b3c3a2cbc2a4ca3c2a5c2ac2acag2c2a' +
  'c2a2cbcaf3ad5a4bab2a2b5d5a3d3abc2b3cbca2b4ab2a3c3a6cbcdacbca3caca2f3d4fc2a7c2b2af3a2d10a5f5ba3f3a2f2a3cb3c2af2gc' +
  'aca9f3ad3ac4ac4ac2a3cbc3ac2aca8cb2c2a9ca4d3a4d3fdfaca4cafacda3fbac3f3ad9a2c4ag2a2cbc5b3ca2c3bc2a3ca4bc2a2c2bca2c' +
  '3ag2ca7c4a2d5a2b4ab3cb4c2acd3a3d3cacab4ca2b9a2ca5cac3bcab2a2c4a2f2a2d3ac2a4f3c2bca3d9a2f3c2a3f2afba4fabafaca2cb5' +
  'c2aga2ca8hia3d3ac2bac5afba3b2c4a12cb3ca12cad4af2d3fac3ba6fc2ba2cac2a3fa2cd9ac4adgc4b2ca2b2c2a2dc2bc2a11cab2dc2a2' +
  'bca12c2a2d4cacbc4abc3bca3c2bcd4a2d4a4b3a2b4ab2cb7a4c4bac2a4da4cbad4ac2a2f4a5d7cda4f3c4ac2afc2ac3abca5cacbac4a3ca' +
  'fa8c2a2d3cbcad6g2a4c3bcafa9c2b4a2ca9ba2d3af2ad2a2bc3a6fa2bca10cacd10c2dc2a2c5a3b2ca3dac5a5ca5c4dca2c2a7c3baba2d4' +
  'cacb2c4abc4bca2cb3cd4c2d3a5b2a2b4a3b8acacac3bca4fa6c2a2d3a3c2f5ad7a2fada3c3a2cbca5c2a4iac2a7ca4ca2c2afgda4ca3cad' +
  '3a4d2a2dag2a4c3a12c3b3c3a5ca2caca2d4fa4c5af3a3fa4ba8c3bc2a4d5acb2acac2bc2a2c2aca2c3bcba2c4ac2a3c2a3b4c2afa8ba2d4' +
  'a3b3cb3a2bc5a2cb3c2d3adcd4a2dabca2b2a5b2cb5a3c4b2a4f2a4cbc2fd4a2b2af2ad6a4f2a10c3a8caia2c2fa7ca5c4fg2a3ic3acad3a' +
  'f2ada4dcbda4b2a5fa5c7a2ca3ca2ca2ca4d3a2c2aca6f2a3fa4ba9cb2c3af3ad4ac3a3bcb2a4c2dc2bcb2c2ac6a2cac3a3cb3c2a6ica3cd' +
  '3cacab7cacbc4a2c2b4cd3a2d4fa3b2cab3a5b8c4ac4afefa5c3a3d3a2c2a2d7a5f2acabca14caca4fafa5fada6c2bag2a2fa2c3a2d3a8dc' +
  'b2ca4ca4f2a7c6a2c2aca2ca2ca2f3d3a12faca3c4ba9b2c2ba2f2a4d4ac2bg2abca4c5bcac10a2c5a3c3ba2c2a3ifaca2d4acb7c3ac5a6c' +
  'bad4a3d4a4bca2cb2a3b5cb3acdca2dc3a3f2a8fd4f2ad6a3cb2aca3cac3a3fa14iaf2a8ca4ca3baga3c3a4fd3a2cbca2c4bc2a8fa9c5a2c' +
  'a2ba9f2d4a4ca8ca3c5ba4ca2c2bcacaf2acacfad3c2abg2bca3c10bc9a4ca3ca3b3cb2caif4ad4acb6aba2ca4ca9cad5c2d4a3b2cac2a4b' +
  '6cb2adcda2cabca5ca3da3fad3ad6af2a2cbc3a3c3a5fa7ca3i3a4c2a7c3acac4a5c2daf3ad3acb2c6aca6c2a15c3a4cea10d3a10fa2ca2c' +
  '7a4c9a2fcbcaf2ad3cacbabca3c8bc3b2ac6a2c2a2gca3bc4b2ca3fad4acb3cb3ca22d2a2c2d3a4baca7b8a3c2ac2b2a2ca4c2a5fd4ad3a6' +
  'cacbca2ia2ca6faf3a2fc2a2i2a13c2a5c2a3fc2ad3afafad3a8fa2ca6c3a3ca3c2aca2c4a4ba2i2a4ca2d4faf2a6c3a3c7ac2bcb2c2a6c2' +
  'af2a6cba2faca2c15bc6a2ca2cga3ca2c3b2c2afcd3acbcbc2bcaba22cdca3d4a3c4a4cb8cacbc2a2c2bca3f2a10d3ada3ca2c2a4i4a2ba3' +
  'fa4fbfafa2c2ac3a5ca2c2acbc2a2cac4a2c2d4a2ca2d3a5caca10c2a4c4b2a5c2a7ei3ac2b2a2d3af3a4caca3c2aca2cac5b3ca7c2a5ca3' +
  'cbca3ca3c4ab2a3cbc13acba4cacb3c3a2d3cab5c3ababa20dcda4d4a2cb2c3acb10ab2cacac2bcafbga8bcad4ac2b2a2ca3cai4a2ca4ea4' +
  'gbac2a2ca9cbc3a2c9bcafcad2gd2aca2d3af2a7b2a3ba3ca2cdc5a5c2a3c2a3ba2c4b2a2d4f4a3c3fa3ca3c2ac5bcbd2a6c2a6ca2c3a3c5' +
  'ac2a8ca2c3acac5a7c7a2d4acb9acb2a22d3acd3ac2b3c4b11cbc3ac4a2bge2a4cb2ca2d4a3bc2a5ciaia2c2a6ca2bf2acaca3ca5baca6ca' +
  'c2a2cab2afa3dgda4fd3af2a3ia3b2a2b2ca2cac9a4cb2a2cbcabcbc2a3ca4d3a6c2aha5c4dcacacaca2da6c2a5c3a2c4a2cac2ac2a8c3ac' +
  '3a2c3b2ca2ca3c5bc2acd3abacbcb6c2ac2a7ca13d2a3d4cb4c3dc2b4cb5c5ac4a2cgea5cab2ad4acabaca5ca2f3aca7c2a9c6a2c2a6ciac' +
  'a4c2aefa2dadcba3d3afa9c2a2cbc2a2b2c2bc6bfb2cbc3bc4a7f3d4a2b2c2a8c3ac2a5dcada2d3ca4hac4adc4aba2cbc6a3cac3a4fac3b3' +
  'a6c2a2c4ad4abac2b12ca5bc4a2ca7d3a2d4cb4cb2ca3b9acbc2ac3a6fa4c2b2a2d3a12cafababc2a3c3a11c2ac2a2cba6cbgaba3b2cef3a' +
  'c2a5d3a6da2fac2a2c4a2b3cab2cbacb3afca2ca3ba4ha4f2ad3a12fa3c3a2c5aca2ca2c2a7c2badacb2ca2c2bc5a3c2acabc3a2c8a5c2ba' +
  'c3ad4ac3b16a2c8a2ca6d5cd3cb2cb3cbcac6b8cacbdcacaca5ca2c2afd4a8fa2bcga2bc4a5c3ac3a4c2a6ca6cbc2a4cda11f2d4a3ca5cac' +
  'a2c3a3cb2c2b3a2cb2ac2aca5ca9fcad3a4ca2ha6cfac2a2cac2a4cbac3a6c2bcd2' },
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
