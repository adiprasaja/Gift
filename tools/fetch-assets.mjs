// Unduh model 3D CC0 terpilih lalu kompres (meshopt) ke public/models/<nama>.glb
//   node tools/fetch-assets.mjs            (lewati yang sudah ada)
//   node tools/fetch-assets.mjs --force
// Sumber (semua CC0 / domain publik):
//   Quaternius  https://quaternius.com  (mirror: github.com/trebeljahr/quaternius-showcase)
//   KayKit (Kay Lousberg)  https://github.com/KayKit-Game-Assets
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public/models')
const RAW = '/tmp/gift-assets-raw'
const force = process.argv.includes('--force')
mkdirSync(OUT, { recursive: true })
mkdirSync(RAW, { recursive: true })

const Q = 'https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/HEAD/public/glb/'
const K = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/HEAD/addons/kaykit_medieval_hexagon_pack/Assets/gltf/'

// nama lokal -> path sumber
const QUAT = {
  // karakter (rig 51 tulang, dianimasikan prosedural)
  w_casual: 'modular_women/Casual',
  w_formal: 'modular_women/Formal',
  w_medieval: 'modular_women/Medieval',
  w_worker: 'modular_women/Worker',
  m_casual: 'modular_men/Casual',
  m_casual2: 'modular_men/Casual2',
  m_farmer: 'modular_men/Farmer',
  m_worker: 'modular_men/Worker',
  m_beach: 'modular_men/Beach',
  m_suit: 'modular_men/Suit',
  // alam
  tree_puff: 'platformer_game_pack/Tree',
  tree_fruit: 'platformer_game_pack/Tree_Fruit',
  bush_puff: 'platformer_game_pack/Bush',
  bush_fruit: 'platformer_game_pack/Bush_Fruit',
  plant_large: 'platformer_game_pack/Plant_Large',
  tree_common1: 'nature_pack/CommonTree_1',
  tree_common2: 'nature_pack/CommonTree_2',
  tree_common3: 'nature_pack/CommonTree_3',
  tree_birch: 'nature_pack/BirchTree_1',
  tree_willow: 'nature_pack/Willow_1',
  tree_pine1: 'nature_pack/PineTree_1',
  tree_pine2: 'nature_pack/PineTree_3',
  tree_palm1: 'nature_pack/PalmTree_1',
  tree_palm2: 'nature_pack/PalmTree_2',
  tree_apple: 'crops_pack/Apple_4',
  tree_orange: 'crops_pack/Orange_4',
  bush: 'nature_pack/Bush_1',
  bush_berry: 'nature_pack/BushBerries_1',
  flowers: 'nature_pack/Flowers',
  flower_a: 'crops_pack/Flower_3',
  flower_b: 'crops_pack/Flower_4',
  mushroom: 'crops_pack/Mushroom_1',
  pumpkin: 'crops_pack/Pumpkin_3',
  wheat: 'crops_pack/Wheat_4',
  corn: 'crops_pack/Corn_3',
  lettuce: 'crops_pack/Lettuce_4',
  watermelon: 'crops_pack/Watermelon_4',
  rock_moss1: 'nature_pack/Rock_Moss_1',
  rock_moss2: 'nature_pack/Rock_Moss_3',
  rock1: 'nature_pack/Rock_1',
  rock2: 'nature_pack/Rock_3',
  stump: 'nature_pack/TreeStump_Moss',
  log: 'nature_pack/WoodLog_Moss',
  lily: 'nature_pack/Lilypad',
  // desa
  cart: 'medieval_village_pack/Cart',
  bench1: 'medieval_village_pack/Bench_1',
  bench2: 'medieval_village_pack/Bench_2',
  stand1: 'medieval_village_pack/MarketStand_1',
  stand2: 'medieval_village_pack/MarketStand_2',
  hay: 'medieval_village_pack/Hay',
  fence_q: 'medieval_village_pack/Fence',
  bags: 'medieval_village_pack/Bags',
  gazebo: 'medieval_village_pack/Gazebo',
  // interior
  couch: 'house_interior_pack/Couch_Medium1',
  armchair: 'house_interior_pack/Couch_Small1',
  bookshelf: 'house_interior_pack/Bookshelf',
  plant1: 'house_interior_pack/Houseplant_1',
  plant3: 'house_interior_pack/Houseplant_3',
  plant5: 'house_interior_pack/Houseplant_5',
  plant7: 'house_interior_pack/Houseplant_7',
  lamp_floor: 'house_interior_pack/Light_Floor1',
  lamp_stand: 'house_interior_pack/Light_Stand1',
  carpet_round: 'house_interior_pack/Carpet_Round',
  carpet: 'house_interior_pack/Carpet_1',
  table_round: 'house_interior_pack/Table_RoundSmall',
  chair: 'house_interior_pack/Chair_1',
  shelf: 'house_interior_pack/Shelf_Small1',
  drawer: 'house_interior_pack/Drawer_1',
  nightstand: 'house_interior_pack/NightStand_1',
  curtains: 'house_interior_pack/Curtains_Double',
}
const KAY = {
  home_a_red: 'buildings/red/building_home_A_red',
  home_a_blue: 'buildings/blue/building_home_A_blue',
  home_a_yellow: 'buildings/yellow/building_home_A_yellow',
  home_a_green: 'buildings/green/building_home_A_green',
  home_b_red: 'buildings/red/building_home_B_red',
  home_b_blue: 'buildings/blue/building_home_B_blue',
  home_b_yellow: 'buildings/yellow/building_home_B_yellow',
  home_b_green: 'buildings/green/building_home_B_green',
  windmill: 'buildings/red/building_windmill_red',
  well: 'buildings/blue/building_well_blue',
  tavern: 'buildings/red/building_tavern_red',
  market: 'buildings/red/building_market_red',
  church: 'buildings/yellow/building_church_yellow',
  stage_a: 'buildings/neutral/building_stage_A',
  bridge: 'buildings/neutral/building_bridge_A',
  fence_wood: 'buildings/neutral/fence_wood_straight',
  fence_gate: 'buildings/neutral/fence_wood_straight_gate',
  fence_stone: 'buildings/neutral/fence_stone_straight',
  barrel: 'decoration/props/barrel',
  crate: 'decoration/props/crate_A_big',
  crate_small: 'decoration/props/crate_B_small',
  bucket: 'decoration/props/bucket_water',
  sack: 'decoration/props/sack',
  wheelbarrow: 'decoration/props/wheelbarrow',
  tent: 'decoration/props/tent',
  lumber: 'decoration/props/resource_lumber',
  ladder: 'decoration/props/ladder',
  hill_trees: 'decoration/nature/hills_A_trees',
  mountain: 'decoration/nature/mountain_A_grass_trees',
  mountain2: 'decoration/nature/mountain_B_grass_trees',
}

function sh(cmd, args) {
  execFileSync(cmd, args, { cwd: '/tmp', stdio: ['ignore', 'ignore', 'inherit'] })
}
async function get(url, file) {
  if (existsSync(file) && statSync(file).size > 0) return
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  writeFileSync(file, Buffer.from(await r.arrayBuffer()))
}
// model yang dipakai ratusan kali (pohon, semak) disederhanakan: bentuknya tetap, segitiganya ±40%
const SIMPLIFY = new Set(['tree_puff', 'tree_fruit', 'bush_puff', 'bush_fruit', 'tree_palm1', 'tree_palm2', 'tree_apple', 'tree_orange', 'bush', 'bush_berry', 'watermelon', 'pumpkin', 'cart', 'market', 'tavern'])
function optimize(input, name) {
  const out = join(OUT, name + '.glb')
  if (!force && existsSync(out)) return
  const simp = SIMPLIFY.has(name) ? ['--simplify', 'true', '--simplify-ratio', '0.4', '--simplify-error', '0.02'] : ['--simplify', 'false']
  // palette/join/flatten dimatikan: nama material & node dipakai untuk mewarnai ulang dan menggerakkan tulang
  sh('npx', ['-y', '@gltf-transform/cli', 'optimize', input, out, '--compress', 'meshopt', '--palette', 'false', '--join', 'false', '--flatten', 'false', ...simp, '--instance', 'false', '--texture-compress', 'false'])
}

for (const [name, src] of Object.entries(QUAT)) {
  const raw = join(RAW, name + '.glb')
  await get(Q + src + '.glb', raw)
  optimize(raw, name)
  process.stdout.write('.')
}
for (const [name, src] of Object.entries(KAY)) {
  const dir = join(RAW, 'kk', dirname(src))
  mkdirSync(dir, { recursive: true })
  const gltf = join(RAW, 'kk', src + '.gltf')
  await get(K + src + '.gltf', gltf)
  for (const m of readFileSync(gltf, 'utf8').matchAll(/"uri"\s*:\s*"([^"]+)"/g)) await get(K + dirname(src) + '/' + m[1], join(dir, m[1]))
  optimize(gltf, name)
  process.stdout.write('+')
}
writeFileSync(
  join(OUT, 'CREDITS.txt'),
  'Model 3D di folder ini berlisensi CC0 1.0 (domain publik):\n' +
    '- Quaternius (quaternius.com): karakter modular, nature/crops/platformer/medieval village/house interior pack\n' +
    '- KayKit oleh Kay Lousberg (kaylousberg.com): Medieval Hexagon Pack\n',
)
let total = 0
for (const n of [...Object.keys(QUAT), ...Object.keys(KAY)]) total += statSync(join(OUT, n + '.glb')).size
console.log(`\n${Object.keys(QUAT).length + Object.keys(KAY).length} model, total ${(total / 1048576).toFixed(2)} MB`)
