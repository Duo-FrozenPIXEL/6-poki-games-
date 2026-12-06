import './styles.css';
import './render/saturation';
import { Game } from './core/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const game = new Game(canvas, uiRoot);
game.start().catch((err) => {
  console.error(err);
  uiRoot.innerHTML = `<div class="fatal">Das Spiel konnte nicht gestartet werden.<br><small>${String(err)}</small></div>`;
});

if (import.meta.env.DEV) {
  (window as unknown as { game: Game }).game = game;
}
