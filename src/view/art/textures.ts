import { Texture } from 'pixi.js';
import { TERRAINS } from '../../data/terrain';
import { SPECIES } from '../../data/species';
import { CROPS } from '../../data/crops';
import { ITEMS, unpackDef } from '../../data/items';
import { buildArtKey } from './icons';
import { FACTIONS } from '../../data/factions';
import {
  ANIMAL_ART, BUILD, DECOR, FILTH_ART, ITEM_ART, MONSTER, TERRAIN_VARIANTS, bushSvg, cropSvg, hex, kemoBathSvg, kemoSvg, mix, packSvg, terrainSvg, treeSvg, type Look,
} from './svg';

/** 住人の服の色 */
export const OUTFITS = ['#d9822b', '#5a8ad8', '#6aa84f', '#c0507a', '#8a6ad0', '#3aa8a0'];
export const TREE_STYLES = ['round', 'pine', 'palm'];

const tex = new Map<string, Texture>();

/** 読み込み済みテクスチャ（なければ白） */
export function T(key: string): Texture {
  return tex.get(key) ?? Texture.WHITE;
}
export function hasT(key: string): boolean {
  return tex.has(key);
}

function look(species: string, outfit: string): Look {
  const sp = SPECIES.find((s) => s.key === species)!;
  return { species, skin: hex(sp.color), ear: hex(sp.earColor), hair: mix(sp.earColor, 0x000000, 0.12), outfit };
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
  for (const sp of SPECIES) {
    OUTFITS.forEach((o, i) => {
      out[`kemo:${sp.key}:${i}:0`] = kemoSvg(look(sp.key, o));
      out[`kemo:${sp.key}:${i}:1`] = kemoSvg(look(sp.key, o), { sleep: true });
      out[`kemo:${sp.key}:${i}:b`] = kemoSvg(look(sp.key, o), { back: true });
      out[`kemo:${sp.key}:${i}:s`] = kemoSvg(look(sp.key, o), { side: true });
    });
    out[`bath:${sp.key}`] = kemoBathSvg(look(sp.key, OUTFITS[0]));
    for (const [def, hood, mask, outfit] of [['bandit', '#5a3a30', '#2a2228', '#7a4a3a'], ['rogueMage', '#6a3ab0', '', '#4a2a80'], ['raider', '#2a2a34', '#c0543c', '#3a3440']] as const) {
      const lk = look(sp.key, outfit);
      for (const sl of [0, 1]) out[`foe:${sp.key}:${def}:${sl}`] = kemoSvg(lk, { hood, mask: mask || undefined, sleep: !!sl });
      out[`foe:${sp.key}:${def}:b`] = kemoSvg(lk, { hood, mask: mask || undefined, back: true });
      out[`foe:${sp.key}:${def}:s`] = kemoSvg(lk, { hood, mask: mask || undefined, side: true });
    }
    for (const f of FACTIONS) {
      out[`vis:${sp.key}:${f.key}`] = kemoSvg(look(sp.key, hex(f.color)), { pack: '#9a6a3a' });
      out[`vis:${sp.key}:${f.key}:b`] = kemoSvg(look(sp.key, hex(f.color)), { pack: '#9a6a3a', back: true });
      out[`vis:${sp.key}:${f.key}:s`] = kemoSvg(look(sp.key, hex(f.color)), { pack: '#9a6a3a', side: true });
    }
  }
  return out;
}

/** SVG を2倍の解像度で画像化してテクスチャにする */
function load(svgText: string): Promise<Texture> {
  const s = svgText.replace(/width="(\d+)" height="(\d+)"/, (_, w, h) => `width="${w * 2}" height="${h * 2}"`);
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
