// The Music page: what plays in the menus and races (Harrier's own soundtrack, your files, your Spotify, or nothing),
// its volume, and each source's own controls. The controls themselves are music/index.js's, drawn into the page.

import { music } from '../music/index.js';
import { bandPage, onPage } from './pageKit.js';

/** @param {import('./pageKit.js').App} app */
export function musicPage(app) {
  bandPage(app, {
    screen: 'music',
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>',
    title: 'Music',
    head: '<p class="lead">Music for the menus and your races. The race sounds (feet, breathing, the crowd) have their own volume, in a race\'s settings.</p>',
    body: music.page(),
  });
  music.refresh();
  onPage({ click: (b) => { if (b.dataset.nav === 'home') app.home(); } });
}
