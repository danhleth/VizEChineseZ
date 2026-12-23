// Translation completeness (T057, SC-009): every interface string exists in English and
// Vietnamese, with the plural forms each language needs, no empty values, and the same
// placeholders and markup in both — so switching language never leaves a key, a blank or a
// broken sentence on screen.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { namespaces, uiLanguages } from '@/i18n';

const localesDir = new URL('../../src/i18n/locales/', import.meta.url);

type Catalogue = Record<string, string>;

function flatten(value: unknown, prefix = '', out: Catalogue = {}): Catalogue {
  if (typeof value === 'string') {
    out[prefix] = value;
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out[prefix] = String(value); // caught below: not a string
  }
  return out;
}

function load(lang: string, ns: string): { flat: Catalogue; raw: unknown } {
  const raw: unknown = JSON.parse(readFileSync(new URL(`${lang}/${ns}.json`, localesDir), 'utf8'));
  return { flat: flatten(raw), raw };
}

const PLURAL = /_(zero|one|two|few|many|other)$/;
const pluralBase = (key: string) => key.replace(PLURAL, '');
const pluralForm = (key: string) => PLURAL.exec(key)?.[1];

/** The plural categories i18next uses for a language (from Intl), plus the optional `zero`. */
const required = (lang: string) => new Set(new Intl.PluralRules(lang).resolvedOptions().pluralCategories);

/** Keys with plural suffixes, grouped: base → forms present. */
function pluralGroups(cat: Catalogue): Map<string, Set<string>> {
  const groups = new Map<string, Set<string>>();
  for (const key of Object.keys(cat)) {
    const form = pluralForm(key);
    if (!form) continue;
    const base = pluralBase(key);
    groups.set(base, (groups.get(base) ?? new Set()).add(form));
  }
  return groups;
}

const placeholders = (s: string) => [...s.matchAll(/\{\{\s*([\w.]+)\s*(?:,[^}]*)?\}\}/g)].map((m) => m[1]!).sort();
const tags = (s: string) => [...s.matchAll(/<\/?(\d+)\s*\/?>/g)].map((m) => m[0].replace(/\s/g, '')).sort();

describe('i18n catalogues', () => {
  it('has a catalogue file for every namespace in every language, and nothing else', () => {
    for (const lang of uiLanguages) {
      const files = readdirSync(new URL(`${lang}/`, localesDir)).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
      expect(files.sort()).toEqual([...namespaces].sort());
    }
  });

  describe.each([...namespaces])('%s', (ns) => {
    const en = load('en', ns).flat;
    const vi = load('vi', ns).flat;
    const cats = { en, vi } as const;

    it('has the same keys in English and Vietnamese (plural forms aside)', () => {
      const plain = (cat: Catalogue) => [...new Set(Object.keys(cat).map(pluralBase))].sort();
      expect(plain(vi)).toEqual(plain(en));
      // A key is plural in both languages or in neither.
      expect([...pluralGroups(vi).keys()].sort()).toEqual([...pluralGroups(en).keys()].sort());
    });

    it('has exactly the plural forms each language needs', () => {
      for (const lang of uiLanguages) {
        const need = required(lang);
        for (const [base, forms] of pluralGroups(cats[lang])) {
          for (const form of need) expect(forms, `${lang} ${ns}:${base} needs _${form}`).toContain(form);
          for (const form of forms) {
            // `zero` is i18next's optional special case for count 0; every other form must be one
            // the language actually uses (Vietnamese has only `other`).
            if (form !== 'zero') expect(need, `${lang} ${ns}:${base}_${form} is not a ${lang} plural form`).toContain(form);
          }
        }
      }
      // The optional zero form is written in both languages or in neither.
      const zeros = (cat: Catalogue) => [...pluralGroups(cat)].filter(([, f]) => f.has('zero')).map(([b]) => b).sort();
      expect(zeros(vi)).toEqual(zeros(en));
    });

    it('has no empty or non-string values', () => {
      for (const lang of uiLanguages) {
        for (const [key, value] of Object.entries(cats[lang])) {
          expect(typeof load(lang, ns).raw, 'catalogue is an object').toBe('object');
          expect(value.trim(), `${lang} ${ns}:${key} is empty`).not.toBe('');
          expect(value, `${lang} ${ns}:${key} is not a string`).not.toMatch(/^(undefined|null|\[object Object\]|true|false|\d+)$/);
        }
      }
    });

    it('uses the same placeholders and markup in both languages', () => {
      const forBase = (cat: Catalogue, base: string) => Object.entries(cat).filter(([k]) => pluralBase(k) === base);
      for (const base of new Set(Object.keys(en).map(pluralBase))) {
        const enForms = forBase(en, base);
        const viForms = forBase(vi, base);
        // Plural keys: compare the `other` forms (one/zero may spell the number out: "1 mistake",
        // "No mistakes"), and no form may use a placeholder the other form lacks.
        const pick = (forms: [string, string][]) => (forms.find(([k]) => k.endsWith('_other')) ?? forms[0]!)[1];
        expect(placeholders(pick(viForms)), `${ns}:${base} placeholders`).toEqual(placeholders(pick(enForms)));
        expect(tags(pick(viForms)), `${ns}:${base} markup`).toEqual(tags(pick(enForms)));
        for (const [forms, lang] of [
          [enForms, 'en'],
          [viForms, 'vi'],
        ] as const) {
          const allowed = new Set([...placeholders(pick(forms)), 'count']);
          for (const [key, value] of forms) {
            for (const p of placeholders(value)) expect(allowed, `${lang} ${ns}:${key} uses {{${p}}}`).toContain(p);
          }
        }
      }
    });
  });
});
