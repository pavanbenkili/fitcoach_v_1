/* Quick coverage check: node scripts/check-gif-coverage.cjs */
const path = require('path');
const { register } = require('ts-node');
register({ transpileOnly: true, compilerOptions: { module: 'commonjs', esModuleInterop: true, resolveJsonModule: true } });
const { resolveGifUrl } = require('../src/exercises/exercise-media.ts');
const { EXERCISES } = require('../src/exercises/seed-data.ts');
let hit = 0;
let miss = 0;
const misses = [];
for (const e of EXERCISES) {
  if (resolveGifUrl(e.name)) hit++;
  else {
    miss++;
    if (misses.length < 15) misses.push(e.name);
  }
}
console.log(JSON.stringify({ total: EXERCISES.length, hit, miss, pct: `${((100 * hit) / EXERCISES.length).toFixed(1)}%`, sampleMisses: misses }, null, 2));
