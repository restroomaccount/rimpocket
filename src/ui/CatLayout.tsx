import type { ComponentChildren } from 'preact';
import type { Game } from '../game';

export interface Cat {
  key: string;
  name: string;
  /** 名前の横に出す数（判断待ちの件数など） */
  badge?: number;
}

/** タブごとに開いているカテゴリ（タブを切り替えても覚えておく） */
export function useCat(game: Game, tab: string, fallback: string | null): [string | null, (key: string) => void] {
  const cur = game.tabCategory[tab] ?? fallback;
  const pick = (key: string) => {
    game.tabCategory[tab] = key;
    game.changed.emit();
  };
  return [cur, pick];
}

/** 左にカテゴリ名、右に中身（建築タブと同じ形） */
export function CatLayout({ cats, active, onPick, top, children }: { cats: Cat[]; active: string | null; onPick: (key: string) => void; top?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="build">
      {top}
      <div class="build-main">
        <nav class="bcats">
          {cats.map((c) => (
            <button class={c.key === active ? 'on' : ''} onClick={() => onPick(c.key)}>
              {c.name}
              {!!c.badge && <i class="cat-badge">{c.badge}</i>}
            </button>
          ))}
        </nav>
        <div class="bitems" key={active ?? 'none'}>{children}</div>
      </div>
    </div>
  );
}
