import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';

/**
 * パネルの中から開くシート（材質選び・注文の編集など）を画面いちばん前（#sheet-root）に出す。
 * パネルの中に置くと、パネルのスクロールやカテゴリの列とぶつかるため
 */
export function Sheet({ children }: { children: ComponentChildren }) {
  const root = document.getElementById('sheet-root');
  return root ? createPortal(<>{children}</>, root) : <>{children}</>;
}
