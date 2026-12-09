import { render } from 'preact';
import './style.css';
import { Game } from './game';
import { MapView } from './view/mapView';
import { Hud, Modals, Notices, Panel } from './ui/App';
import { TitleRoot } from './ui/Title';

async function main() {
  const app = document.getElementById('app')!;
  app.innerHTML = '<div id="map"></div><div id="notice-root"></div><div id="hud-root"></div><div id="panel-root"></div><div id="modal-root"></div><div id="sheet-root"></div><div id="title-root"></div>';
  const game = await Game.boot();
  // 起動画面を先に出す（マップの初期化中に後ろが見えないように）
  render(<TitleRoot game={game} />, document.getElementById('title-root')!);
  const view = new MapView(game, document.getElementById('map')!);
  await view.init();
  render(<Hud game={game} />, document.getElementById('hud-root')!);
  render(<Notices game={game} />, document.getElementById('notice-root')!);
  render(<Panel game={game} />, document.getElementById('panel-root')!);
  render(<Modals game={game} />, document.getElementById('modal-root')!);
  (window as unknown as { game: Game; view: MapView }).game = game; // デバッグ用
  (window as unknown as { view: MapView }).view = view;
}

main();
