import { Container, Rectangle } from 'pixi.js';

/** 地形の塊・物のまとまりの大きさ（マス） */
export const CHUNK = 25;

/**
 * 動かない絵（物・装飾・汚れ・アイテム・ラベル）を 25×25 マスごとの塊に分けて入れる層。
 * 画面外の判定（カリング）を塊ごとに1回だけ行うので、広いマップでも絵の数に比例して重くならない。
 * 塊の中の絵は個別に判定しない（cullableChildren = false）。
 */
export class ChunkLayer extends Container {
  private chunkMap = new Map<number, Container>();

  /**
   * @param tileSize 1マスの大きさ（px）
   * @param sortInside 塊の中で zIndex による並べ替えをするか
   * @param chunkMargin 塊からはみ出して描かれる分（木の背丈など、px）
   */
  constructor(private tileSize: number, private sortInside = false, private chunkMargin = tileSize * 2) {
    super();
    this.sortableChildren = true; // 塊は上の行から順に描く（下の行の背の高い絵が上に重なる）
  }

  /** マス (x, y) の塊（なければ作る） */
  at(x: number, y: number): Container {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const key = cy * 4096 + cx;
    let c = this.chunkMap.get(key);
    if (!c) {
      const size = CHUNK * this.tileSize, m = this.chunkMargin;
      c = new Container();
      c.cullable = true;
      c.cullableChildren = false;
      c.cullArea = new Rectangle(cx * size - m, cy * size - m, size + 2 * m, size + 2 * m);
      c.sortableChildren = this.sortInside;
      c.zIndex = key;
      this.chunkMap.set(key, c);
      this.addChild(c);
    }
    return c;
  }

  /** 絵をマス (x, y) の塊に入れる */
  put<T extends Container>(child: T, x: number, y: number): T {
    child.cullable = false;
    this.at(x, y).addChild(child);
    return child;
  }

  /** 全部捨てる */
  reset(): void {
    for (const c of this.chunkMap.values()) c.destroy({ children: true });
    this.chunkMap.clear();
  }
}
