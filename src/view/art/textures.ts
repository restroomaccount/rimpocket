import { Texture } from 'pixi.js';
import { TERRAINS } from '../../data/terrain';
import { CROPS } from '../../data/crops';
import { ITEMS, unpackDef } from '../../data/items';
import { buildArtKey, buildSvg, gearSvg, stuffArtKey } from './icons';
import {
  ANIMAL_ART, BUILD, DECOR, FILTH_ART, ITEM_ART, MONSTER, TERRAIN_VARIANTS, bushSvg, cropSvg, packSvg, terrainSvg, treeSvg,
} from './svg';

export const TREE_STYLES = ['round', 'pine', 'palm'];

const tex = new Map<string, Texture>();
const lazyTex = new Map<string, Texture | null>();
let lazyCount = 0;
/** 後から作った絵の数（増えたら描き直す） */
export function lazyTexVersion(): number {
  return lazyCount;
}

/**
 * 読み込み済みテクスチャ（なければ白）。材質で塗り分けた絵（`b:キー@既定>材質`）は
 * 必要になったときに作る（できるまでは Texture.EMPTY）
 */
export function T(key: string): Texture {
  const t = tex.get(key);
  if (t) return t;
  if (key.includes('@')) {
    const lt = lazyTex.get(key);
    if (lt) return lt;
    if (lt === undefined) {
      lazyTex.set(key, null);
      const s = key.startsWith('b:') ? buildSvg(key.slice(2)) : key.startsWith('i:') ? packedSvg(key.slice(2)) : undefined;
      if (s) load(s).then((tx) => lazyTex.set(key, tx), () => lazyTex.set(key, Texture.WHITE)).finally(() => lazyCount++);
      else lazyTex.set(key, Texture.WHITE);
    }
    return Texture.EMPTY;
  }
  return Texture.WHITE;
}
export function hasT(key: string): boolean {
  return tex.has(key);
}

/** 材質つきの梱包品の絵（`pack_椅子@材質`） */
function packedSvg(k: string): string | undefined {
  const at = k.indexOf('@');
  const packed = unpackDef(k.slice(0, at));
  if (!packed) return gearSvg(k.slice(0, at), k.slice(at + 1));
  const s = buildSvg(stuffArtKey(packed, buildArtKey(packed), k.slice(at + 1)));
  return s && packSvg(s);
}

/** すべての素材のSVG（キー → SVG文字列） */
function allSvgs(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of TERRAINS) for (let v = 0; v < TERRAIN_VARIANTS; v++) out[`t:${t.key}:${v}`] = terrainSvg(t.key, v);
  for (const [k, s] of Object.entries(DECOR)) out[`d:${k}`] = s;
  for (const st of TREE_STYLES) for (let v = 0; v < 4; v++) out[`tree:${st}:${v}`] = treeSvg(st, v);
  out['bush:0'] = bushSvg(false);
  out['bush:1'] = bushSvg(true);
  for (const c of CROPS) for (let s = 0; s < 4; s++) out[`crop:${c.key}:${s}`] = cropSvg(c.key, s);
  for (const [k, s] of Object.entries(BUILD)) out[`b:${k}`] = s;
  for (const [k, s] of Object.entries(ITEM_ART)) out[`i:${k}`] = s;
  for (const [k, s] of Object.entries(FILTH_ART)) out[`f:${k}`] = s;
  for (const it of ITEMS) {
    const packed = unpackDef(it.key);
    if (packed) out[`i:${it.key}`] = packSvg(BUILD[buildArtKey(packed)]);
  }
  for (const [k, s] of Object.entries(MONSTER)) out[`m:${k}`] = s;
  for (const [k, s] of Object.entries(ANIMAL_ART)) out[`a:${k}`] = s;
  return out;
}

/** SVG を res 倍の解像度で画像化してテクスチャにする */
function load(svgText: string, res = 2): Promise<Texture> {
  const s = svgText.replace(/width="(\d+)" height="(\d+)"/, (_, w, h) => `width="${w * res}" height="${h * res}"`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
  return img.decode().then(() => Texture.from(img));
}

let loading: Promise<void> | null = null;
export function loadArt(): Promise<void> {
  loading ??= (async () => {
    const entries = Object.entries(allSvgs());
    const texes = await Promise.all(entries.map(([, s]) => load(s).catch(() => Texture.WHITE)));
    entries.forEach(([k], i) => tex.set(k, texes[i]));
  })();
  return loading;
}

/** 人型キャラの解像度（拡大しても粗くならないように高め。縮めたときのちらつきはミップマップで抑える） */
export const CHAR_RES = 6;
const charTex = new Map<string, Texture | null>();
/** 最後に使った時刻（ms）。しばらく使われていない絵は捨てる（襲撃のたびに増え続けないように） */
const charUsed = new Map<string, number>();
const CHAR_KEEP_MS = 30_000;
let charPruneAt = 0;

/**
 * 人型キャラのテクスチャ（見た目ごとに必要になったときに作ってキャッシュ）。
 * できるまでは空のテクスチャを返す（次のフレーム以降に差し替わる）。毎フレーム呼ばれる前提で、
 * CHAR_KEEP_MS 使われなかった絵は捨てる（また要るようになれば作り直す）。
 */
export function charT(key: string, make: () => string): Texture {
  const now = performance.now();
  charUsed.set(key, now);
  if (now > charPruneAt) pruneCharT(now);
  const t = charTex.get(key);
  if (t) return t;
  if (t === undefined) {
    charTex.set(key, null);
    load(make(), CHAR_RES).then(
      (tx) => {
        tx.source.autoGenerateMipmaps = true;
        if (charTex.get(key) === null) charTex.set(key, tx);
        else tx.destroy(true); // 待っている間に捨てられた
      },
      () => charTex.set(key, Texture.WHITE),
    );
  }
  return Texture.EMPTY;
}
function pruneCharT(now: number): void {
  charPruneAt = now + 10_000;
  for (const [k, at] of charUsed) {
    if (now - at < CHAR_KEEP_MS) continue;
    const t = charTex.get(k);
    if (t && t !== Texture.WHITE) t.destroy(true);
    charTex.delete(k);
    charUsed.delete(k);
  }
}
