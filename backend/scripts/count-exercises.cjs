// Quick uniqueness check for seed-data (compiled via dynamic require of ts through transpile).
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'exercises', 'seed-data.ts'), 'utf8');
const names = [...src.matchAll(/S\('([^']+)'/g), ...src.matchAll(/T\('([^']+)'/g), ...src.matchAll(/C\('([^']+)'/g)].map((m) => m[1]);
const seen = new Set();
const dupes = [];
for (const n of names) {
  if (seen.has(n)) dupes.push(n);
  seen.add(n);
}
const eq = [...src.matchAll(/E\('([^']+)'/g)].map((m) => m[1]);
console.log({ exercises: names.length, unique: seen.size, dupes, equipment: eq.length });
