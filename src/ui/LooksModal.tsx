import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { SPECIES } from '../data/species';
import { rollLook } from '../sim/looks';
import { OUTFITS } from '../view/art/textures';
import { PawnImg, colonistArt, lookLabel } from './PawnImg';
import { PAWN_SCALE_KEY, type PawnOpt } from '../view/art/pawn';

/** ポーンの表示の大きさ（マスに対する横幅。マップは再読み込みで反映） */
export const PAWN_SCALES = [1.15, 1.3, 1.5];

const POSES: [string, PawnOpt][] = [['素体', { nude: true }], ['正面', {}], ['後ろ', { dir: 'back' }], ['横', { dir: 'side' }], ['寝る', { sleep: true }], ['温泉', { bath: true }]];

/** 見た目カタログ（確認用）: 住人の見た目と、種族ごとの見本 */
export function LooksModal({ game }: { game: Game }) {
  const w = game.world;
  const [salt, setSalt] = useState(1);
  const close = () => game.openModal(null);
  const cur = Number(localStorage.getItem(PAWN_SCALE_KEY)) || 1.3;
  const setScale = (s: number) => {
    localStorage.setItem(PAWN_SCALE_KEY, String(s));
    location.reload();
  };
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal looks" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>見た目カタログ</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <h3>マップでの大きさ</h3>
        <div class="tools">
          {PAWN_SCALES.map((s) => (
            <button class={`tool ${cur === s ? 'on' : ''}`} onClick={() => setScale(s)}>×{s}</button>
          ))}
        </div>
        <p class="muted small">マス1つに対するキャラの横幅。押すと再読み込みします（ゲームは自動セーブから再開）。</p>
        <h3>住人</h3>
        {w.colonists.map((c) => (
          <div class="look-row">
            {POSES.map(([, o]) => <PawnImg art={colonistArt(c)} opt={o} scale={1.6} />)}
            <div class="small"><b>{c.name}</b><br />{lookLabel(c.look)}</div>
          </div>
        ))}
        <div class="row-between">
          <h3>種族ごとの見本</h3>
          <button class="btn" onClick={() => setSalt(salt + 1)}>引き直す</button>
        </div>
        {SPECIES.map((sp) => (
          <div>
            <b class="small">{sp.name}</b>
            <div class="look-grid">
              {Array.from({ length: 8 }, (_, i) => {
                const look = rollLook(w.seed + salt * 7919, i, sp.key, i % 2 ? 'male' : 'female');
                return (
                  <div class="look-cell" title={lookLabel(look)}>
                    <PawnImg art={{ look, species: sp.key, outfit: OUTFITS[(i + salt) % OUTFITS.length] }} scale={1.6} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
