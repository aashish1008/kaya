/**
 * Fuzzy food search (§18): built once in memory, then every keystroke is a scan of prepared
 * tokens, fast for thousands of foods. Each query word must match a word of the name or the
 * aliases: exact, start of word, inside a word, or (for longer words) one or two typos.
 */
export type Searchable = { id: string; name: string; aliases: string };

export function normalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Edit distance (with adjacent swaps), giving up once it exceeds `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, (prev2[j - 2] ?? 0) + 1);
      }
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length] ?? max + 1;
}

const typosAllowed = (word: string) => (word.length >= 7 ? 2 : word.length >= 4 ? 1 : 0);

/** How well one query word matches one food word (lower is better; null = no match). */
function wordScore(q: string, w: string): number | null {
  if (w === q) return 0;
  if (w.startsWith(q)) return 1;
  if (q.length >= 3 && w.includes(q)) return 2;
  const max = typosAllowed(q);
  if (max === 0) return null;
  const d = distance(q, w, max);
  if (d <= max) return 2 + d;
  // A typo while still typing: compare with the start of the word.
  if (w.length > q.length) {
    const dp = distance(q, w.slice(0, q.length), max);
    if (dp <= max) return 3 + dp;
  }
  return null;
}

const ALIAS_PENALTY = 0.5;
const BOOST = 1;
/**
 * Per word of the name's head (before the first comma, brackets removed) that the query did
 * not match exactly or as a word start (v1.2.0): "Carrot, raw" beats "Carrot raita". Capped,
 * so it never outweighs an alias match.
 */
const EXTRA_NAME_WORD = 0.1;
const EXTRA_NAME_CAP = 0.4;
/** The whole query appears as a phrase in the name or aliases: "red bean curry" → Rajma curry. */
const PHRASE_BONUS = 0.2;
/** State words don't count as extra name words. */
const STATE_WORDS = new Set(['raw', 'cooked', 'dry']);

export function buildFoodIndex<T extends Searchable>(foods: readonly T[]) {
  const prepared = foods.map((f, i) => ({
    food: f,
    i,
    name: normalise(f.name).split(' ').filter(Boolean),
    head: normalise((f.name.split(',')[0] ?? '').replace(/\([^)]*\)/g, ' '))
      .split(' ')
      .filter((w) => w && !STATE_WORDS.has(w)),
    aliases: normalise(f.aliases).split(' ').filter(Boolean),
    phrases: ` ${normalise(f.name)} ${f.aliases
      .split(',')
      .map((a) => ` ${normalise(a)} `)
      .join('|')} `,
  }));

  return {
    /** Best matches first; `boost` lifts favourites and recent foods among close matches. */
    search(query: string, opts: { boost?: ReadonlySet<string>; limit?: number } = {}): T[] {
      const words = normalise(query).split(' ').filter(Boolean);
      if (!words.length) return [];
      const hits: { food: T; score: number; i: number }[] = [];
      for (const p of prepared) {
        let total = 0;
        let ok = true;
        for (const q of words) {
          let best: number | null = null;
          for (const w of p.name) {
            const s = wordScore(q, w);
            if (s !== null && (best === null || s < best)) best = s;
          }
          for (const w of p.aliases) {
            const s = wordScore(q, w);
            if (s !== null && (best === null || s + ALIAS_PENALTY < best)) best = s + ALIAS_PENALTY;
          }
          if (best === null) {
            ok = false;
            break;
          }
          total += best;
        }
        if (!ok) continue;
        const extra = p.head.filter(
          (w) => !words.some((q) => (wordScore(q, w) ?? Infinity) <= 1),
        ).length;
        total += Math.min(EXTRA_NAME_CAP, extra * EXTRA_NAME_WORD);
        if (words.length > 1 && p.phrases.includes(` ${words.join(' ')} `)) total -= PHRASE_BONUS;
        if (opts.boost?.has(p.food.id)) total -= BOOST;
        hits.push({ food: p.food, score: total, i: p.i });
      }
      hits.sort((a, b) => a.score - b.score || a.i - b.i);
      return hits.slice(0, opts.limit ?? 50).map((h) => h.food);
    },
  };
}
