// Tests for tools/validate-scenarios.mjs (GAME_DESIGN 5.1). No network access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateScenario, lintScenario, validateIndex, validateDirectory, checkImageUrls } from '../tools/validate-scenarios.mjs';

const IMG = 'https://commons.wikimedia.org/wiki/Special:FilePath/Example.jpg?width=400';

function makeScenario(overrides = {}) {
  const items = Array.from({ length: 10 }, (_, i) => ({
    id: `item-${i + 1}`,
    name: `Oggetto ${i + 1}`,
    description: `Descrizione dell'oggetto ${i + 1}.`,
    image: IMG,
    emoji: '📦',
    score: i - 2,
  }));
  return {
    id: 'test-scenario',
    title: 'Scenario di prova',
    shortTitle: 'Prova',
    emoji: '🧪',
    description: 'Uno scenario usato solo nei test.',
    theme: { accent: '#ff8800' },
    items,
    combos: [
      { items: ['item-1', 'item-2'], score: 5, label: 'Coppia', description: 'Il primo oggetto senza il secondo non serve a nulla.' },
      { items: ['item-3', 'item-4', 'item-5'], score: -4, label: 'Tris', description: 'Tre oggetti che si pestano i piedi a vicenda.' },
    ],
    ...overrides,
  };
}

const FILE = { fileName: 'test-scenario.json' };
const errorsOf = (scenario, opts = FILE) => validateScenario(scenario, opts);
const assertError = (errors, fragment) =>
  assert.ok(errors.some((e) => e.includes(fragment)), `expected an error containing "${fragment}", got:\n${errors.join('\n')}`);

test('a valid scenario passes', () => {
  assert.deepEqual(errorsOf(makeScenario()), []);
});

test('theme is optional', () => {
  const s = makeScenario();
  delete s.theme;
  assert.deepEqual(errorsOf(s), []);
});

test('non-object scenario is rejected', () => {
  assert.equal(errorsOf(null).length, 1);
  assert.equal(errorsOf([]).length, 1);
});

// --- id ---
test('id must be kebab-case', () => {
  assertError(errorsOf(makeScenario({ id: 'Test_Scenario' }), {}), 'id:');
});

test('id must equal the file name', () => {
  assertError(errorsOf(makeScenario({ id: 'altro-id' })), 'must equal the file name');
});

test('id is required', () => {
  const s = makeScenario();
  delete s.id;
  assertError(errorsOf(s), 'id:');
});

// --- text fields ---
for (const field of ['title', 'shortTitle', 'description']) {
  test(`${field} is required`, () => {
    assertError(errorsOf(makeScenario({ [field]: '  ' })), `${field}:`);
  });
}

test('scenario emoji is required', () => {
  const s = makeScenario();
  delete s.emoji;
  assertError(errorsOf(s), 'emoji:');
});

// --- theme.accent ---
test('theme.accent must be #rrggbb', () => {
  for (const bad of ['red', '#fff', '#gggggg', 'ff8800', 123]) {
    assertError(errorsOf(makeScenario({ theme: { accent: bad } })), 'theme.accent');
  }
});

// --- items ---
test('exactly 10 items: 9 is an error', () => {
  const s = makeScenario();
  s.items.pop();
  s.combos = [];
  assertError(errorsOf(s), 'exactly 10 items (found 9)');
});

test('exactly 10 items: 11 is an error', () => {
  const s = makeScenario();
  s.items.push({ ...s.items[0], id: 'extra' });
  assertError(errorsOf(s), 'exactly 10 items (found 11)');
});

test('duplicate item ids are rejected', () => {
  const s = makeScenario();
  s.items[1].id = s.items[0].id;
  assertError(errorsOf(s), 'duplicate item id');
});

test('item score 11 and -11 are rejected, 10 and -10 are accepted', () => {
  let s = makeScenario();
  s.items[0].score = 11;
  assertError(errorsOf(s), 'items[0].score');
  s = makeScenario();
  s.items[0].score = -11;
  assertError(errorsOf(s), 'items[0].score');
  s = makeScenario();
  s.items[0].score = 10;
  s.items[1].score = -10;
  assert.deepEqual(errorsOf(s), []);
});

test('item score must be an integer', () => {
  for (const bad of [1.5, '5', null, NaN]) {
    const s = makeScenario();
    s.items[2].score = bad;
    assertError(errorsOf(s), 'items[2].score');
  }
});

test('item score 0 is allowed', () => {
  const s = makeScenario();
  s.items[0].score = 0;
  assert.deepEqual(errorsOf(s), []);
});

test('item image must be an https URL', () => {
  for (const bad of ['http://example.com/a.jpg', 'ftp://x/y.png', 'not a url', '', undefined]) {
    const s = makeScenario();
    s.items[3].image = bad;
    assertError(errorsOf(s), 'items[3].image');
  }
});

test('item emoji is required', () => {
  const s = makeScenario();
  delete s.items[4].emoji;
  assertError(errorsOf(s), 'items[4].emoji');
});

test('item name and description are required', () => {
  const s = makeScenario();
  s.items[5].name = '';
  s.items[6].description = undefined;
  const errors = errorsOf(s);
  assertError(errors, 'items[5].name');
  assertError(errors, 'items[6].description');
});

// --- combos ---
test('combo with 1 item is rejected', () => {
  const s = makeScenario();
  s.combos[0].items = ['item-1'];
  assertError(errorsOf(s), 'combos[0].items: must contain 2 or 3 items (found 1)');
});

test('combo with 4 items is rejected', () => {
  const s = makeScenario();
  s.combos[0].items = ['item-1', 'item-2', 'item-3', 'item-4'];
  assertError(errorsOf(s), 'combos[0].items: must contain 2 or 3 items (found 4)');
});

test('combo with unknown item id is rejected', () => {
  const s = makeScenario();
  s.combos[0].items = ['item-1', 'non-esiste'];
  assertError(errorsOf(s), 'unknown item id "non-esiste"');
});

test('combo with repeated item id is rejected', () => {
  const s = makeScenario();
  s.combos[0].items = ['item-1', 'item-1'];
  assertError(errorsOf(s), 'duplicate ids');
});

test('combo score 0 is rejected', () => {
  const s = makeScenario();
  s.combos[0].score = 0;
  assertError(errorsOf(s), 'combos[0].score');
});

test('combo score out of range or non-integer is rejected', () => {
  for (const bad of [11, -11, 2.5, '3']) {
    const s = makeScenario();
    s.combos[1].score = bad;
    assertError(errorsOf(s), 'combos[1].score');
  }
});

test('two combos with the same set of items are rejected (even in different order)', () => {
  const s = makeScenario();
  s.combos.push({ items: ['item-2', 'item-1'], score: 3, label: 'Di nuovo', description: 'Stessa coppia, ma scritta al contrario.' });
  assertError(errorsOf(s), 'combos[2].items: same set of items as combos[0]');
});

test('combo label is required', () => {
  const s = makeScenario();
  s.combos[0].label = '';
  assertError(errorsOf(s), 'combos[0].label');
});

test('combo description is required', () => {
  const s = makeScenario();
  delete s.combos[0].description;
  assertError(errorsOf(s), 'combos[0].description');
});

test('combo description shorter than 20 characters is rejected', () => {
  const s = makeScenario();
  s.combos[0].description = 'Bella combo';
  assertError(errorsOf(s), 'combos[0].description: must be 20-150 characters (found 11)');
});

test('combo description longer than 150 characters is rejected', () => {
  const s = makeScenario();
  s.combos[0].description = 'x'.repeat(151);
  assertError(errorsOf(s), 'must be 20-150 characters (found 151)');
});

test('combo description length limits are inclusive', () => {
  const s = makeScenario();
  s.combos[0].description = 'a'.repeat(20);
  s.combos[1].description = 'b'.repeat(150);
  assert.deepEqual(errorsOf(s), []);
});

test('generic combo descriptions are rejected', () => {
  const s = makeScenario();
  s.combos[0].description = 'Non stanno bene.';
  assertError(errorsOf(s), 'too generic');
});

test('combos must be an array (empty is fine)', () => {
  assert.deepEqual(errorsOf(makeScenario({ combos: [] })), []);
  const s = makeScenario();
  delete s.combos;
  assertError(errorsOf(s), 'combos:');
});

// --- index ---
const entryFor = (s, file = `${s.id}.json`) => ({ id: s.id, file, title: s.title, emoji: s.emoji });

test('empty index with no files is valid', () => {
  assert.deepEqual(validateIndex({ scenarios: [] }, { files: [] }), []);
});

test('consistent index passes', () => {
  const s = makeScenario();
  const errors = validateIndex({ scenarios: [entryFor(s)] }, { files: ['test-scenario.json'], scenarios: { 'test-scenario.json': s } });
  assert.deepEqual(errors, []);
});

test('index must have a "scenarios" array', () => {
  assert.equal(validateIndex({}, {}).length, 1);
  assert.equal(validateIndex(null, {}).length, 1);
});

test('index entry without file on disk is rejected', () => {
  const s = makeScenario();
  assertError(validateIndex({ scenarios: [entryFor(s)] }, { files: [], scenarios: {} }), 'not found in scenarios/');
});

test('orphan scenario file not listed in index is rejected', () => {
  assertError(validateIndex({ scenarios: [] }, { files: ['orfano.json'], scenarios: {} }), 'orphan file "orfano.json"');
});

test('index.json itself is not an orphan', () => {
  assert.deepEqual(validateIndex({ scenarios: [] }, { files: ['index.json'] }), []);
});

test('index entry id must match the scenario file id, title and emoji', () => {
  const s = makeScenario();
  const files = { files: ['test-scenario.json'], scenarios: { 'test-scenario.json': s } };
  assertError(validateIndex({ scenarios: [{ ...entryFor(s), id: 'altro' }] }, files), 'scenarios[0]');
  assertError(validateIndex({ scenarios: [{ ...entryFor(s), title: 'Altro titolo' }] }, files), 'scenarios[0].title');
  assertError(validateIndex({ scenarios: [{ ...entryFor(s), emoji: '🍕' }] }, files), 'scenarios[0].emoji');
});

test('index entry file must be <id>.json', () => {
  const s = makeScenario();
  const files = { files: ['strano.json'], scenarios: { 'strano.json': s } };
  assertError(validateIndex({ scenarios: [entryFor(s, 'strano.json')] }, files), 'must be "test-scenario.json"');
});

test('duplicate ids in the index are rejected', () => {
  const s = makeScenario();
  const files = { files: ['test-scenario.json'], scenarios: { 'test-scenario.json': s } };
  assertError(validateIndex({ scenarios: [entryFor(s), entryFor(s)] }, files), 'duplicate scenario id');
});

// --- directory (uses temp dirs, no network) ---
async function withDir(fileMap, fn) {
  const dir = await mkdtemp(join(tmpdir(), 'byb-scenarios-'));
  try {
    for (const [name, content] of Object.entries(fileMap)) {
      await writeFile(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));
    }
    return await fn(pathToFileURL(dir + '/'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('directory: valid scenario + index passes', async () => {
  const s = makeScenario();
  await withDir({ 'index.json': { scenarios: [entryFor(s)] }, 'test-scenario.json': s }, async (url) => {
    const { errors, count } = await validateDirectory(url);
    assert.equal(count, 1);
    assert.equal(errors.size, 0);
  });
});

test('directory: invalid JSON, orphan file and bad scenario are reported per file', async () => {
  const bad = makeScenario({ id: 'bad' });
  bad.items.pop();
  await withDir(
    { 'index.json': { scenarios: [] }, 'rotto.json': '{ not json', 'bad.json': bad },
    async (url) => {
      const { errors } = await validateDirectory(url);
      assert.ok(errors.get('scenarios/rotto.json')?.[0].includes('invalid JSON'));
      assert.ok(errors.get('scenarios/bad.json')?.some((e) => e.includes('exactly 10 items')));
      assert.ok(errors.get('scenarios/index.json')?.some((e) => e.includes('orphan file "bad.json"')));
    },
  );
});

test('directory: missing index.json is reported', async () => {
  await withDir({}, async (url) => {
    const { errors } = await validateDirectory(url);
    assert.ok(errors.get('scenarios/index.json')?.[0].includes('not found'));
  });
});

test('directory: checkImages uses the injected fetch and reports failing images with file and field', async () => {
  const s = makeScenario();
  s.items[0].image = 'https://example.test/broken.jpg';
  await withDir({ 'index.json': { scenarios: [entryFor(s)] }, 'test-scenario.json': s }, async (url) => {
    const fetchImpl = async (u) => (u.includes('broken') ? new Response(null, { status: 404 }) : new Response(null, { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    const { errors } = await validateDirectory(url, { checkImages: true, fetchImpl });
    const list = errors.get('scenarios/test-scenario.json');
    assert.equal(list.length, 1);
    assert.ok(list[0].startsWith('items[0].image: HTTP 404'));
  });
});

// --- image checker (fake fetch) ---
const imageResponse = (status = 200, type = 'image/png') => new Response(null, { status, headers: { 'content-type': type } });

test('checkImageUrls: 200 image/* passes with HEAD only', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push(init.method), imageResponse());
  const failures = await checkImageUrls(['https://a.test/1.png'], { fetchImpl });
  assert.equal(failures.size, 0);
  assert.deepEqual(calls, ['HEAD']);
});

test('checkImageUrls: falls back to GET when HEAD is refused', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push(init.method), init.method === 'HEAD' ? imageResponse(405) : imageResponse());
  const failures = await checkImageUrls(['https://a.test/1.png'], { fetchImpl });
  assert.equal(failures.size, 0);
  assert.deepEqual(calls, ['HEAD', 'GET']);
});

test('checkImageUrls: reports HTTP errors, non-image content-types and network errors', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/404')) return imageResponse(404);
    if (url.endsWith('/html')) return imageResponse(200, 'text/html; charset=utf-8');
    throw new TypeError('fetch failed');
  };
  const failures = await checkImageUrls(['https://a.test/404', 'https://a.test/html', 'https://a.test/net'], { fetchImpl });
  assert.equal(failures.get('https://a.test/404'), 'HTTP 404');
  assert.match(failures.get('https://a.test/html'), /not image\/\*/);
  assert.match(failures.get('https://a.test/net'), /fetch failed/);
});

test('checkImageUrls: sends a generic User-Agent, follows redirects and dedupes URLs', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => (seen.push(init), imageResponse());
  await checkImageUrls(['https://a.test/1.png', 'https://a.test/1.png'], { fetchImpl });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].redirect, 'follow');
  assert.equal(seen[0].headers['User-Agent'], 'scenario-validator/1.0');
  assert.ok(seen[0].signal);
});

test('checkImageUrls: never more than `concurrency` requests in flight (default 2)', async () => {
  let inFlight = 0;
  let max = 0;
  const fetchImpl = async () => {
    inFlight++;
    max = Math.max(max, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    inFlight--;
    return imageResponse();
  };
  const urls = Array.from({ length: 20 }, (_, i) => `https://a.test/${i}.png`);
  assert.equal((await checkImageUrls(urls, { fetchImpl })).size, 0);
  assert.equal(max, 2);
  max = 0;
  assert.equal((await checkImageUrls(urls, { fetchImpl, concurrency: 4 })).size, 0);
  assert.equal(max, 4);
});

test('checkImageUrls: retries 429 honoring Retry-After, then exponential backoff', async () => {
  const waits = [];
  const sleep = async (ms) => { waits.push(ms); };
  let n = 0;
  const fetchImpl = async () => {
    n++;
    if (n === 1) return new Response(null, { status: 429, headers: { 'retry-after': '3' } });
    if (n === 2) return imageResponse(429);
    return imageResponse();
  };
  const failures = await checkImageUrls(['https://a.test/1.png'], { fetchImpl, sleep, backoffMs: 100 });
  assert.equal(failures.size, 0);
  assert.deepEqual(waits, [3000, 200]);
});

test('checkImageUrls: gives up on persistent 429 with a clear message', async () => {
  const sleep = async () => {};
  const fetchImpl = async () => imageResponse(429);
  const failures = await checkImageUrls(['https://a.test/1.png'], { fetchImpl, sleep, retries: 2 });
  assert.match(failures.get('https://a.test/1.png'), /HTTP 429 \(rate limited, gave up after 2 retries\)/);
});

// --- real scenarios ---
test('all real scenarios in scenarios/ are valid and consistent with index.json', async () => {
  const { errors } = await validateDirectory(new URL('../scenarios/', import.meta.url));
  const report = [...errors].map(([file, list]) => `${file}\n  - ${list.join('\n  - ')}`).join('\n');
  assert.equal(errors.size, 0, report);
});

// --- generic descriptions (wider patterns) ---
test('generic combo descriptions: wider patterns are rejected', () => {
  const generic = [
    'Che bella combo!', 'Ottima combo.', 'Pessima combo', 'Una brutta combo', 'Combo molto buona',
    'Stanno bene insieme.', 'Stanno male insieme', 'Questi due stanno davvero bene insieme!',
    'Vanno male insieme', 'Non stanno proprio bene insieme', 'Funzionano bene tra loro',
  ];
  for (const description of generic) {
    const s = makeScenario();
    s.combos[0].description = description;
    assertError(errorsOf(s), 'too generic');
  }
});

test('descriptions that mention those words but give a concrete reason pass', () => {
  const fine = [
    "Bella combo: il generatore alimenta il filtro e l'aria resta respirabile.",
    'Stanno bene insieme perché il carburante fa girare il generatore.',
    'Non stanno bene insieme: il rumore del generatore copre la radio.',
    "Una combo pessima, il lanciafiamme in uno spazio chiuso consuma l'ossigeno.",
  ];
  for (const description of fine) {
    const s = makeScenario();
    s.combos[0].description = description;
    assert.deepEqual(errorsOf(s), [], description);
  }
});

test('combo description equal to its label is rejected (ignoring case and punctuation)', () => {
  const s = makeScenario();
  s.combos[0].label = 'Aria pulita e fresca';
  s.combos[0].description = 'aria pulita e fresca!';
  assertError(errorsOf(s), 'must not repeat the label');
  s.combos[0].description = 'Aria pulita e fresca, grazie al filtro e al generatore.';
  assert.deepEqual(errorsOf(s), []);
});

// --- lintScenario (non-blocking warnings, GAME_DESIGN 5.2) ---
const wellWritten = () => {
  const s = makeScenario();
  s.items.forEach((it, i) => {
    it.score = [8, 7, 5, 3, 1, 0, -1, -3, 2, 4][i];
    it.image = 'https://commons.wikimedia.org/wiki/Special:FilePath/File.jpg?width=400';
  });
  s.combos = Array.from({ length: 4 }, (_, i) => ({
    items: [`item-${i + 1}`, `item-${i + 2}`], score: i % 2 ? -3 : 3, label: `Combo ${i}`,
    description: 'Una spiegazione concreta del perché funziona così.',
  }));
  return s;
};
const hasWarning = (list, fragment) =>
  assert.ok(list.some((w) => w.includes(fragment)), `expected "${fragment}" in:\n${list.join('\n')}`);

test('lintScenario: a scenario that follows the guidelines has no warnings (and validates)', () => {
  assert.deepEqual(lintScenario(wellWritten()), []);
  assert.deepEqual(errorsOf(wellWritten()), []);
});

test('lintScenario: fewer than 2 negative items, fewer than 2 items >= 7', () => {
  const s = wellWritten();
  s.items[6].score = 0;
  hasWarning(lintScenario(s), '1 item(s) with a negative score');
  s.items[1].score = 6;
  hasWarning(lintScenario(s), '1 item(s) with score >= 7');
  s.items[0].score = 6;
  hasWarning(lintScenario(s), '0 item(s) with score >= 7');
});

test('lintScenario: combo count outside 4-8 (4 and 8 are fine)', () => {
  const s = wellWritten();
  s.combos = s.combos.slice(0, 3);
  hasWarning(lintScenario(s), '3 combo(s)');
  s.combos = [];
  hasWarning(lintScenario(s), '0 combo(s)');
  const eight = wellWritten();
  eight.combos = Array.from({ length: 8 }, (_, i) => ({ ...wellWritten().combos[0], items: ['item-1', `item-${i + 2}`] }));
  assert.deepEqual(lintScenario(eight), []);
  eight.combos.push({ ...eight.combos[0], items: ['item-2', 'item-3'] });
  hasWarning(lintScenario(eight), '9 combo(s)');
});

test('lintScenario: image not from Wikimedia Commons Special:FilePath', () => {
  const s = wellWritten();
  s.items[2].image = 'https://example.com/pic.jpg';
  s.items[3].image = 'https://commons.wikimedia.org/wiki/File:Foo.jpg';
  const w = lintScenario(s);
  hasWarning(w, 'items[2].image');
  hasWarning(w, 'items[3].image');
  assert.equal(w.length, 2);
});

test('lintScenario never changes validateScenario and tolerates malformed input', () => {
  const s = makeScenario(); // breaks the guidelines (1 strong item, 2 combos) but is valid
  assert.ok(lintScenario(s).length > 0);
  assert.deepEqual(errorsOf(s), []);
  for (const bad of [null, 42, 'x', [], {}, { items: 'x', combos: 3 }, { items: [null, 7, {}] }]) {
    assert.ok(Array.isArray(lintScenario(bad)));
  }
});

test('directory: warnings are reported separately and never counted as errors', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'byb-lint-'));
  try {
    await writeFile(join(dir, 'test-scenario.json'), JSON.stringify(makeScenario()));
    await writeFile(join(dir, 'index.json'), JSON.stringify({
      scenarios: [{ id: 'test-scenario', file: 'test-scenario.json', title: 'Scenario di prova', emoji: '🧪' }],
    }));
    const { errors, warnings } = await validateDirectory(pathToFileURL(`${dir}/`));
    assert.equal(errors.size, 0);
    assert.ok(warnings.get('scenarios/test-scenario.json').length > 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('lintScenario: dark, grey or pale accents warn (never an error); a saturated mid-tone does not', () => {
  for (const accent of ['#6c757d', '#2b2d42', '#2d6a4f', '#f8f0d0']) {
    const s = wellWritten();
    s.theme = { accent };
    hasWarning(lintScenario(s), 'theme.accent');
    assert.deepEqual(errorsOf(s), []);
  }
  for (const accent of ['#e63946', '#00a6b8', '#f4a261']) {
    const s = wellWritten();
    s.theme = { accent };
    assert.deepEqual(lintScenario(s), []);
  }
});

test('legibleAccent: always colorful, light enough, with AA text, hue kept', async () => {
  const { legibleAccent, accentNeedsFix, contrast, rgbToHsl, hexToRgb } = await import('../js/ui/accent.js');
  for (const raw of ['#6c757d', '#2b2d42', '#2d6a4f', '#000000', '#ffffff', '#7b2cbf', '#b8860b', '#e5989b']) {
    const { accent, onAccent } = legibleAccent(raw);
    assert.equal(accentNeedsFix(accent), false, raw + ' -> ' + accent);
    assert.ok(contrast(accent, onAccent) >= 4.5, raw + ' text contrast');
    assert.ok(contrast(accent, '#0d302b') >= 2.4, raw + ' vs baize');
  }
  assert.equal(legibleAccent('#e63946').accent, '#e63946');
  const hue = (c) => rgbToHsl(hexToRgb(c)).h;
  assert.ok(Math.abs(hue(legibleAccent('#2b2d42').accent) - hue('#2b2d42')) < 3);
});
