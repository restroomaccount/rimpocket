import { useEffect, useReducer } from 'preact/hooks';
import type { Game } from '../game';

/** game.changed で再描画するフック */
export function useGameTick(game: Game): void {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => game.changed.on(() => force(undefined as never)), [game]);
}
