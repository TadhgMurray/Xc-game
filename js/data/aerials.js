// Mt. SAC from above: the ground round the course as a grid of cells about 2.7 m across, each one
// kind of ground (classified from the land under the HS course map of 10/08/24, its red overlay,
// labels and route taken out): dry hill grass, lawn, trees, asphalt, roof, concrete, water,
// track, sand. Rows run north to south; T places cell (i, j) in the course's map units.

/**
 * @typedef {{ w: number, h: number, T: number[], rle: string, buildings: number[][] }} Aerial
 * buildings: [height (m), then the footprint's corners x, y in map units]
 */

/** the kinds of ground, in the order the letters a, b, c ... name them */
export const GROUND = ['dry', 'lawn', 'tree', 'asphalt', 'roof', 'concrete', 'water', 'track', 'sand'];

/** @type {Record<string, Aerial>} */
export const AERIALS = {
  mtsac: { buildings: [
      [15, 16.81, 7.35, 20.57, 17.8, 3.92, 23.71, 0.15, 13.26], // Gateway Parking Structure
      [12, 32.64, 17.85, 37.72, 14.63, 44.88, 14.54, 44.68, 25.95, 41.15, 32.31, 39.75, 32.83], // Champions Parking Structure
      [12, 31.64, -3.94, 40.41, -5.06, 41.86, 3.57, 33.62, 4.7], // the gym, its west hall
      [12, 40.2, -5.16, 52.49, -5.72, 52.57, 1.91, 41.88, 2.45], // the gym, its east hall
      [10, 2.24, -20.78, 6.3, -20.83, 8.09, -13.11, 4.24, -12.86], // campus, north-west
      [9, 2.89, -9.18, 7.49, -9.54, 9.52, -3.66, 4.59, -2.88], // campus
      [8, 2.01, -1.83, 7.79, -2.21, 8.77, 2.46, 1.92, 3.26], // campus
      [5, 69.34, -4.08, 68.78, -7.24, 71.47, -7.76, 72.04, -4.6], // by the stadium's north gate
      [6, 78.95, 36.97, 78.54, 43.82, 75.34, 43.74, 75.75, 36.89], // building 4, by the field
      [8, 27.33, 37.63, 21.65, 28.41, 26.48, 25.61, 32.16, 34.83], // the farm's buildings
      [5, 33.95, 43.6, 32.18, 44.86, 31.14, 43.51, 32.91, 42.25],
      [8, 39.33, 59.5, 31.98, 47.51, 36.0, 45.21, 43.33, 57.19],
      [9, 36.23, 66.55, 45.25, 60.79, 49.22, 66.61, 40.2, 72.35],
      [5, 50.49, 70.66, 48.66, 72.1, 47.44, 70.68, 49.27, 69.23],
      [5, 47.19, 71.97, 45.9, 73.56, 44.5, 72.55, 45.79, 70.95],
      [5, 8.13, 31.0, 8.52, 34.58, 6.49, 34.84, 6.1, 31.25]], // by the lawns, west
    w: 240, h: 318, T: [0.41985, -0.00527, -0.00714, 0.40748, 2.01358, -20.36823],
    rle:
  'f2e9f2d3b3aefd124badeda6i2fif21a58f2e9f2d4b3ed3ad121a2deda6i7f2i6f10a58e11f3d4b2ed3ad121b2aeda6i6f3i2f14a58e12f2' +
  'd10ad121b2af2a6i7f2i2f14a58e12f3d9ad121b2ae2a6i7f2i3f13a58e13fe2a3d5ad28c10d83b2ae2a6i7f2if15a58f4e11db4d4ad27c1' +
  '2d82abae2fa5i7f18a58efafe11db4d4ad27c12d82abadefa5i2fi3f19a58e2afe12b4ed3ad27c12d82ab2df2a5f3i3f19a58e3f2e11b4ed' +
  '3ad27c12d82b3d4a3f4i4f18a58e2d2fe11b4ed2a2d27c12d82b4deda3f5i3f18a59ea2fe11b4d3a2d27c12d82b5ea4f6if19a58e2fafe12' +
  'b3d3a2d27c12d82b5efa3f26a60efbe11b4d3a2d27c12d82b5e2fa2f26a59e3bae10b4d3ad28c12d82b5ef2a3f25a59e3afe9b5d3ad28c12' +
  'd82b5d3a4f24a59b4efe3f2e2b6d3ad2ad26c10d83b5d3a4f24a58b3c2bef4d2b6fd3ad2ad119b5d3a4f24a58b2c3bef4edb6fd3ad2ad119' +
  'b5d3a4f24a58b2cb2ce6b2c3b2fd3ad2ad111c3d5b5d3a4fa3f20a58b2cbc2be4b4cb3ed3ad2ad111c3d5ababad2a6f23a58b3c3b8a3fe9d' +
  '99e5de10f3dba4h3a6f22a58b2e15afe8d65a3fe6d45e2h6afa5f2e2f11efef2a58e9a3b4c2bfd6ad46a2d8a6fe5fd57f14e15a58b4cbc8b' +
  'c3bed3ad2ad51a7f5d63f12e17a58b3c2bc6bc6ed3ad10e2d27b2d10a8d70f11e18a58b2c8b3c6ed3ad3a2ea4e2d27b2d6a7d23af4d35f2d' +
  'f4d5f11e18a58b3cbc5bc8ed3ad3a2ea4e2d31a6e3d17a9f2d49f12e17a59b5c5bf2a2c2aed3ad3a2ea4e2d20a2d6a6e3d15a12d10fdf3e2' +
  'db2d2a2e4d25f3e26a58febc2bc4f4ea4ed4ad2a2ea4fed16b3d7a5e2d14a12d2a2d6a2dafb2ab3a2b2dab2aeb2d2b2d2b2d17f11e18a58e' +
  '3db4f6e2a4d7a2ea4efd16b2d6ba4d15a8d5bad2b2a2b2a2b2a2b2a2b3a2c2a2b2a2b2a2b2ab7d14f11e17a58d5f12a3d8aea5fd9ab4d7a2' +
  'b2e2d12a8da2d3bad2b2a2b2a2b2a11c2a25d14f10e17a58d4f14a2d8a2eaf3aed8ab3d5a5e2d11a7d5b2adb3ada48f4bd4ba8f8e15a58d3' +
  'fef13a2d8a3ef2a2ed5b2d2ad5a4e2d11a9d2b7a54ef2ebad2b18f9e6a58d3e3f12a2d9a8d5b2d5a6ed10a6d4b3ab3a16i2ei3a21i3a2b10' +
  'ef2ebad3a7f6b2fbf5bfbf2b2f3a58ed2fef3df10a2d8a8d3bda2d2a6d4fed6a5d3b2dab2a14i4a3fe3fa20b4i3b10ef2ebad10f9ef6bfbf' +
  '6a58d4f4df10a2d8a8d2b4a6e2d4fefd2a6d5ab2a13i4ai2a4fe5f9d4a7b5i3b9e4b2ad9f8e2f15a58d4fdf2dfef9a2d8a7ba2b3a4e2d9a4' +
  'd2ab2db3a10iaf3a6e28a6b4i4b7efe2b16f4e2f15a58d3e2fd4e3f7a2d8a5efab2a5d11a4d4b3ab2a7fi3a7f4e29f2e2ab6i3b2cb3efefb' +
  '17f4ef15a58d2f2e4d4e4f3efad9a3e2faba4d5fe2f2dfe2d3ab2db3a7i3af2a2f8efe29f2e2a2b6i2abc2b2efefb17f20a58d2b2fe5d4fe' +
  'f2e3a2d8a3fea6d5fed4f2d2a2db3a9i2a4e2f5e36f2a2f2ab4c2a2iac2b2i2b17f13b3f5a58d2abafe5f6e4a2d9a2fa4ed4f4d5ad2ab2a2' +
  'ba6f2a2b2a3f3e12fe28fa7b3c3aiac4i2ab15f14b3f5a58da5f2e5f5e3a2d11fafe2d4f3d6abadab2a6faf2a3e20fe28fa6bab3aca3c4i2' +
  'ab2fb2fb6i4b2f11b4f4a58f2a5e5f2e3f2d3a2fd10f2d15b3a7f3a2e3fe21fe28fa11bcbf2c4i2b2fe3f3bi7b5f8b4f3ba59da2e7f2e3f2' +
  'd3a3fd24a2dab2a5i2f4ae3f2e49fa7e4b3f2c4f5e2i2fi3f3i2b6e5b11a59df4e4f8da6d23ab2a7if6af4e2ae48fa7e3b3f4a2f7i3e7b8e' +
  '5b11a58f5e9f5a6fd19b3a8i4f5ae6ae48fa6beb6a2i3f3i3f2e10b6e6f4b7a58f4e10fdf2a6fed17ab4a6i4e4fe9afe47a3e3b9f2i7e16b' +
  '3e8b4fb5a58f3e11fd2fda5fed16ab2a7i4e17fe47a3be2b6e4i6be18b2e2f2b3fb3f2b5a58f2e11fef3d2a5d17aba5i5e9a2b3e5fe47a2b' +
  '2e2b2e5f2i3e4be17b5f6b4fb5a58fdfe8f7da5d18a5i5e6a3b4afe6afe46f2b2e2bfe3f5e6be13b19fb5a58d3e7f7da5d18fa3f2i3a2e5a' +
  '4be5fe5a2e46f3bfefe2fif2e9b2ef4e4b2eb19fb5a58d3fe5f3bf3da4d20f2i2f3ia3e10bg6e4a2e49f2e4ife12befe7b21f2b2fb2a58ed' +
  '2f2e3f2db2f2a5d20fi2ba2fa2c2ae9g8e4a2e40a4be4b2e2f2e14bc2e3b29fb2a58ed4f4d2f2a5d22f2ba2fa2c2be10g9e4afe38fafab8e' +
  'fie15cb4ab29f3a58d5f3d2f2a5d25f2ifa2b3e10g9e4afe38f4eb2eb3feife17b3ab32a58d6fbf3a4ed25f2ifefb4e10g9e4fae24a9f5af' +
  '2e7f4e8be9cb35a58d7bf2a4ed25f3ef2efb4e9g10e3fae20a3h4a11fe8fefe6b5e9c2b34a58d3b2d4a4d18f2d6f3e7b3e9g10e3fae20f4a' +
  '10e2f3e7f2efe6b6e7bcb32ab2a58d3abd2a5d11b4e3df2ed4f2ad2e5b4e9g10e4afe19a13e3f2ab2ae5fe9b4e7b35ab2a61da6d12b3a2e3' +
  'i2e2f3aiad5e3b5e9g10e3afe16a4b2ab5a2f2ef3ifabaef2ef4e8b2ef2e5b13ab22f2a61da5d11b4a2e4b3f3aiad6e2b6e9g10e3a2e16fi' +
  'ab10i5f2i2fi5f2ef2e11f3ec2bc3b11a2eb20a67d10ab3a4e5b2fa2iad8eb6e9g10e4ae14f3ia4i6f2ib7fi3fe4fe15c3bc3b11a2eb20ea' +
  '64d11ab4a3e2ab2ef3a2f3d7f2b5e9g10e4afe11if2e2fb4ae2fif5b7fif2e19f2c6b11a2eb18a2ea63d11b5a2e2fb2aef4af4d8fb6e8g10' +
  'e4f2ef2e4f2ei2be3fb5e3fb11f2b2e19febfc4b10h6bhb15a2ba61d12b3a3e3fb2af5d2f5d8b6e9g9e5fe4f3i4b3e2b2c2b2e3b12e2b2e2' +
  'bef2e13febc4b8h13b13a2ba60d12b3a3e4abf5d5f4d8bfb4e9g9e11af2ib4f2e2b4ae3b16e2bef2b4e8fe2bc2b6c3h16b13a60d12cb2a3e' +
  '2b2af6d8fed9fb4e9g10e10af3a4e4a2bae3ab12a2be3fef2b3e9fe2bcb4i2c3h19b12a58d11b2ca4e2abaf5d11ed7a3b4e10g9e12fa5e11' +
  'ab9a2bf3e3fi3c2be4b2e5cbcb2h2i3h22b11a58d10b3a3e3a3f5d13ed6ab7e9g9e12a6ed3e7ab4a2f4i2e2f4i4c2be11cb3h29b12a7ba5b' +
  '2a9f32d9bc2a3e4f6d15ed4ed2b4ab2e9g10e11a5fd8e2di5f4ifi3efe2fi4c2e13b3h30b10a7b2a5b3a3b2a7f28d8b2a4e3f6d7cd10ed3e' +
  'fdb4a2be10g8be10a5f2d11i7f2if6e2fi2a2fe14ba2h30b10ea3b7a2b11a7f15ifi3f6d5b2a6e3f6d7c3d9e2d2fed2b3a3e9bg7b2e10a5f' +
  '2d12i2f16a4fbe15h15b6h11b8e4ab8a2b10a8f12i7f7d3b3a4e3f6d7c6d9ed3efdb2a4e9bg5e8a12d5ab2d5iefa19fb2e10b2e2fh12b10h' +
  '9b8e4ab7a3b10a9f11i7f6d3ba6e3f5d8c8d9ed2fed2b8fe5g5e5ge2a13d4ab4d4iea6h2a4h3a6be11b3f4h9b12h8b9e2a2b7a2b10a12f3i' +
  '2f4i8f4ad2b2a5e2f5d9c9d9efd2f2d2b8fe5g3e3g4a15d4b5d5ea2f3a16b2e13f2i2h8b14h8b8e2a2b5ab11a17f6i3fi2fi2fa4b2a4fef6' +
  'd10c10d9fd3f2d2b9e3g12a13d5b5d4fe2fb3f4b3af2b3fa2b2e10b2e4ih7b15h9b4e5b7a2b5a3ba19f5i3f3i4a3b3a3fef5d13c9d13f2d2' +
  'b9e3g12a12d7b3d5fef2b3f4b3af2b3fa2e12be6h7b16h9b6e2b7ab5a4ba24fi4a13f7d14c8d16fd2b8e4g11a11d3ad12e2f2b3f4b3af2b3' +
  'fa2b2e17h6b17h10b5e2a2b5ab5a3b5a22i2a2ia11f6d17c6d8ad7fd3b8e4g11a10ed2a2d12e2f2b3f4b3af2b3a3e12b2e4h7b17h10b4e4b' +
  '6ab6a2b5a35f7d19c5d9a2d8fd2b7ae3g11a9ed3ad13ae2b4f3b4af2b3a4e11b2e4h7b17h10b4e4b6ab4a6b2a6b2a27f6d22cd9a2da2d7fe' +
  'd3b7af2g11a9d7a3d8ae2fb3f3b4af2b3fa2be17h7b17ah9b4e4c3bcbab4a13b3a27f5d31a3d2a2d8e2d2b2f2b3af2g11fa7ed5a6d6a2ef2' +
  'b3fa2b4af2b3fa2b2e16h7b17ah9b4e4c6ab4a13b4a26dfd32a4d18b6af2g11fa6ed5a7d7fe2f2bf2a3b3afab3fa2b2e5b6e5h7b17h9b5e4' +
  'c6ab5a11b5a26fd31a5d5f2d13b6e2g11fa5ed4a10d6fea2f3a11f2a3be8be6f2h7b17h9b5e4c6abcb3a5ba6b4a26f2d29a4dad4efd14b6e' +
  '2g11ea4ed2e2a3ba6d7fea15h4adbe11be5h7b17h9b5e4c6bc2b4a4ba8b2a26f3d26a6d4e2fdfd4e3d6b6f2g11efa2ed2efa3b2a4d9e2a19' +
  'd2e12b2e4h7b17h9eb5e3c10b4ab3a8b2a26f3d26a4d4fefd2f3de6d6b3a3b4gfe7af2d2f2ab6ad11e2a19d3e11b2e2f2h7b17h8e4b2e4c1' +
  '0b4a2ba9b3a25f4d22a2ha3d4fefd2f4e6d8ba3fb4a2f2e4aed2efdab5ad13e2a5h14a2e12be5h7b17h8e10c9b5a2b2a9ba26f3d21a4had1' +
  '1fdfe6d11a2fe4ae7fdfe2da2b5cad12e2afd2a5f2a4f2a4be11be5h7b17h8e5be4c9b4a3b2a36f2d20a7d3f2d8fe6d13af2e10fdf3a2b6c' +
  '3d12e2f2b3a3b3fa2b4a3be11be5h7b17h8e5be4c9b6a2b2a3b3a30efd19a3dad4fd9e6d14a3fe9dfefda2cb4c5d12e2f2b3a3b3fa2b4a3b' +
  'e11be5h7b17h7i4e7c10b7aba2b4a5b5a19fe2fd15a4dad4f3d8fe5d7a2dad4a3f3e5d2e2fdca2cabc8d11e2fb4a3b3fa2b4a4e11be5h7b1' +
  '7h7i4e7c10b8a2b5a5b5a19b2ef2d12a6d4f4d8fe4fd5a8d4a6e2d2fe2a2c2a3dc10d10e2ab4f2ab4a2b4a4e11be5h7b17h7f2e9c10b8a2b' +
  '4a6b5a19b3f3d9a4d2ad4e2fd10e4fd4a11d3a2d2a2fdfe2fa6d3c10bd9e2ab4fa2b4a2b4a2d2e15f2h7b17h7f2e4be4c11bc3b3a3b5a5b4' +
  'a19b3f3d7a6d6fefd11e2f3d2a13d10f3a6d6c9bd9e2ab4fa2b4a2b4a4e11be5h7b17h8fe4be4c15b3a3b5a5b5a18cb3f2ed5a6d6fefd7b2' +
  'd4f3da16d9f2aba4d7c9bd8ae2a2b3a3b4a2b4a4e11be5h4a3b17h8e5be4c10b2c3a2ba13b5a18b5fefdad2a5d4f2d2fd7ab2d3f3a18d9ab' +
  '3a2d10c7a2d8ae2a2b3a3b3a4b3fa3e11be5h4a2hb17ah6f2e4be4c10b2c3b4a13c2b2a18b5f2efa2da3d4fe2d9a3e2f2d3a18ead7a2b2a3' +
  'd10ac4a4d9e2a16f2a2bce17h7b17ah6f4e2be4c15b4a12bc3ba18bcb4fefa5d4fe2fd6a2db2e2fe2da21ed5a10d10acd14fe2a20bce11be' +
  '5h7b17ah6f4e2be4c15b3a13b2c2a19c5b2f3a2d4fe3fd7b2ade2fefa25d2a8ea3d7fd18fefa20f2e10b3ed3a2h5b17h7f3e3be4c14b4a13' +
  'b3ca19dc4b2af3d3f2efed10bfe2f2a36fea4d5fd6fd12fefa20fe12b2d4a3h4b17h7f4e2be4c12a2b4a2ba10b2a21d2c2b4af2d2fe3fd7a' +
  '2df4efa37hfe3a2d11fd2f2d8fefa5h12a3e15d4a4h3b17h7f4e2be4c13ab7a33e2d2cb4f4e2fd8a3e2f2ea40h2ead16fd7a2ia10f3a11e1' +
  '2d5a3dah2b17h8f3e2be4c14b7a4b3a27de2dcb4afe2fd7f2a3ef2a43i2ad15fd7a4i2a8b3fa2b4a2f2e10b2d5a2d2ah2b17h8fe4be4c6bc' +
  '6a3b5a4b3a26bd2f2d2b3ae2fd7a2f2d3fa46cad14fd6a5ia5ba3b4a2b3d2afbe10b2d5ad4ahb17ah7e5be4c6bc4a5b4a5b3a26b2d2f2d2b' +
  '3ad7a4fd3a48c2ad21a3i2a3b3a2fb3fa2b4a2fbe11bd6a6b17ah7e5be4c6bc4a5b4a27b5a2b5f2d2a2d7a3f2d3a49c3d22ai3a3ba4fb3fa' +
  '2b4a2fbe11bd7a3h2b17h8e10c6bc5a3b5a26b6a2b7d10a2b2d4a51cd18a3d2a2i3a2ba4fb3fa2b4a2fbe10b2ed6a2h3b17ah8e4be4c6bc6' +
  'a2b6a25b8a2b5d9b4d4a52d2adfd13a9ia2b4a2fb3fa2b4a2fbe10b2ed4adah4b17ah8e4be4c6bc5a3b3ab3a24b8a3b4d7b6d3a57fd10a15' +
  'b4a2fb3fa2b4a2fe8b5edea4h5b17ah8e4be4c6bc5a2b3ab4a19b2a3b8a4b4d5b5ad3a56c2afd8a12ia3b3a4b3fa2b3a4e8b5e3h9b17ah7f' +
  '2e3be4c6bcac3a2bab2ab2a19b4ab5cb3ia4b3d5b5ad3a56c3fd7a12if2a22e11b2e3h9b17h7f3e3be4c6b3a2ca4b3a20b12c3a3fab6d5bd' +
  '4a58c3d7a10da2e2a6h3a3h4a4d2be10be4h9b17h7f3e3be3bc6b4a3b2ab3a11b3a7b7c2b2c3b2a2fab6d9a13ca45c3fda14d3f2a12d2a5d' +
  '2b2e10b2e3h9b17h7f3e3be3bc5b2a3b2abababa12b4a12c3bc2b4a2f2ab5d9a12c5a42c3fd2a12d7a5bd6b3f2e3be11b2e3h9b17h6i2e5b' +
  'e3bc5b2a3b6aba12b5a11c2b3cb5a2fa2b4a2fd5a11c8a20e2a20c2a11da2d8b22e2fde6b2e3fh8b17h6i2f2e3be3ac3b4a2b7a11b8a11ca' +
  'b3cb6iafab6f2d4a11c8a16e7a19c3a3d2a3dad11b2e6b2f6b6f3daf2e4be3fh8b17h6f4e3be3ac2b16a7b10a13c6b4aia3b7d4a9c10a15e' +
  '9a19c3ad3a3d13b12f3b6e3f3a2fe2be4fh9b16h8e9fb9a2b7a7b3a3b2a15c2a2c2b5a2f2ab6ed3a9c10a13e12a19c2ad4ad14b10c3f2b6c' +
  'e3fa4eb2eh2fh10b15h9i2e7fb9a3b6a7b3a26b6iaf2ab5ed3a9c10a12e13a19c3d18b12c4b6ce2f2a4i4h14b14h9i2e3be4b7a4b4a39b6a' +
  'iafab5ed3a9c10a12e14a19c2ad16b14c3b7ef2a5h19b12h10f2bebc2e3b7a4b2a41b7aiafab4ed2a10c8a14e15a18c3ad15b18cbf2b2e2f' +
  'a3fa7h14b10h11febeb4eb7a5b3a40b8a2fa2b4d2a9c8a15e15a19c2adf2d11b19cbf3ebea4f4af2ah16b6h12be2b23a39b9a2fa2b2d3a9c' +
  '5aca17e15a19c2ad13b19cbf4b2a3e2b6a2h30b10ed2b8a2b9a12b3a21b9a2f3abd3a9c4a20e15a21d14b19cbf3a2ba2f4a2b4a3h6f2e4h8' +
  'e5hb8cbe3d2b8a4b7a10b6a20b10aif2ad5a8c6a20e14a19d14b20c2f2a2f2b2fa2fa2b4a4ha3f3e17b7c4b3d2b8a4b7a10b7a19b11iad7a' +
  '11c3a20e14a21cd11b20cb2efaf2b2fa4f2b3a4ha2b2fe17b8c3b14a4b6a11b7a19b11iad2f2d3a13c2a20e13a20c3fd7f2b20cbebf2bf4a' +
  '4f2b3a3b6fe16b7c5b15a3b3a12b9a19b10aiadf3d3a13c2a21e13a20c3fd7b21cfe2b2f4da4b5ab8fe5a2e7b6d2c9b4c2b7a2b3a12b4ab4' +
  'a19b9aiabd2afd3a36e14a19c3d7b23fe3f2a3fd2bab15a4d2b5ed2bc2b2cd2c6bc3b3c4b7aba18b4a19b7ai2ab3d2a2d2a37e14a19c2bd4' +
  'b25fe2a6fd2b2ab15a5b5a3bc2b2cd2c5b3c2b3c4b9a18b3a20b6aia2b3dfea2d2a36e16a18c3b28a8d2f3e3b16a4b5a2b7d3b2c3b2c9b10' +
  'a16b2a22b5i2ad2b2dfe2aed3a37e7ae6a19c3b27a6d2f5e4b33d5c13b6a2b2a41b4ia2db2d2a2e3ad3a37e3a5eae4a20c2b23a3c2ac2adf' +
  '10eb33d6c13b5a2b2a41b2aiadb3da4ded5a44e2ae4a20c3b20a5c5af9e4b32d6c12b5a47i2adb3dea4d7a45e7a20c2b20a3c5f13e4b24ib' +
  '6d3b2c3b2c8b5a46f2ab4d2e2d10a5c2a40e2a24c2b15a2ba3c5f9bf5e3b23i3b5d2b4cb7c7a33b2a14b5da2fe2d9a5c2a66c3b14a4ca3cf' +
  '9b4f5e2b23i3b5d2b12c9b4a27b3a12b4d2a4fd10a5c2a67c2afb12a2c4a2f9b6f4e2b22i4b4d3b4c4b4c9b5a19b2a5b2a15d3a5d11a6ca6' +
  '7c3af2b7a5ca2cf9b9f5b21i5b4d3b3c6b3c6ba4b2a19b4a4bc2a12iad2a4d13a75c2b10a4c2a2f8b11f6b20i5b4d11c7b2cba2b5a19b2ac' +
  'a3c2a2b2a5b2a8d15a76c2b7a4ca2cf8b14f4b21i5b4d11c7b4a4b5a15c10a3ba6b3a6d16a41ea34cab7ac3a2f9b16f4b22i2b4d13b4c2b2' +
  'c2a4b6a14c10a10b3a6d16a41ea35bef2ba2c5f9b18f5b27d10e7bc7a2b7a3b2a8cb2c7a11ba8d15a76h2e2fabc5f8b21f5b26d10e7bc9b7' +
  'acb4a7b4c8a19d10ed3a77h2ec6f9b23f4b26d10e7bc2b3a4b7cb6a4cb6c2b2c2a14b4a2d10ed3a77h2ac4f9b26f4b25d9fe7b8a2b14c5b1' +
  '0aca13b6a2d13a79c2a2f8b28f5b24d9bfe6b8a2b14c5b2c4b4a9b2a4b7ad13a81f8b31f5b24d6b4fe5b15acb7ac4b3c4b3ab3a4b4a3b8ad' +
  '12a79f9b33f4b24d6b5e5b3c5b7acb7ac3b5c6b4a3b6a2b9a2d10a80f6b36f4b23d6b5e5b20c8b5c5b4a6b3a3b9a2fd8a77c3a2f4b37f5b2' +
  '2d6b5e5b20c7ab2c7b4a13b10af2d7a78ca3f4b38f4b22d7b3e6b19c7ab2c7b3c2a13b10afafd6a83f4b38f4b21d8e8b13cb6aca3cb3c6b4' +
  'c2a6b2a5b11a2f3d4a84f4b38f4b20d8e8b14c3b4a4c2b3c5b4a8b2a5b11a2f2e2d3a84f4b38f5b19d8e8b10cb9a5c3b3c3b4a8b4a4b11a5' +
  'ed3a53e6a26f4b38f5b18d8e8b2c9b8a6c3b3ab5a9b3a5b12a4fd2a54e7a25f5b38f4b18d8e8b4a6cb10a5b4ab4ca10b2a6b12ab3fd2a54e' +
  '7a26f4b39f4b18d7e8b3ab2a5b11a3b3c3acb2ac2a8b2a6b12ab3d3a55e3a30f4b38f5b17d7e2d4a2cb2a12c2b5a3b3aca2c2ba2ca16b12a' +
  'b2f2d2a56ea31f4b39f4b17d7ed3a4c2b3a11cb5a8b3ca20b11ab3ed3a89f4b39f4b16d6bd3ac4ac2a14b5a8b2a22b11ab3ed2a84d2a4df4' +
  'b38f5b15d5b2d3c6a4ca3b2a5cab4a32b11ab3ed2a83d4a2d2f4b39f5b14d5c2d2a2ca2c2a4ca4bab2ac8a11ba19b11ab2ed3a83d4ad4f4b' +
  '39f4b13a4d2c3a3ca2cb3a7c2b5c4b2a11ba19b10a2b2ed2a63e5a18d7bf4b39f4b12a4c2bc8b4a2c2a2bc2b5ac2b4a9b3a18b10ab3d3a62' +
  'e6a19d6bf4b39f5b11a2b3cbc8b5ac2ab6c2bac2b4a9b3a18b9a2b2d3a62e9a16d3ad3b2f4b37f6b11ab7c8b5c2b4c2b4acab4a9b2a19b8a' +
  '2b3d3a8h3a52e9a14d4a2dacb2f4b34f8b11ab7c8b5cb5c2b5a2b3a31b7a2b3d3a8h4a51e11a13dad2a5cbf4b33f7b21c6a2bc2b2cb4c2b6' +
  'a36b6a2b3d4a9h3a52e10a13dad2a5cb2f4b31f7b21c5a4bc4b4c3b5ca36b5a4bfd3a11ha53e3h2e6a13d3a6cbf5b28f8b8c2b12c3aba2c2' +
  'bc4b4c2b5aca36b3a3ba2fd3a66e2h4e6a13d2a7cbf4b27f7b10c3b11ca2b3a2c5b6cab4a36i2b2a3baed4a67eh5e6a14da7cb2f4b24f8b1' +
  '3c2b9a3b7c4b2c3bc2acba38ia3b2aed4a69eh5e6a22cbf4b23f7b24a4cb8c7bc6a40b4d5a19ha50e2h3e7a22c2bf4b20f8b21c2a6c2b7c7' +
  'baca43b4d4a21ha51e2he9a22cb2f4b18f7b8c2b10c3ba2b2c6bcb4c6b3a44b3d3a75e4h2e7a21c2bf4b16f8b4a2bc4b9c2a4b4c8b3c6ab2' +
  'a44ed4a78eh4e6a22cb2f4b14f7b4a4c3b7c5b2ab6c3b2c3b2c6a48d4a79e2h4e6a22cb2f4b12f7b6ab2c2b7c4ab10c2b3c8a51d3a81e2h3' +
  'e6a22c2bf4b10f8b18c3a3b10c3b3c6a52da83e2h4e6a25f4b8f7b7ab11c3a3cb5c2b4c2bc3b2c2b3a135e2h2e8a25f4b5f8b7a2b11c3ac2' +
  'b2c6b4c6b3cb2a51fa84e2h3e6a26f4b4f7b7a3b8c10b2c9bc6b3c2a138e2h3e7a25f4bf8b3a2ba4b9c5bc7b2c13b2c3a138e3h2e7a25f11' +
  'b4a4dad2b9a2ca2b2c5b4c15a141e12a25f9b5a4d4b7c4a3b2c2b3cb2c13bca143e12a25f7b6adad5b8c3b3a2b5c6b3cac3b3c4a140e12a2' +
  '5f5b6a3d7b9c2b4ab6c6b2a3b6ca142e13a25f3b6adad8b10cb11c6b2a3b2c2b2a8b2a66c2a66e12a26f2c3badad10b4c2a2b2c4a2b2c2b2' +
  'c5b3a2b2a2c3a77ca70e3ae4a26fb2c2a2d12b4c3ab2c4a2c12b2a2b3c6a145e5ae3a27d3bad13b6cb5c14ac2b2a2bc7a145e4a29c2d3fb2' +
  'd13b10cbc13a2c3ba2bac2a3b2a145e2a30c2d2f2bd14b9c4b3c2ab2c3a2c4a11b2a66c4ac2a103f2b2fb2d14b7c6b4a2b3c7b2a10b2a66c' +
  '4a2ca102f3b6d13b6c7b4c12b2a10b2a66c5a103b10d13a2b4c7b4c11ab3a79c4a102b6d18ab5c7b3c2b3c5a2b3a79c3a104bd21b9c9b4ac' +
  '3a4b5a76c4a103d22b10c8b4cac2a5b4a72c2ac4a105d9bd10b12c3b4cb3ca11ba72c7a105da3d4b2d10ab11c2b5c5a70ba14c3a88e3a22d' +
  '15ab6c2b4cb5c5a82c2ac2a87e7a20d16b12cb5c3b2a9b2a159e11a18d18b18c3b3a6b4a56b2a100e13a17d18b12c3b4c2b3a7b3a55b4a97' +
  'e16a16d18b10cb2c2b4c5b5a2b3a55b4a95e18a17da3d13b6c5b8c3bcb5a62ba94e20a22d13b5c5b9c2b3a2b2a156e21a22d13b5c5bcb2cb' +
  '4a2b4a2b2a122c2a3ca25e24a19d14b6a2c2b2c4b4a2b3a78c2a51c2a24e25a19d3ad8b8a2c4b3ca76b2a9c2a51ca25e26a18d2a2d6b11c5' +
  'b3a76b3a10ca52ca22e29a19d7b11c3b3c3a76b3a63c2a22e22a2e3a20d6b5a10b4c2a73ba3b2a64c2a21e24a23d5ba2ba8bca2b4c2a73b2' +
  'a2c2a64c2a23e22a39b2c2b4c3a73b2a68ca24e20a39b3c8b2a8ba26ba107ca26e17a31c2a2b8c7b5a5b3a24b2a42ba90e16a31c4b10c6b7' +
  'a5ba24b3a41cba92e11a34c4b3c14b7a30b2a38c4ba94e5ae3a14e2a5h2a14c15ac6b3a30b2a38bc3ba95e2a18e4a6ha30c5a34b2a38bc4a' +
  '95ea18e6a5ha14i9fi7c4a74c5d2a112e7a20i4a3f3i6c2a75c2bc3d2a107e2a4e2a20b4ai3a3f2i8a60b6a3c2b4c2bc4d3a104e4a26b4ai' +
  'f2a4i3f2ia64ca7c13d4a103e4a25b5a2f2a5i3fia64c4a5b2c10d5a101e5a19ca3c3b4ai2fa2iai10a68c3bc7b2d5a102e3a19c3ac4b3a2' +
  'i17a66c12b3d6a59c3a61c9b2a2i17a65c12b4d7a58c2a62c2a2c7a2i16a34b2a28b4a2c4b7cd8a57c4a60cb2ac5a3i19a32b2a26cb5ac5b' +
  '7cd9a57c3a59c2b4c4b2a2i17a4b3a26b2a25cb7c5b3c2b2cd9a119c2b5c3b3ai19a2b4a8ba43cb7c7b5cd10a118c2b4c4b2ai17a4b5a7b3' +
  'a43b8c6b6d11a111c2a4c10i20a5b4a7b4a42cb3cbc8bc4bd12a110c2a4c10i21a5b2a9b5a6b2a20b3a9c14b2c4d13a109c3a2c11i21a5b2' +
  'a8c2b7a3b4a18b3a8c14b2c5d13a114c11i21a17b7a2b7a18ba9c12b3c5d14a112c12i22a16b6a3b3ab4a17ba9c7ac12d15a111c12i23a14' +
  'b6c2a2b2a2b2a31ca5c11bd16a64c4a42c12i25a9b2ab3cb2c2ab2c2ab2a31ca3ca3c10d17a64c3a42c10a2i26a11bc3b2c2a2ba2b2a35c2' +
  'a2c7b2c2d17a109c3b3c6i30a8b5acab2cb2a31ca2c13b3cd18a108c3b4c5i31a10b3a3cbca32c4a5c7b4d19a107c3b5c4i31a11b2a4ba31' +
  'c2a2c2a3cac7b4d20a106c5b3c2b3i31a11ca36c2ac2a3bcac6b5d20a107cbc3b7i32a11ca34c2ac2a3b2c6b7d21a100c3a3cbc2b7ci32a1' +
  '1ba2b2a28c6a5b2c5b7d22a102ca2c4b5c3i33a9b6a28c4a7c5b9d23a105c3b5c3i34a8b5a31c3a2ca3c4b10d24a105cb2c3bc4i23a5i7a9' +
  'c2a33ca2c8b10d25a104c5bc5i15a6ia6i7a9ca34b2ac2b3c3b10d25a104c5b3c3i15a6ia6i7a43cb3c2b3c3b10d26a99c2a3c5b3c3i15a3' +
  'i7ai7a14ca28c2b3c3b2c3b10d27a93c7a3c5b3c3i15ai16a15ca28c4bc3b2c3b10d28a96c4a2c5b3c3ai29a17ca27b3c5b2c3b8a3d29a97' +
  'c2a3c3b5ca2i13a3i4a4i4a43ba2b6c6b7a5d30a101c2b7c2ai13a3i3a3i3a45b12c3b4a8d32a100cb7ca2i13a9i2a43bab18a10d34a98c2' +
  'b6c3ai11a2ia52b17a13d34a98c3b3c4a2i18a47bab13a16d35a92c3a3c11i10a2i5a43b2a2b14a18d35a91c4a3c11i2a2i6a51b14a21d36' +
  'a92c3a2cb2c4b5a2ba59b9a24d36a93c2a2b4c2b10ab3a54b7a26d37a92c2a2b5cb28ab4a20b2a2b2a5b2ab5a29d39a90c2a2c4b3c2b3cb2' +
  '8a17b4a2ba5b3ab2a31d40a89c2a2bc3b3c6b28a3ba11bab4a6b5a34d40a88c2a3b2c3b2c6b32c2ba6b4a2b2a5b3a37d41a92b2c12b33a2c' +
  'a4b4a2ca4b3a39d41a92c8bc5b2a2b25c2b3c2b3a2b2c4a46d42a90c8b3c2b3a3bab22c4b2a4ba3c6a46d41a87ca2c7b5cb2a2b2a2bab19c' +
  '4a9cac4a49d41a54c2a30ca2c7b5cb2cab2c3acb17cb2c2a5c3ac3a52d41a54c2a29c2ac10b2c2bc3bc4acac2b12a2b4ca5c5a55d41a87c1' +
  '0b3c4b2c3a4c4b11ab4c2aca2c2a58d41a87c9b4c4b2c3b3c10a3b3a3b3caca63d41a86c9b5c7b5c4ac4a6c2ab3ca65d41a86bc8b5c7b5c4' +
  'ac3b4a3c3b2a67d41a86bc8b5c10b2c9b4c5a70d41a85c9b2cbc22b4ca74d41a84c22bc16a77d40a84c22b2c13a79d40a83c23bc11a83d39' +
  'a83c19b2c12a84d40a83c18b3c9a85d43a82c19b2c6a86d45a82c19b3c3a86d47a82c3bc15bc2a89d47a82c2b2c16a91d47a82c2b2c5bc7a' +
  '94d47a81bcb2c2b6c3a97d47a81bcbc5b4ca99d47a81c9ba102d47a81c8a104d47a79c7a107d47a78cac3a110d47a77c2aca112d48a192d4' +
  '8a192d48a192d48a192d48a237d4a236d4a236d5a235d6a234d6a234d6a234d7a233d7a233d8a232d8a232d8a187' },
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
