// The look of every page around the game that isn't the game: the course pages (scripts/site.mjs, written by the build) and a shared result's
// page (server/share.mjs, answered as it is asked for). One set of styles, one head with one kind of link preview.
import { esc } from '../js/util.js';

export const HOME = 'https://harrierxc.com/';
/** what the game is called wherever a link to it shows */
export const TITLE = 'Harrier, the cross country and track and field game';
export const NOTE = 'Harrier is a game. It has no tie to the places or meets in it.';
/** @param {unknown} o as it goes in a page's script */
export const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
/** @param {{ title: string, about: string, url: string, img: string, alt: string }} o */
export const cards = ({ title, about, url, img, alt }) => `<meta property="og:site_name" content="Harrier">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">`;
export const CSS = `@font-face{font-family:Archivo;src:url(/fonts/archivo-latin.woff2) format("woff2");font-weight:100 900;font-display:swap}@font-face{font-family:"Jersey 15";src:url(/fonts/jersey15-latin.woff2) format("woff2");font-display:swap}
*{box-sizing:border-box;min-width:0}body{margin:0;background:#dbe6bf;color:#1a1f30;font:17px/1.5 Archivo,system-ui,sans-serif}a{color:#9c2814}
header{background:#141a2e;color:#fff;border-bottom:8px solid #5a9b34;padding:18px 0 22px}header a{color:#fff}nav{font-size:15px;display:flex;gap:18px;flex-wrap:wrap}nav a{padding:8px 0}
h1,h2,h3{font-family:"Jersey 15",Archivo,sans-serif;font-weight:400;line-height:1;margin-block:0}h1{font-size:clamp(44px,11vw,72px);margin-top:12px;overflow-wrap:break-word}h2{font-size:34px;margin:34px 0 10px}h3{font-size:26px;margin:22px 0 6px}header p{margin-block:8px 0;color:#c9d0e6}
p{margin:0 0 12px}main{padding:22px 0 10px}img{display:block;max-width:100%}.pic{width:100%;height:auto;border:3px solid #1a1f30}figure{margin:0 0 14px}figcaption,.small,footer{font-size:14px;color:#454c5c}figcaption{padding-top:6px}
.go{display:inline-block;background:#c4361f;color:#fff;font-weight:700;font-size:20px;text-decoration:none;padding:12px 24px 14px;border:3px solid #1a1f30;box-shadow:0 4px 0 #1a1f30;margin:18px 0 6px}.go:hover{background:#d6432a}a:focus-visible{outline:3px solid #1f5fd0;outline-offset:3px}
.map{position:relative;overflow:hidden;border:3px solid #1a1f30}.map img{position:absolute;max-width:none}.map svg{position:absolute;inset:0;width:100%;height:100%}.prof{display:block;width:100%;height:110px;background:#141a2e;border:3px solid #1a1f30;margin:14px 0 6px}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 18px;margin:0}dt{font-weight:700}dd{margin:0}ul{margin:0;padding-left:20px}.list{list-style:none;padding:0}.list li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;padding:9px 0;border-bottom:1px solid #a9bd86}.list small{grid-column:1/3;color:#454c5c;font-size:14px}.list a{font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,46%),1fr));gap:12px}.cards a{background:#fffbef;border:3px solid #1a1f30;color:inherit;text-decoration:none;font-weight:700}.cards img{width:100%;height:auto}.cards span{display:block;padding:8px 12px}.cards small{display:block;font-weight:400;color:#454c5c}header>*,main,footer{width:min(92vw,760px);margin-inline:auto}footer{padding:16px 0 40px;border-top:1px solid #a9bd86;margin-top:28px}`;
/** @param {{ title: string, about: string, url: string, img: string, alt: string, data?: unknown, nav: string, robots?: string, h1: string, sub: string, main: string, foot: string }} o */
export const page = (o) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.about)}">
<meta name="theme-color" content="#141a2e">
<link rel="canonical" href="${o.url}">
<link rel="icon" href="/img/icon.png" type="image/png">
${cards(o)}
${o.data ? ld(o.data) : ''}${o.robots ? `<meta name="robots" content="${o.robots}">` : ''}
<style>${CSS}</style>
</head>
<body>
<header><nav>${o.nav}</nav><h1>${esc(o.h1)}</h1><p>${esc(o.sub)}</p></header>
<main>
${o.main}
</main>
<footer>${o.foot}</footer>
</body>
</html>
`;
