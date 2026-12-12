import { describe, expect, it } from 'vitest';
import { LOCALES } from '../src/i18n/locales.ts';
import { JA_PACK, loadPack, loadParts } from '../src/i18n/packs.ts';
import { ja } from '../src/i18n/ja/ui.ts';
import { catalog, catalogStrings, dynamicStrings } from '../scripts/i18n-strings.ts';
import { filterSort, countByCat, LIST_DEFAULT } from '../src/logic/list.ts';

const JP = /[ぁ-んァ-ヶ一-龠々〜「」（）、。・：＋／]/;
const { byCat, common } = catalogStrings();
const { dyn, labels } = dynamicStrings();
const ALL = [...new Set([...common, ...labels, ...dyn, ...Object.values(byCat).flatMap((s) => [...s])])];

describe('英語：お客さんの目に入る文がすべて訳されている', async () => {
  const missing = new Set<string>();
  const en = await loadPack('en', missing);
  const pairs = ALL.map((s) => [s, en.tx(s)] as const);

  it(`未訳0（対象 ${ALL.length} 文：商品データ・理由文・1位との違い・答えチップ）`, () => {
    expect([...missing]).toEqual([]);
  });
  it('訳に日本語の文字が残っていない', () => {
    expect(pairs.filter(([, e]) => JP.test(e)).map(([j, e]) => `${j} => ${e}`)).toEqual([]);
  });
  it('数値は原文のまま（原文の数字が訳にすべて入っている）', () => {
    const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => x.replace(/,/g, ''));
    // 英語で単語にした数（one, two…）と月名は数字に直して比べる
    const WORDS: Record<string, string> = { one: '1', once: '1', two: '2', both: '2', three: '3', four: '4', jan: '1', feb: '2', mar: '3', apr: '4', may: '5', jun: '6', jul: '7', july: '7', aug: '8', sep: '9', september: '9', oct: '10', nov: '11', dec: '12' };
    const enNums = (s: string) => [...nums(s), ...(s.toLowerCase().match(/[a-z]+/g) ?? []).map((w) => WORDS[w]).filter(Boolean)];
    // 訳で書き方が変わる数（例外として理由を書いて許す）
    const OK: Record<string, string> = {
      '1万円台前半のNC・LDAC（Space One）': '「1万円台」→「just over ¥10,000」',
      '10万円以下で水拭きまで（Omni C28）': '「10万円」→「¥100,000」',
      '安め：条件に合うのはこの1件': '「この1件」→「the only item」',
      '1ポートは最大100W': '「1ポート」→「per port」',
      '合計最大200W（1ポート最大100W）': '「1ポート」→「per port」',
      '合計最大250W（1ポート最大140W）': '「1ポート」→「per port」',
    };
    const bad = pairs.filter(([j, e]) => !OK[j] && nums(j).some((n) => !enNums(e).includes(n))).map(([j, e]) => `${j} => ${e}`);
    expect(bad).toEqual([]);
  });
  it('型番・規格名（英字の語）は原文のまま', () => {
    const words = (s: string) => s.match(/[A-Za-z][A-Za-z0-9.+\-/]*[A-Za-z0-9+]|[A-Za-z]/g) ?? [];
    // 英語の文にすると言い方が変わる略語（ON/OFF/OK は普通の語、PC はノートPC＝laptop、NC は noise cancelling と書くことがある）
    const SAME: Record<string, RegExp> = { ON: /on/i, OFF: /off/i, OK: /./, PC: /PC|laptop/i, NC: /NC|noise cancel/i, OS: /OS|runs/i };
    // 原文の店内向けメモ（調査の記号）は訳で言い換えた
    const SKIP = new Set(['Anker Japan公式ストアに無い（materials 調査で not_found）']);
    const has = (e: string, w: string) => e.includes(w) || (SAME[w]?.test(e) ?? false) || (/^(AC|USB-[AC])\d$/.test(w) && e.includes(`${w.slice(0, -1)} ×${w.slice(-1)}`));
    const bad = pairs.filter(([j, e]) => !SKIP.has(j) && words(j).some((w) => !has(e, w))).map(([j, e]) => `${j} => ${e}`);
    expect(bad).toEqual([]);
  });
  it('辞書のファイル同士で、同じ原文に違う訳が付いていない', async () => {
    const { mergeDicts } = await import('../src/i18n/translate.ts');
    const files = import.meta.glob<Record<string, string>>('../src/i18n/en/data/*.json', { import: 'default', eager: true });
    const conflicts: string[] = [];
    mergeDicts(Object.values(files), conflicts);
    expect(conflicts).toEqual([]);
  });
  it('商品名は訳さない（画面のコードで商品名を tx に通していない）', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = new URL('../src/', import.meta.url);
    const files = ['App.tsx', ...readdirSync(new URL('screens/', dir)).map((f) => `screens/${f}`), ...readdirSync(new URL('components/', dir)).map((f) => `components/${f}`)].filter((f) => f.endsWith('.tsx'));
    const hits = files.filter((f) => /tx\((p|a|x|item|top)\.name\)/.test(readFileSync(new URL(f, dir), 'utf8')));
    expect(hits).toEqual([]);
    expect(catalog.products.length).toBe(127);
  });
});

describe('画面の文言', () => {
  it('日本語は訳さない（元の接客ナビと同じ文）', () => {
    for (const s of ALL.slice(0, 200)) expect(JA_PACK.tx(s)).toBe(s);
    expect(JA_PACK.t).toBe(ja);
  });
  it('全言語に画面の文言がそろっていて、日本語以外に日本語の文字が無い', async () => {
    for (const l of LOCALES) {
      const parts = await loadParts(l.id);
      if (l.id === 'ja') { expect(parts).toBeNull(); continue; }
      expect(parts, l.id).not.toBeNull();
      const t = parts!.t;
      expect(Object.keys(t).sort()).toEqual(Object.keys(ja).sort());
      for (const [k, v] of Object.entries(t)) {
        const out = typeof v === 'function' ? String((v as (...a: unknown[]) => unknown)('2026-12-10', '2026-12-10', '2026-12-10')) : String(v);
        expect(JP.test(out), `${l.id}.${k}: ${out}`).toBe(false);
      }
    }
  });
  it('英語の日付・件数', async () => {
    const { t } = await loadPack('en');
    expect(t.outOfStock('2026-12-10')).toBe('Out of stock at the official store (as of Dec 10)');
    expect(t.selectMany(3)).toBe('Compare 3');
    expect(t.countUnit(1)).toBe(' item');
    expect(t.bandRange('¥5,000', '¥9,999')).toBe('¥5,000–¥9,999');
  });
});

describe('一覧の検索（英語表示）', async () => {
  const en = await loadPack('en');
  const extra = (p: { short: string }, c?: { name: string }) => `${en.tx(p.short)} ${c ? en.tx(c.name) : ''}`;
  it('英語のカテゴリ名・説明でも探せる', () => {
    const r = filterSort(catalog, { ...LIST_DEFAULT, q: 'power bank' }, extra);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.cat === 'battery' || /power bank/i.test(en.tx(p.short)))).toBe(true);
    expect(filterSort(catalog, { ...LIST_DEFAULT, q: 'robot vacuums' }, extra).every((p) => p.cat === 'vacuum')).toBe(true);
  });
  it('日本語の語・商品名でも引き続き探せる（英語表示でも）', () => {
    expect(filterSort(catalog, { ...LIST_DEFAULT, q: '充電器' }, extra).length).toBe(filterSort(catalog, { ...LIST_DEFAULT, q: '充電器' }).length);
    for (const p of catalog.products) expect(filterSort(catalog, { ...LIST_DEFAULT, q: p.name }, extra).some((x) => x.id === p.id), p.name).toBe(true);
  });
  it('チップの件数と結果の件数が合う', () => {
    const counts = countByCat(catalog, 'wireless', extra);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(filterSort(catalog, { ...LIST_DEFAULT, q: 'wireless' }, extra).length).toBe(total);
  });
});
