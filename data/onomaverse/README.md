# Onomaverse name data

People's names in the game (players, managers, staff) come from the Onomaverse Names Datasets.

> Names data from Onomaverse (https://onomaverse.com/datasets), licensed CC BY 4.0.

- Source: https://github.com/onomaverse/datasets, release `v2026.10` (DOI: https://doi.org/10.5281/zenodo.20797446)
- Datasets used: Global Given-Name Frequency, Global Surname Frequency, Given-Name Gender Inference
- Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (see [`LICENSE.txt`](LICENSE.txt)). The upstream [`NOTICE`](NOTICE) is kept here unchanged, as its Apache 2.0 terms ask.

## Changes made

The game bundles a derived file, [`src/game/nameData/onomaverse.json`](../../src/game/nameData/onomaverse.json), built by [`scripts/build-name-data.mjs`](../../scripts/build-name-data.mjs). Compared with the source data it:

- keeps only the 14 countries of the playable nations (Scotland uses Great Britain's names) and about 25 others used for "Rest of World" people;
- keeps names written in the Latin alphabet, fixes all-caps or all-lower-case spellings and restores accents the source drops for some countries (Jose → José, Garcia → García, Goncalves → Gonçalves, Dangelo → D'Angelo, Yilmaz → Yılmaz, Pawel → Paweł);
- writes Dutch name particles in lower case (van Dijk, de Jong), as the Dutch do after a first name;
- sorts given names into men's and women's lists using the recorded gender, the gender inference data and a few per-country corrections (Andrea is a man's name in Italy);
- drops fragments and obvious errors (bare particles, initials, given names listed as surnames, a few hand-picked entries) and names rarer than 20 per million;
- weights down names that are far more common in another country, or whose origin is foreign to the country, and in the playable countries drops the rare ones, because the data's long tail is noisy;
- for Czechia, Turkey, Norway, Greece, Austria and Poland, also drops surnames that show up across many countries' lists as a spill-over artifact, women's surname forms (Kowalska, Nováková; only men are generated), nicknames used as given names (Kuba, Tomek) and given names from other languages;
- for Czechia, Norway, Greece, Austria and Poland, where the source's lists are short or mostly noise once cleaned, adds common local surnames and men's given names by hand, weighted in list order from 60% of the country's most common name down to about 5% of it; these hand-added names are not from Onomaverse;
- caps each list (up to 500 men's names, 150 women's names and 700 surnames per playable country) and stores shares per million.

## Rebuilding

Download `given-name-frequency.csv`, `surname-frequency.csv` and `name-gender-inference.csv` from the release, then:

```bash
node scripts/build-name-data.mjs given-name-frequency.csv surname-frequency.csv name-gender-inference.csv
```
