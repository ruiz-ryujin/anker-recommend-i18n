import type { Lang } from './locales.ts';
import { ja, type Messages } from './ja/ui.ts';
import { makeTx, mergeDicts, type Dict, type Rule, type Tx } from './translate.ts';

/** 1つの言語の一式：画面の文言（t）と、日本語の文を訳す関数（tx） */
export interface Pack { lang: Lang; t: Messages; tx: Tx }

export const JA_PACK: Pack = { lang: 'ja', t: ja, tx: (s) => s ?? '' };

// 言語ごとのファイル（日本語以外）。使う時に読み込む（最初の表示を重くしない）
const UI = import.meta.glob<Messages>('./*/ui.ts', { import: 'default' });
const PHRASES = import.meta.glob<Rule[]>('./*/phrases.ts', { import: 'default' });
const DATA = import.meta.glob<Dict>('./*/data/*.json', { import: 'default' });

export interface LoadedParts { t: Messages; rules: Rule[]; dict: Dict }

export async function loadParts(lang: Lang): Promise<LoadedParts | null> {
  if (lang === 'ja') return null;
  const ui = UI[`./${lang}/ui.ts`];
  if (!ui) return null;
  const files = Object.entries(DATA).filter(([k]) => k.startsWith(`./${lang}/data/`)).sort(([a], [b]) => a.localeCompare(b));
  const [t, rules, dicts] = await Promise.all([ui(), PHRASES[`./${lang}/phrases.ts`]?.() ?? Promise.resolve([]), Promise.all(files.map(([, f]) => f()))]);
  return { t, rules, dict: mergeDicts(dicts) };
}

export async function loadPack(lang: Lang, missing?: Set<string>): Promise<Pack> {
  const parts = await loadParts(lang);
  if (!parts) return JA_PACK;
  return { lang, t: parts.t, tx: makeTx(parts.dict, parts.rules, missing) };
}
