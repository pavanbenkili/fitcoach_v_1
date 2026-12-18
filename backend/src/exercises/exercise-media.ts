import gifIndex from './exercise-gif-index.json';

type GifEntry = { id: string; name: string };

const CDN = 'https://d205bpvrqc9yn1.cloudfront.net';

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strip common prefixes/suffixes so "Smith Machine Squat" can fall back to "squat". */
function variants(name: string): string[] {
  const n = normalize(name);
  const out = new Set<string>([n]);
  out.add(n.replace(/^smith machine /, ''));
  out.add(n.replace(/^machine /, ''));
  out.add(n.replace(/^seated /, ''));
  out.add(n.replace(/^standing /, ''));
  out.add(n.replace(/ machine$/, ''));
  out.add(n.replace(/ with bands?$/, ''));
  out.add(n.replace(/^resistance band /, 'band '));
  out.add(n.replace(/^band /, ''));
  // "barbell bench press" ↔ "bench press"
  if (n.startsWith('barbell ')) out.add(n.slice('barbell '.length));
  if (n.startsWith('dumbbell ')) out.add(n.slice('dumbbell '.length));
  if (n.startsWith('cable ')) out.add(n.slice('cable '.length));
  if (n.startsWith('kettlebell ')) out.add(n.slice('kettlebell '.length));
  return [...out].filter(Boolean);
}

const byNorm = new Map<string, string>();
for (const e of gifIndex as GifEntry[]) {
  const key = normalize(e.name);
  if (!byNorm.has(key)) byNorm.set(key, e.id);
}

/**
 * Hand aliases when our catalogue names differ from ExerciseDB labels.
 * Values are either an ExerciseDB name, or `id:####` for a direct GIF id.
 */
const ALIASES: Record<string, string> = {
  'chest dips': 'id:0251',
  'pec deck fly': 'id:0227',
  'machine chest fly': 'id:0227',
  'spoto press': 'id:0025',
  'pin press board press': 'id:0025',
  'smith machine floor press': 'id:0065',
  'smith machine narrow squat': 'id:0770',
  'smith machine reverse lunge': 'id:0054',
  'smith machine step up': 'id:0114',
  'smith machine romanian deadlift': 'id:0085',
  'smith machine hip thrust': 'id:1409',
  'smith machine glute bridge': 'id:1409',
  'smith machine skull crusher': 'id:0060',
  'svend press': 'id:0289',
  'jm press': 'id:0025',
  'yates row': 'id:0118',
  'pendlay row': 'id:0027',
  'trap bar deadlift': 'id:0032',
  'deadlift': 'id:0032',
  'lat pulldown': 'id:2330',
  'wide grip lat pulldown': 'id:2330',
  'close grip lat pulldown': 'id:0007',
  'reverse grip lat pulldown': 'id:0673',
  'single arm cable row': 'id:0180',
  'chest supported machine row': 'id:0606',
  'chest supported t bar row': 'id:0606',
  't bar machine row': 'id:0606',
  'chest supported dumbbell row': 'id:0292',
  'hyperextension': 'id:0489',
  'back extension': 'id:0489',
  'weighted hyperextension': 'id:0489',
  'cable chest fly': 'id:0227',
  'low to high cable fly': 'id:0179',
  'high to low cable fly': 'id:0179',
  'face pull': 'id:0227',
  'goblet squat': 'id:1760',
  'superman hold': 'id:0803',
  'superman reps': 'id:0803',
  'bird dog': 'id:0489',
  'machine rear delt fly': 'id:0075',
  'plank shoulder taps': 'id:0464',
  'lean away lateral raise': 'id:0178',
  'ez bar curl': 'id:0070',
  'chin up curl emphasis': 'id:1326',
  'triceps pushdown': 'id:0241',
  'rope pushdown': 'id:0200',
  'overhead dumbbell extension': 'id:0333',
  'skull crusher': 'id:0060',
  'dumbbell skull crusher': 'id:1721',
  'bench dips': 'id:0129',
  'prone y raise': 'id:0378',
  'prone t raise': 'id:0378',
  'face down w raise': 'id:0378',
  'reverse snow angel': 'id:0378',
};

for (const [from, to] of Object.entries(ALIASES)) {
  if (to.startsWith('id:')) {
    byNorm.set(normalize(from), to.slice(3));
    continue;
  }
  const id = byNorm.get(normalize(to));
  if (id) byNorm.set(normalize(from), id);
}

/** Exact / variant match first; then best token overlap. */
export function resolveGifId(exerciseName: string): string | null {
  for (const v of variants(exerciseName)) {
    const id = byNorm.get(v);
    if (id) return id;
  }

  const needle = new Set(normalize(exerciseName).split(' ').filter((w) => w.length > 2));
  if (needle.size < 2) return null;

  let bestId: string | null = null;
  let bestScore = 0;
  for (const [key, id] of byNorm) {
    const tokens = key.split(' ').filter((w) => w.length > 2);
    if (!tokens.length) continue;
    let hit = 0;
    for (const t of tokens) if (needle.has(t)) hit++;
    const score = hit / Math.max(tokens.length, needle.size);
    if (score > bestScore && hit >= 2) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestScore >= 0.55 ? bestId : null;
}

export function gifUrlForId(id: string): string {
  return `${CDN}/${id}.gif`;
}

export function resolveGifUrl(exerciseName: string): string | null {
  const id = resolveGifId(exerciseName);
  return id ? gifUrlForId(id) : null;
}

/** Clear step-by-step cues when no external instructions are available. */
export function buildHowTo(opts: {
  name: string;
  muscle: string;
  equipment: string | string[];
  type: string;
  metric: string;
  compound: boolean;
}): string[] {
  const equip = Array.isArray(opts.equipment)
    ? opts.equipment
    : opts.equipment.split(',').filter(Boolean);
  const gear = equip.map((k) => k.replace(/_/g, ' ')).join(', ') || 'bodyweight';
  const muscle = opts.muscle.replace(/_/g, ' ');
  const steps: string[] = [];

  if (opts.type === 'steady_cardio' || opts.type === 'interval_cardio') {
    steps.push(`Set up the ${gear} and start at an easy pace.`);
    steps.push('Keep a tall posture — soft knees, relaxed shoulders, steady breathing.');
    if (opts.type === 'interval_cardio') {
      steps.push('Work hard for the interval, then ease off for the rest window.');
    } else {
      steps.push('Hold a pace you could talk through for the planned time.');
    }
    steps.push('Stop if you feel sharp pain; finish with a short cool-down.');
    return steps;
  }

  steps.push(`Set up with ${gear}. Brace your core and plant your feet.`);
  if (opts.compound) {
    steps.push(`Move through a full, controlled range that loads your ${muscle}.`);
    steps.push('Drive the weight (or body) with smooth power — no bouncing or jerking.');
  } else {
    steps.push(`Isolate the ${muscle}: keep other joints quiet and move only the working limb.`);
    steps.push('Use a slow eccentric (lowering) and a clean squeeze at the top.');
  }
  if (opts.metric === 'time') {
    steps.push('Hold the position with steady breathing for the target seconds.');
  } else {
    steps.push('Stop 1–2 reps before form breaks. Rest as prescribed, then repeat.');
  }
  steps.push(`Focus on feeling the ${muscle} work. Stop on sharp joint pain.`);
  return steps;
}
