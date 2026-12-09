/**
 * タイトル画面の背景。起動のたびに一枚をランダムに選ぶ。
 * 画像は public/title/ に置いてここに足す（縦長 9:19.5、1170×2532 以上の PNG が目安。
 * 真ん中から下はボタンが並ぶので、見せたいものは上半分に）。
 */
const base = import.meta.env.BASE_URL;

export const TITLE_BACKGROUNDS: string[] = [
  `${base}title/meadow.jpg`, // 魔晶の草原（浮島とオーロラ）
];

export function pickTitleBackground(): string {
  return TITLE_BACKGROUNDS[Math.floor(Math.random() * TITLE_BACKGROUNDS.length)];
}
