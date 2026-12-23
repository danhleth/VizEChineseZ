// Proves the unit-test toolchain itself: `@/` alias, JSON imports, fake-indexeddb setup.
import { describe, expect, it } from 'vitest';
import { patterns, to } from '@/app/paths';
import { getUiLanguage, setUiLanguage } from '@/i18n';
import i18n from '@/i18n';

describe('test setup', () => {
  it('provides an in-memory IndexedDB', () => {
    expect(globalThis.indexedDB).toBeDefined();
    expect(globalThis.IDBKeyRange).toBeDefined();
  });

  it('resolves the @/ alias', () => {
    expect(patterns.today).toBe('/');
    expect(to.character('你')).toBe('/character/%E4%BD%A0');
  });
});

describe('i18n', () => {
  it('defaults to English and switches language at runtime', async () => {
    expect(getUiLanguage()).toBe('en');
    expect(i18n.t('nav.today')).toBe('Today');
    await setUiLanguage('vi');
    expect(getUiLanguage()).toBe('vi');
    expect(i18n.t('nav.today')).toBe('Hôm nay');
    await setUiLanguage('en');
  });
});
