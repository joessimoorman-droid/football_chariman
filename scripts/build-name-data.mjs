#!/usr/bin/env node
// Builds src/game/nameData/onomaverse.json from the Onomaverse name datasets.
//
// Names data from Onomaverse (https://onomaverse.com/datasets), licensed CC BY 4.0.
// See data/onomaverse/ for the licence, the upstream NOTICE and the list of changes.
//
// The game never fetches names at runtime: this script turns the release CSVs
// into one compact JSON file that is bundled with the game.
//
// Usage (download the three CSVs from the v2026.10 release first):
//   node scripts/build-name-data.mjs <given-name-frequency.csv> <surname-frequency.csv> <name-gender-inference.csv>
//
// Release: https://github.com/onomaverse/datasets/releases/tag/v2026.10

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATASET_VERSION = 'v2026.10';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'game', 'nameData', 'onomaverse.json');

// The 8 playable nations, then the countries "Rest of World" players come from.
const MAIN = ['GB', 'ES', 'DE', 'IT', 'FR', 'NL', 'PT', 'BE'];
const ROW = [
  'BR', 'AR', 'UY', 'CO', 'MX', 'CL', 'PE', 'US', 'CA', 'IE', 'CH', 'AT', 'DK', 'SE', 'NO', 'FI',
  'PL', 'CZ', 'HR', 'GR', 'AL', 'TR', 'RU', 'NG', 'GH', 'CM', 'ZA', 'MA', 'DZ', 'TN', 'EG',
];
const CAPS = {
  main: { m: 500, f: 150, s: 700 },
  row: { m: 120, f: 30, s: 150 },
};
// Countries with fewer usable names than this are left to the fallback pools.
const MIN_MALE = 40;
const MIN_SURNAMES = 30;
// Shares below this (20 per million) are mostly spill-over noise from other countries.
const MIN_SHARE = 2e-5;

// Origins that count as local for a country. Anything else is still kept (these
// are real populations) but weighted down, because the data's long tail is
// noisy and smoothing would otherwise lift it. An empty origin counts as local.
const COMMON_ORIGINS = ['hebrew', 'greek', 'latin', 'germanic', 'biblical', 'aramaic', 'norse', 'christian', 'roman', 'european', 'multicultural'];
const LOCAL_ORIGINS = {
  GB: ['english', 'welsh', 'scottish', 'irish', 'gaelic', 'celtic', 'cornish', 'norman', 'anglo', 'british', 'french'],
  ES: ['spanish', 'castilian', 'catalan', 'basque', 'galician', 'iberian', 'asturian', 'andalusian'],
  DE: ['german', 'frisian', 'austrian', 'dutch', 'slavic', 'sorbian', 'prussian', 'bavarian', 'swabian', 'yiddish', 'ashkenaz'],
  IT: ['italian', 'sicilian', 'sardinian', 'neapolitan', 'venetian', 'lombard', 'tuscan', 'friulian', 'ligurian', 'calabrian', 'apulian', 'piedmont'],
  FR: ['french', 'breton', 'occitan', 'provenç', 'provenc', 'norman', 'alsatian', 'basque', 'corsican', 'gaulish', 'frankish', 'celtic'],
  NL: ['dutch', 'frisian', 'flemish', 'low german'],
  PT: ['portuguese', 'galician', 'iberian'],
  BE: ['dutch', 'flemish', 'french', 'walloon', 'belgian', 'frisian', 'german'],
};
const FOREIGN_FACTOR = 0.35;
// A name 40 times more common in another country counts as foreign here.
const SPILL_RATIO = 40;
// Foreign names rarer than this (100 per million) are dropped in the playable nations.
const MAIN_FOREIGN_MIN = 1e-4;

// Obvious data errors in the top of a country's list (a name from another
// language that sits far too high, or a fragment).
const BLOCK = {
  IT: { s: ['Mariño'] },
  DE: { s: ['Bruder'] },
  BR: { s: ['Sillva', 'Santtos'] },
};

// Bare particles and fragments that turn up as "surnames".
const PARTICLES = new Set(['ben', 'bin', 'ibn', 'abu', 'al', 'el', 'de', 'del', 'della', 'van', 'von', 'da', 'di', 'du', 'le', 'la', 'mac', 'mc', 'o', 'dos', 'das', 'do', 'der', 'den', 'ter', 'ten', 'st', 'saint']);

// Mixed-gender names: the global inference is skewed by the biggest country
// (Andrea is male in Italy, female elsewhere), so a few countries say what they mean.
const GENDER_OVERRIDES = {
  IT: { M: ['Andrea', 'Simone', 'Nicola', 'Michele', 'Gabriele', 'Daniele', 'Emanuele', 'Raffaele', 'Luca', 'Mattia', 'Elia', 'Gioele', 'Samuele', 'Manuele', 'Felice', 'Fiore'] },
  FR: { M: ['Jean', 'Dominique', 'Claude', 'Camille', 'Pascal', 'Maxime'], F: ['Simone', 'Andrea', 'Nicola', 'Michèle'] },
  BE: { M: ['Jean', 'Dominique', 'Claude', 'Maxime'], F: ['Simone', 'Andrea', 'Nicola', 'Michèle'] },
  DE: { F: ['Simone', 'Andrea', 'Nicola', 'Michèle', 'Kim'] },
  NL: { F: ['Simone', 'Andrea', 'Nicola', 'Michèle', 'Kim'] },
  GB: { F: ['Simone', 'Andrea', 'Nicola', 'Michèle', 'Jean', 'Kim'] },
  ES: { M: ['José'], F: ['Andrea', 'Simone'] },
  PT: { M: ['José'], F: ['Andrea', 'Simone'] },
};

// Accents the source drops for some countries ("Jose", "Garcia").
const ACCENTS_ES = {
  Jose: 'José', Jesus: 'Jesús', Angel: 'Ángel', Ruben: 'Rubén', Adrian: 'Adrián', Ivan: 'Iván', Oscar: 'Óscar', Victor: 'Víctor',
  Raul: 'Raúl', Sebastian: 'Sebastián', Nicolas: 'Nicolás', Andres: 'Andrés', Tomas: 'Tomás', Joaquin: 'Joaquín', Julian: 'Julián',
  Ramon: 'Ramón', Agustin: 'Agustín', Martin: 'Martín', Alvaro: 'Álvaro', Hector: 'Héctor', Fermin: 'Fermín', German: 'Germán',
  Simon: 'Simón', Benjamin: 'Benjamín', Cesar: 'César', Efrain: 'Efraín', Fabian: 'Fabián', Damian: 'Damián',
  Cristian: 'Cristian', Gaston: 'Gastón', Ines: 'Inés', Maria: 'María', Lucia: 'Lucía', Monica: 'Mónica', Veronica: 'Verónica',
  Angela: 'Ángela', Sofia: 'Sofía', Raquel: 'Raquel', Beatriz: 'Beatriz', Elias: 'Elías', Matias: 'Matías', Tobias: 'Tobías',
  Lazaro: 'Lázaro', Inigo: 'Íñigo', Aitor: 'Aitor', Ismael: 'Ismael', Jonatan: 'Jonatán', Rodrigo: 'Rodrigo', Ruth: 'Ruth',
  Garcia: 'García', Rodriguez: 'Rodríguez', Lopez: 'López', Fernandez: 'Fernández', Martinez: 'Martínez', Perez: 'Pérez',
  Gomez: 'Gómez', Jimenez: 'Jiménez', Hernandez: 'Hernández', Sanchez: 'Sánchez', Gonzalez: 'González', Diaz: 'Díaz',
  Alvarez: 'Álvarez', Ramirez: 'Ramírez', Dominguez: 'Domínguez', Vazquez: 'Vázquez', Gutierrez: 'Gutiérrez', Suarez: 'Suárez',
  Marin: 'Marín', Cortes: 'Cortés', Mendez: 'Méndez', Nunez: 'Núñez', Nuñez: 'Núñez', Benitez: 'Benítez', Gimenez: 'Giménez',
  Marquez: 'Márquez', Leon: 'León', Duran: 'Durán', Roman: 'Román', Diez: 'Díez', Rios: 'Ríos', Ibañez: 'Ibáñez', Ibanez: 'Ibáñez',
  Sainz: 'Sainz', Velazquez: 'Velázquez', Andujar: 'Andújar', Galvez: 'Gálvez', Chavez: 'Chávez',
  Valdes: 'Valdés', Ordoñez: 'Ordóñez', Ordonez: 'Ordóñez', Peña: 'Peña', Pena: 'Peña', Muñoz: 'Muñoz', Munoz: 'Muñoz',
  Bermudez: 'Bermúdez', Lozano: 'Lozano', Sosa: 'Sosa', Avila: 'Ávila', Aviles: 'Avilés', Beltran: 'Beltrán', Calderon: 'Calderón',
  Colon: 'Colón', Corbalan: 'Corbalán', Escudero: 'Escudero', Estevez: 'Estévez', Garces: 'Garcés', Guzman: 'Guzmán',
  Jaen: 'Jaén', Lujan: 'Luján', Mejia: 'Mejía', Montañez: 'Montañez', Muñiz: 'Muñiz', Ochoa: 'Ochoa', Pelaez: 'Peláez',
  Quinones: 'Quiñones', Tellez: 'Téllez', Yañez: 'Yáñez', Yanez: 'Yáñez', Zuñiga: 'Zúñiga', Zuniga: 'Zúñiga',
  Rincon: 'Rincón', Murcia: 'Murcia', Velez: 'Vélez', Alarcon: 'Alarcón', Asensio: 'Asensio', Concepcion: 'Concepción',
  Ascension: 'Ascensión', Encarnacion: 'Encarnación', Asuncion: 'Asunción',
};
const ACCENTS_PT = {
  Jose: 'José', Joao: 'João', Antonio: 'António', Luis: 'Luís', Goncalo: 'Gonçalo', Simao: 'Simão', Sergio: 'Sérgio',
  Fabio: 'Fábio', Vitor: 'Vítor', Ruben: 'Rúben', Andre: 'André', Helder: 'Hélder', Tomas: 'Tomás', Mario: 'Mário',
  Flavio: 'Flávio', Claudio: 'Cláudio', Marcio: 'Márcio', Sebastiao: 'Sebastião', Estevao: 'Estêvão', Valter: 'Valter',
  Ines: 'Inês', Monica: 'Mónica', Barbara: 'Bárbara', Angela: 'Ângela', Patricia: 'Patrícia', Lucia: 'Lúcia', Vania: 'Vânia',
  Goncalves: 'Gonçalves', Magalhaes: 'Magalhães', Guimaraes: 'Guimarães', Simoes: 'Simões', Damiao: 'Damião', Brandao: 'Brandão',
  Romao: 'Romão', Leitao: 'Leitão', Assuncao: 'Assunção', Conceicao: 'Conceição', Araujo: 'Araújo', Lourenco: 'Lourenço',
  Falcao: 'Falcão', Galvao: 'Galvão', Juliao: 'Julião', Adao: 'Adão', Loureiro: 'Loureiro', Gusmao: 'Gusmão', Ribeiro: 'Ribeiro',
  Mendonca: 'Mendonça', Franca: 'França', Patricio: 'Patrício', Nobrega: 'Nóbrega', Sa: 'Sá', Antao: 'Antão', Fernao: 'Fernão',
};
const ACCENTS_FR = {
  Jose: 'José', Stephane: 'Stéphane', Frederic: 'Frédéric', Francois: 'François', Andre: 'André', Jerome: 'Jérôme', Gerard: 'Gérard',
  Remi: 'Rémi', Cedric: 'Cédric', Herve: 'Hervé', Theo: 'Théo', Leo: 'Léo', Raphael: 'Raphaël', Mickael: 'Mickaël',
  Gaetan: 'Gaëtan', Joel: 'Joël', Noel: 'Noël', Loic: 'Loïc', Benoit: 'Benoît', Jeremy: 'Jérémy', Sebastien: 'Sébastien',
  Gregory: 'Grégory', Jeremie: 'Jérémie', Valery: 'Valéry', Rene: 'René', Regis: 'Régis', Celestin: 'Célestin',
  Stephanie: 'Stéphanie', Valerie: 'Valérie', Celine: 'Céline', Helene: 'Hélène', Melanie: 'Mélanie', Elodie: 'Élodie',
  Emilie: 'Émilie', Aurelie: 'Aurélie', Severine: 'Séverine', Veronique: 'Véronique', Genevieve: 'Geneviève', Chloe: 'Chloé',
  Lea: 'Léa', Zoe: 'Zoé', Ophelie: 'Ophélie', Amelie: 'Amélie', Noemie: 'Noémie', Clemence: 'Clémence', Frederique: 'Frédérique',
  Lefevre: 'Lefèvre', Lemaitre: 'Lemaître', Leveque: 'Lévêque', Benard: 'Bénard',
};
const SPANISH_SPEAKING = new Set(['ES', 'AR', 'UY', 'CO', 'MX', 'CL', 'PE']);
const FRENCH_SPEAKING = new Set(['FR', 'BE', 'CH']);
// Italian surnames with an apostrophe that the source writes as one word.
const IT_APOSTROPHE = /^D(angelo|amico|agostino|ambrosio|alessandro|andrea|auria|amato|onofrio|amore|alessio|errico|antonio|urso|alterio|elia|orazio|arrigo|antuono|ambra|avino|aloia|aniello|ascenzo|adamo|agata|aprile|arienzo|oria)$/;
// Dutch name particles, written in lower case after a first name ("Daan van Dijk").
const NL_PARTICLES = new Set(['van', 'de', 'den', 'der', 'het', "'t", 'te', 'ter', 'ten', 'in', 'op', 'onder', 'uit', 'aan', 'bij', 'voor']);

// ---------- CSV ----------

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// ---------- cleaning ----------

const LATIN = /^[\p{Script=Latin}][\p{Script=Latin}\p{M}' .-]*$/u;

function titleWord(w) {
  return w
    .split('-')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))
    .join('-');
}

function tidy(raw) {
  let n = raw.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/’/g, "'");
  if (!LATIN.test(n)) return null;
  if (/\./.test(n)) return null; // initials
  // Shouting or all lower case: title-case it.
  if (n === n.toUpperCase() || n === n.toLowerCase()) n = n.split(' ').map(titleWord).join(' ');
  return n;
}

function fixForCountry(cc, name, kind) {
  let n = name;
  if (SPANISH_SPEAKING.has(cc)) n = n.split(' ').map((w) => ACCENTS_ES[w] ?? w).join(' ');
  if (cc === 'PT' || cc === 'BR') n = n.split(' ').map((w) => ACCENTS_PT[w] ?? w).join(' ');
  if (FRENCH_SPEAKING.has(cc)) n = n.split(' ').map((w) => ACCENTS_FR[w] ?? w).join(' ');
  if (cc === 'IT' && kind === 's') {
    const m = IT_APOSTROPHE.exec(n);
    if (m) n = `D'${m[1][0].toUpperCase()}${m[1].slice(1)}`;
  }
  if (cc === 'NL' && kind === 's') {
    const words = n.split(' ');
    for (let i = 0; i < words.length - 1 && NL_PARTICLES.has(words[i].toLowerCase()); i++) words[i] = words[i].toLowerCase();
    n = words.join(' ');
  }
  return n;
}

function isLocal(cc, origin) {
  const o = (origin ?? '').toLowerCase().trim();
  if (!o || !LOCAL_ORIGINS[cc]) return true;
  return [...COMMON_ORIGINS, ...LOCAL_ORIGINS[cc]].some((k) => o.includes(k));
}

// ---------- build ----------

/** Shares per million to two significant figures: plenty for weighting, and much smaller. */
function twoFigures(x) {
  if (x < 1) return 1;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1);
  return Math.round(x / p) * p;
}

function main() {
  const [givenPath, surnamePath, genderPath] = process.argv.slice(2);
  if (!givenPath || !surnamePath || !genderPath) {
    console.error('Usage: node scripts/build-name-data.mjs <given-name-frequency.csv> <surname-frequency.csv> <name-gender-inference.csv>');
    process.exit(1);
  }
  const pMale = new Map(parseCsv(readFileSync(genderPath, 'utf8')).map((r) => [r.name.normalize('NFC'), Number(r.p_male)]));
  const given = parseCsv(readFileSync(givenPath, 'utf8'));
  const surnames = parseCsv(readFileSync(surnamePath, 'utf8'));
  const countries = new Set([...MAIN, ...ROW]);

  /** cc -> kind -> name -> weight */
  const pools = new Map();
  const pool = (cc, kind) => {
    if (!pools.has(cc)) pools.set(cc, { m: new Map(), f: new Map(), s: new Map() });
    return pools.get(cc)[kind];
  };
  const add = (map, name, w) => map.set(name, (map.get(name) ?? 0) + w);
  /** Given-name shares per country, to spot given names posing as surnames. */
  const givenShare = new Map();

  // Each surname's biggest share in any country, to spot spill-over from
  // abroad (a name far more common elsewhere is weighted down like a foreign one).
  const maxSurname = new Map();
  for (const r of surnames) {
    const n = r.name.normalize('NFC');
    maxSurname.set(n, Math.max(maxSurname.get(n) ?? 0, Number(r.pct_in_country) || 0));
  }
  const maxGiven = new Map();
  for (const r of given) {
    const n = r.name.normalize('NFC');
    maxGiven.set(n, Math.max(maxGiven.get(n) ?? 0, Number(r.pct_in_country) || 0));
  }

  for (const r of given) {
    const cc = r.country_code;
    if (!countries.has(cc)) continue;
    const raw = tidy(r.name);
    if (!raw) continue;
    const name = fixForCountry(cc, raw, 'g');
    let pct = Number(r.pct_in_country);
    if (!(pct >= MIN_SHARE)) continue;
    const key = `${cc}|${name}`;
    const genders = r.gender.split(';');
    const prev = givenShare.get(key) ?? { pct: 0, female: true };
    givenShare.set(key, { pct: prev.pct + pct, female: prev.female && genders[0] === 'F' });
    const foreign = !isLocal(cc, r.origin) || pct * SPILL_RATIO < (maxGiven.get(r.name.normalize('NFC')) ?? 0);
    if (foreign && MAIN.includes(cc) && pct < MAIN_FOREIGN_MIN) continue;
    if (foreign) pct *= FOREIGN_FACTOR;
    if (pct < MIN_SHARE) continue;
    const over = GENDER_OVERRIDES[cc];
    let gender = null;
    if (over?.M?.includes(name) || over?.M?.includes(raw)) gender = 'M';
    else if (over?.F?.includes(name) || over?.F?.includes(raw)) gender = 'F';
    else if (genders.length === 1) gender = genders[0];
    else {
      const pm = pMale.get(r.name.normalize('NFC')) ?? 0.5;
      if (pm >= 0.9) gender = 'M';
      else if (pm <= 0.1) gender = 'F';
    }
    if (gender === 'M') add(pool(cc, 'm'), name, pct);
    else if (gender === 'F') add(pool(cc, 'f'), name, pct);
  }

  for (const r of surnames) {
    const cc = r.country_code;
    if (!countries.has(cc)) continue;
    const raw = tidy(r.name);
    if (!raw) continue;
    let pct = Number(r.pct_in_country);
    if (!(pct >= MIN_SHARE)) continue;
    const name = fixForCountry(cc, raw, 's');
    const words = name.split(' ');
    if (PARTICLES.has(name.toLowerCase())) continue;
    if (MAIN.includes(cc) && (name.replace(/[' -]/g, '').length <= 2 || !/[aeiouyàáâãäåèéêëìíîïòóôõöùúûüýÿæœ]/i.test(name))) continue;
    if (BLOCK[cc]?.s?.includes(name)) continue;
    // Spanish and Portuguese double surnames are built at runtime from single ones.
    if ((SPANISH_SPEAKING.has(cc) || cc === 'PT' || cc === 'BR') && words.length > 1 && !PARTICLES.has(words[0].toLowerCase())) continue;
    // A given name posing as a surname (Maria, Giuseppe, Miguel): drop it when
    // it is mostly used as a given name in this country, or is a women's name.
    const g = givenShare.get(`${cc}|${name}`);
    if (g && (g.pct > pct * 1.5 || (g.female && g.pct > pct * 0.3))) continue;
    // Rare here and a women's first name elsewhere (Caroline, Najwa): noise.
    if (pct < 1e-4 && (pMale.get(r.name.normalize('NFC')) ?? 1) <= 0.1) continue;
    const foreign = !isLocal(cc, r.origin) || pct * SPILL_RATIO < (maxSurname.get(r.name.normalize('NFC')) ?? 0);
    // In the playable nations, rare foreign surnames are mostly noise in the data's tail.
    if (foreign && MAIN.includes(cc) && pct < MAIN_FOREIGN_MIN) continue;
    if (foreign) pct *= FOREIGN_FACTOR;
    if (pct < MIN_SHARE) continue;
    add(pool(cc, 's'), name, pct);
  }

  const out = {
    source: 'Names data from Onomaverse (https://onomaverse.com/datasets), licensed CC BY 4.0',
    license: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
    dataset: `onomaverse/datasets ${DATASET_VERSION}: given-name-frequency, surname-frequency, name-gender-inference`,
    changes: 'Filtered to Latin script, cleaned and capped per country, accents restored, foreign-origin names weighted down. Weights are shares per million.',
    countries: {},
  };
  const report = [];
  for (const cc of [...MAIN, ...ROW]) {
    const p = pools.get(cc);
    if (!p) continue;
    const caps = MAIN.includes(cc) ? CAPS.main : CAPS.row;
    const encode = (map, cap) =>
      [...map.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, cap)
        .map(([n, w]) => `${n}:${twoFigures(w * 1e6)}`)
        .join('|');
    if (p.m.size < MIN_MALE || p.s.size < MIN_SURNAMES) {
      report.push(`${cc}: skipped (${p.m.size} male, ${p.s.size} surnames)`);
      continue;
    }
    out.countries[cc] = { m: encode(p.m, caps.m), f: encode(p.f, caps.f), s: encode(p.s, caps.s) };
    report.push(`${cc}: ${Math.min(p.m.size, caps.m)} male, ${Math.min(p.f.size, caps.f)} female, ${Math.min(p.s.size, caps.s)} surnames`);
  }
  writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(report.join('\n'));
  console.log(`Wrote ${OUT}`);
}

main();
