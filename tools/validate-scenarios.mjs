// Scenario validator (GAME_DESIGN 5.1). Usage: node tools/validate-scenarios.mjs [--check-images]
// Pure functions are exported for tests; the CLI part runs only when this file is executed directly.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { accentNeedsFix, legibleAccent } from '../js/ui/accent.js';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const ITEMS_PER_SCENARIO = 10;
const MIN_SCORE = -10;
const MAX_SCORE = 10;
const COMBO_DESC_MIN = 20;
const COMBO_DESC_MAX = 150;
const COMBO_COUNT_MIN = 4;
const COMBO_COUNT_MAX = 8;
const MIN_NEGATIVE_ITEMS = 2;
const MIN_STRONG_ITEMS = 2;
const STRONG_SCORE = 7;
const COMMONS_IMAGE = /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/.+/;

// Whole-description patterns (matched on normalize()d text): "bella combo", "stanno bene insieme", ...
// A description that also gives a concrete reason does not match, because the patterns are anchored.
const QUALITY = '(?:bella|bellissima|buona|brutta|bruttissima|ottima|pessima|grande|splendida|orribile)';
const ADVERB = '(?:(?:molto|proprio|davvero|veramente|troppo|piuttosto|decisamente)\\s+)?';
const GENERIC_COMBO_PATTERNS = [
  new RegExp(`^(?:(?:è|che|una|questa|questa è una|è una)\\s+)*${QUALITY}\\s+combo$`),
  new RegExp(`^combo\\s+${ADVERB}${QUALITY}$`),
  new RegExp(
    `^(?:(?:questi|queste|i|le|gli|due|tre|oggetti|sono|loro)\\s+)*(?:non\\s+)?` +
    `(?:stanno|vanno|funzionano|si abbinano)\\s+${ADVERB}(?:bene|male|benissimo|malissimo)(?:\\s+(?:insieme|assieme|tra loro))?$`,
  ),
];
/** Lowercase, punctuation removed, spaces collapsed: used to compare descriptions with labels and patterns. */
const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isScore = (v) => Number.isInteger(v) && v >= MIN_SCORE && v <= MAX_SCORE;

function isHttpsUrl(v) {
  if (typeof v !== 'string') return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname !== '';
  } catch {
    return false;
  }
}

/**
 * Validate one scenario object. Returns a list of readable errors (empty = valid).
 * @param {unknown} scenario
 * @param {{ fileName?: string }} [opts] file name (e.g. "bunker-nucleare.json"); enables the id/file-name check
 * @returns {string[]}
 */
export function validateScenario(scenario, { fileName } = {}) {
  const errors = [];
  const err = (field, msg) => errors.push(`${field}: ${msg}`);
  if (!isObject(scenario)) return ['scenario: must be a JSON object'];

  // id
  if (!isText(scenario.id)) err('id', 'required non-empty string');
  else {
    if (!KEBAB.test(scenario.id)) err('id', `"${scenario.id}" is not kebab-case (lowercase letters, digits, hyphens)`);
    if (fileName !== undefined) {
      const expected = fileName.replace(/\.json$/, '');
      if (scenario.id !== expected) err('id', `"${scenario.id}" must equal the file name ("${expected}")`);
    }
  }

  for (const f of ['title', 'shortTitle', 'description']) {
    if (!isText(scenario[f])) err(f, 'required non-empty string');
  }
  if (!isText(scenario.emoji)) err('emoji', 'required non-empty string');

  if (scenario.theme !== undefined) {
    if (!isObject(scenario.theme)) err('theme', 'must be an object');
    else if (scenario.theme.accent !== undefined && !(typeof scenario.theme.accent === 'string' && HEX_COLOR.test(scenario.theme.accent))) {
      err('theme.accent', `${JSON.stringify(scenario.theme.accent)} must be a #rrggbb hex color`);
    }
  }

  // items
  const itemIds = new Set();
  if (!Array.isArray(scenario.items)) err('items', 'required array');
  else {
    if (scenario.items.length !== ITEMS_PER_SCENARIO) {
      err('items', `must contain exactly ${ITEMS_PER_SCENARIO} items (found ${scenario.items.length})`);
    }
    scenario.items.forEach((item, i) => {
      const at = `items[${i}]`;
      if (!isObject(item)) return err(at, 'must be an object');
      if (!isText(item.id)) err(`${at}.id`, 'required non-empty string');
      else if (itemIds.has(item.id)) err(`${at}.id`, `duplicate item id "${item.id}"`);
      else itemIds.add(item.id);
      for (const f of ['name', 'description']) {
        if (!isText(item[f])) err(`${at}.${f}`, 'required non-empty string');
      }
      if (!isText(item.emoji)) err(`${at}.emoji`, 'required non-empty string (fallback when the image fails)');
      if (!isHttpsUrl(item.image)) err(`${at}.image`, `must be an https URL (got ${JSON.stringify(item.image)})`);
      if (!isScore(item.score)) err(`${at}.score`, `must be an integer between ${MIN_SCORE} and ${MAX_SCORE} (got ${JSON.stringify(item.score)})`);
    });
  }

  // combos
  if (!Array.isArray(scenario.combos)) err('combos', 'required array');
  else {
    const seenSets = new Map();
    scenario.combos.forEach((combo, i) => {
      const at = `combos[${i}]`;
      if (!isObject(combo)) return err(at, 'must be an object');
      let comboOk = false;
      if (!Array.isArray(combo.items)) err(`${at}.items`, 'required array');
      else {
        comboOk = true;
        if (combo.items.length < 2 || combo.items.length > 3) {
          err(`${at}.items`, `must contain 2 or 3 items (found ${combo.items.length})`);
          comboOk = false;
        }
        if (new Set(combo.items).size !== combo.items.length) {
          err(`${at}.items`, 'contains duplicate ids');
          comboOk = false;
        }
        for (const id of combo.items) {
          if (!itemIds.has(id)) {
            err(`${at}.items`, `unknown item id ${JSON.stringify(id)} (not in this scenario's items)`);
            comboOk = false;
          }
        }
      }
      if (!isScore(combo.score) || combo.score === 0) {
        err(`${at}.score`, `must be a non-zero integer between ${MIN_SCORE} and ${MAX_SCORE} (got ${JSON.stringify(combo.score)})`);
      }
      if (!isText(combo.label)) err(`${at}.label`, 'required non-empty string');
      if (!isText(combo.description)) err(`${at}.description`, 'required: explain concretely why this bonus/malus exists');
      else {
        const len = combo.description.trim().length;
        if (len < COMBO_DESC_MIN || len > COMBO_DESC_MAX) {
          err(`${at}.description`, `must be ${COMBO_DESC_MIN}-${COMBO_DESC_MAX} characters (found ${len})`);
        }
        const norm = normalize(combo.description);
        if (GENERIC_COMBO_PATTERNS.some((re) => re.test(norm))) {
          err(`${at}.description`, `too generic ("${combo.description}"): explain why`);
        } else if (isText(combo.label) && normalize(combo.label) === norm) {
          err(`${at}.description`, 'must not repeat the label: explain why the bonus/malus exists');
        }
      }
      if (comboOk) {
        const key = [...combo.items].sort().join('|');
        if (seenSets.has(key)) err(`${at}.items`, `same set of items as combos[${seenSets.get(key)}]`);
        else seenSets.set(key, i);
      }
    });
  }
  return errors;
}

/**
 * Non-blocking warnings for the writing guidelines of GAME_DESIGN 5.2. Pure and tolerant of malformed
 * input (structural problems are validateScenario's job); it never changes the validation result.
 * @param {unknown} scenario
 * @returns {string[]} readable warnings (empty = guidelines met)
 */
export function lintScenario(scenario) {
  const warnings = [];
  if (!isObject(scenario)) return warnings;
  if (Array.isArray(scenario.items)) {
    const items = scenario.items.filter(isObject);
    const scores = items.map((it) => it.score).filter((n) => typeof n === 'number');
    const negatives = scores.filter((n) => n < 0).length;
    const strong = scores.filter((n) => n >= STRONG_SCORE).length;
    if (negatives < MIN_NEGATIVE_ITEMS) {
      warnings.push(`items: only ${negatives} item(s) with a negative score (guideline: at least ${MIN_NEGATIVE_ITEMS}, so "give it to the other" matters)`);
    }
    if (strong < MIN_STRONG_ITEMS) {
      warnings.push(`items: only ${strong} item(s) with score >= ${STRONG_SCORE} (guideline: at least ${MIN_STRONG_ITEMS})`);
    }
    scenario.items.forEach((it, i) => {
      if (isObject(it) && typeof it.image === 'string' && !COMMONS_IMAGE.test(it.image)) {
        warnings.push(`items[${i}].image: not a Wikimedia Commons URL (expected https://commons.wikimedia.org/wiki/Special:FilePath/...)`);
      }
    });
  }
  const accent = scenario.theme?.accent;
  if (typeof accent === 'string' && HEX_COLOR.test(accent) && accentNeedsFix(accent)) {
    warnings.push(`theme.accent: ${accent} is too dark, pale or grey for the green table; the game shows ${legibleAccent(accent).accent} instead (prefer a saturated mid-tone)`);
  }
  if (Array.isArray(scenario.combos) && (scenario.combos.length < COMBO_COUNT_MIN || scenario.combos.length > COMBO_COUNT_MAX)) {
    warnings.push(`combos: ${scenario.combos.length} combo(s) (guideline: ${COMBO_COUNT_MIN}-${COMBO_COUNT_MAX})`);
  }
  return warnings;
}

/**
 * Validate scenarios/index.json against the files found on disk.
 * @param {unknown} index parsed index.json
 * @param {{ files?: string[], scenarios?: Record<string, unknown> }} ctx
 *   files: names of the *.json files in scenarios/ (index.json is ignored);
 *   scenarios: parsed content by file name (used to check id/title/emoji consistency)
 * @returns {string[]}
 */
export function validateIndex(index, { files = [], scenarios = {} } = {}) {
  const errors = [];
  const err = (field, msg) => errors.push(`${field}: ${msg}`);
  if (!isObject(index) || !Array.isArray(index.scenarios)) return ['scenarios: index must be an object with a "scenarios" array'];

  const listed = new Set();
  const ids = new Set();
  index.scenarios.forEach((entry, i) => {
    const at = `scenarios[${i}]`;
    if (!isObject(entry)) return err(at, 'must be an object');
    if (!isText(entry.id)) err(`${at}.id`, 'required non-empty string');
    else if (ids.has(entry.id)) err(`${at}.id`, `duplicate scenario id "${entry.id}"`);
    else ids.add(entry.id);
    if (!isText(entry.title)) err(`${at}.title`, 'required non-empty string');
    if (!isText(entry.emoji)) err(`${at}.emoji`, 'required non-empty string');
    if (!isText(entry.file)) return err(`${at}.file`, 'required non-empty string');
    if (isText(entry.id) && entry.file !== `${entry.id}.json`) {
      err(`${at}.file`, `"${entry.file}" must be "${entry.id}.json"`);
    }
    listed.add(entry.file);
    if (!files.includes(entry.file)) return err(`${at}.file`, `file "${entry.file}" not found in scenarios/`);
    const sc = scenarios[entry.file];
    if (isObject(sc)) {
      if (sc.id !== entry.id) err(`${at}.id`, `"${entry.id}" differs from id in ${entry.file} ("${sc.id}")`);
      if (sc.title !== entry.title) err(`${at}.title`, `"${entry.title}" differs from title in ${entry.file} ("${sc.title}")`);
      if (sc.emoji !== entry.emoji) err(`${at}.emoji`, `"${entry.emoji}" differs from emoji in ${entry.file} ("${sc.emoji}")`);
    }
  });
  for (const f of files) {
    if (f !== 'index.json' && !listed.has(f)) err('scenarios', `orphan file "${f}" is not listed in index.json`);
  }
  return errors;
}

/**
 * Check that every URL answers 200 with an image/* content-type.
 * HEAD first, GET as fallback. Follows redirects, has a timeout, at most `concurrency` requests in flight.
 * HTTP 429/503 (rate limit, e.g. Wikimedia Commons) is retried up to `retries` times, waiting Retry-After
 * seconds when given, otherwise an exponential backoff starting at `backoffMs`.
 * @returns {Promise<Map<string,string>>} url -> error message (only failures)
 */
export async function checkImageUrls(urls, { fetchImpl = fetch, concurrency = 2, timeoutMs = 15000, userAgent = 'scenario-validator/1.0', retries = 4, backoffMs = 2000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const unique = [...new Set(urls)];
  const failures = new Map();
  const attempt = async (url, method) => {
    const res = await fetchImpl(url, {
      method,
      redirect: 'follow',
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (method === 'GET') await res.body?.cancel?.().catch(() => {});
    if (res.status === 429 || res.status === 503) {
      const after = Number(res.headers.get('retry-after'));
      return { retryAfterMs: Number.isFinite(after) && after > 0 ? after * 1000 : null, message: `HTTP ${res.status}` };
    }
    if (res.status !== 200) return `HTTP ${res.status}`;
    const type = res.headers.get('content-type') ?? '';
    if (!/^image\//i.test(type)) return `content-type "${type}" is not image/*`;
    return null;
  };
  const tryOnce = async (url, method) => {
    for (let i = 0; ; i++) {
      let problem;
      try {
        problem = await attempt(url, method);
      } catch (e) {
        return `${e.name}: ${e.message}`;
      }
      if (!problem || typeof problem === 'string') return problem;
      if (i >= retries) return `${problem.message} (rate limited, gave up after ${retries} retries)`;
      await sleep(problem.retryAfterMs ?? backoffMs * 2 ** i);
    }
  };
  const check = async (url) => {
    let problem = await tryOnce(url, 'HEAD');
    if (problem) problem = await tryOnce(url, 'GET');
    if (problem) failures.set(url, problem);
  };
  let next = 0;
  const worker = async () => {
    while (next < unique.length) await check(unique[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, worker));
  return failures;
}

/**
 * Validates a whole scenarios directory (URL ending with "/").
 * @returns {Promise<{ errors: Map<string, string[]>, warnings: Map<string, string[]>, count: number }>}
 *   errors and warnings keyed by file label (warnings come from lintScenario and are never errors)
 */
export async function validateDirectory(dirUrl, { checkImages = false, fetchImpl } = {}) {
  const errors = new Map();
  const warnings = new Map();
  const add = (label, list) => {
    if (list.length) errors.set(label, [...(errors.get(label) ?? []), ...list]);
  };
  const parsed = {};
  const names = (await readdir(dirUrl)).filter((n) => n.endsWith('.json')).sort();
  const files = names.filter((n) => n !== 'index.json');

  let index = null;
  if (!names.includes('index.json')) add('scenarios/index.json', ['file not found']);
  else {
    try {
      index = JSON.parse(await readFile(new URL('index.json', dirUrl), 'utf8'));
    } catch (e) {
      add('scenarios/index.json', [`invalid JSON: ${e.message}`]);
    }
  }
  for (const name of files) {
    try {
      parsed[name] = JSON.parse(await readFile(new URL(name, dirUrl), 'utf8'));
    } catch (e) {
      add(`scenarios/${name}`, [`invalid JSON: ${e.message}`]);
      continue;
    }
    add(`scenarios/${name}`, validateScenario(parsed[name], { fileName: name }));
    const lint = lintScenario(parsed[name]);
    if (lint.length) warnings.set(`scenarios/${name}`, lint);
  }
  if (index) add('scenarios/index.json', validateIndex(index, { files, scenarios: parsed }));

  if (checkImages) {
    const refs = [];
    for (const [name, sc] of Object.entries(parsed)) {
      (Array.isArray(sc?.items) ? sc.items : []).forEach((item, i) => {
        if (isHttpsUrl(item?.image)) refs.push({ name, field: `items[${i}].image`, url: item.image });
      });
    }
    const failures = await checkImageUrls(refs.map((r) => r.url), { fetchImpl });
    for (const r of refs) {
      if (failures.has(r.url)) add(`scenarios/${r.name}`, [`${r.field}: ${failures.get(r.url)} (${r.url})`]);
    }
  }
  return { errors, warnings, count: files.length };
}

async function main() {
  const checkImages = process.argv.includes('--check-images');
  const dir = process.env.SCENARIOS_DIR
    ? pathToFileURL(process.env.SCENARIOS_DIR.replace(/\/?$/, '/'))
    : new URL('../scenarios/', import.meta.url);
  const { errors, warnings, count } = await validateDirectory(dir, { checkImages });
  let warningCount = 0;
  for (const [label, list] of warnings) {
    console.warn(label);
    for (const w of list) {
      console.warn(`  - warning: ${w}`);
      warningCount++;
    }
  }
  const warned = warningCount ? `, ${warningCount} warning(s)` : '';
  if (errors.size === 0) {
    console.log(`validate: ${count} scenario(s) OK${checkImages ? ' (images checked)' : ''}${warned}`);
    return;
  }
  let total = 0;
  for (const [label, list] of errors) {
    console.error(label);
    for (const e of list) {
      console.error(`  - ${e}`);
      total++;
    }
  }
  console.error(`validate: ${total} error(s) in ${errors.size} file(s)${warned}`);
  process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
