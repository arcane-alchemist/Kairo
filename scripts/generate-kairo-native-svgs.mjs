import { writeFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { pressGeometry } from '../frontend/press.js';
import { iso } from '../frontend/vendor/anatomy/iso-kit.mjs';
import { badgeSvg } from '../frontend/art.js';

const PALETTE = {
  paper: '#42255B',
  face: '#9774B9',
  top: '#9D7CBC',
  shade0: '#4F3069',
  shade1: '#5B3877',
  shade2: '#6A448A',
  shade3: '#775098',
  hi: '#D0B9E4',
  mid: '#AE8DD0',
  lo: '#8566A6',
  faint: '#60407E',
  lit: '#D6F34B',
  litTop: '#D6F34B',
  litShade: '#9FC65E',
  dot: '#DFCEF0',
  halo: '#241134',
};

function inlinePressStyles(svgMarkup) {
  const { document } = parseHTML(svgMarkup);
  const svg = document.querySelector('svg');

  for (const el of svg.querySelectorAll('.iso-halo')) {
    el.setAttribute('fill', PALETTE.halo);
    el.setAttribute('stroke', 'none');
    el.setAttribute('opacity', '0.45');
  }

  for (const solid of svg.querySelectorAll('.iso-solid')) {
    const isLit = solid.hasAttribute('data-lit');
    const isSeamless = solid.hasAttribute('data-seamless');
    for (const child of solid.children) {
      const cls = child.getAttribute('class') || '';
      if (cls.includes('iso-fill')) {
        child.setAttribute('fill', isLit ? PALETTE.face : PALETTE.paper);
        child.setAttribute('stroke', 'none');
      } else if (cls.includes('iso-top')) {
        const fill = isLit ? PALETTE.litTop : PALETTE.top;
        child.setAttribute('fill', fill);
        child.setAttribute('stroke', isSeamless ? fill : 'none');
        if (isSeamless) {
          child.setAttribute('stroke-width', '0.4');
          child.setAttribute('stroke-linejoin', 'round');
        }
      } else if (cls.includes('iso-shade')) {
        const s = child.getAttribute('data-shade') || '0';
        const shades = [PALETTE.shade0, PALETTE.shade1, PALETTE.shade2, PALETTE.shade3];
        const fill = isLit ? PALETTE.litShade : (shades[Number(s)] || PALETTE.shade0);
        child.setAttribute('fill', fill);
        child.setAttribute('stroke', isSeamless ? fill : 'none');
        if (isSeamless) {
          child.setAttribute('stroke-width', '0.4');
          child.setAttribute('stroke-linejoin', 'round');
        }
      } else if (cls.includes('iso-edge')) {
        child.setAttribute('fill', 'none');
        child.setAttribute('stroke', isLit ? PALETTE.lit : PALETTE.lo);
        child.setAttribute('stroke-width', '0.75');
        child.setAttribute('stroke-linecap', 'round');
        child.setAttribute('stroke-linejoin', 'round');
      }
    }
  }

  for (const line of svg.querySelectorAll('.iso-line')) {
    const tone = line.getAttribute('data-tone') || 'lo';
    const stroke = PALETTE[tone] || PALETTE.lo;
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', stroke);
    line.setAttribute('stroke-width', line.hasAttribute('data-dotted') ? '1' : '0.75');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    if (line.hasAttribute('data-dashed')) line.setAttribute('stroke-dasharray', '3 3');
  }

  for (const dots of svg.querySelectorAll('.iso-dots')) {
    const tone = dots.getAttribute('data-tone') || 'mid';
    const opacity = tone === 'hi' ? '0.85' : tone === 'mid' ? '0.45' : tone === 'lo' ? '0.22' : '0.12';
    for (const c of dots.querySelectorAll('circle')) {
      c.setAttribute('fill', PALETTE.dot);
      c.setAttribute('stroke', 'none');
      c.setAttribute('opacity', opacity);
    }
  }

  for (const txt of svg.querySelectorAll('.iso-face-text')) {
    const tone = txt.getAttribute('data-tone') || 'mid';
    txt.setAttribute('fill', PALETTE[tone] || PALETTE.mid);
    txt.setAttribute('font-family', 'monospace');
  }

  const head = svg.querySelector('#press-head');
  const headXml = head ? head.outerHTML : '';
  const allChildren = [...svg.children];
  const headIndex = allChildren.findIndex(c => c.getAttribute('id') === 'press-head');

  const wrapSvg = inner =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">${inner}</svg>`;

  const backXml = wrapSvg(allChildren.slice(0, headIndex).map(c => c.outerHTML).join(''));
  const headOnlyXml = wrapSvg(headXml);
  const frontXml = wrapSvg(allChildren.slice(headIndex + 1).map(c => c.outerHTML).join(''));

  return { backXml, headOnlyXml, frontXml };
}

const { svg, projection } = pressGeometry();
const [, travelY] = iso([0, 0, -22], { ...projection, origin: [0, 0] });
const { backXml, headOnlyXml, frontXml } = inlinePressStyles(svg);

const normalizeCoinForRnSvg = svg =>
  svg
    .replaceAll('letter-spacing="3"', 'letter-spacing="2"')
    .replaceAll('letter-spacing="3.5"', 'letter-spacing="2.2"')
    .replaceAll('startOffset="50%"', 'startOffset="46%"');

const coinFrontSvg = normalizeCoinForRnSvg(badgeSvg('flower', 'front', 'GOOD TIMES GROW HERE'));
const coinBackSvg = normalizeCoinForRnSvg(badgeSvg('sun', 'back', 'A MOMENT MADE FOREVER'));

const output = `// Auto-generated from frontend/press.js, frontend/vendor/anatomy/iso-kit.mjs, and frontend/art.js
// Do not hand-edit; regenerate with: node scripts/generate-kairo-native-svgs.mjs

export const PRESS_VIEWBOX_WIDTH = 600;
export const PRESS_VIEWBOX_HEIGHT = 420;
export const PRESS_TRAVEL_Y = ${travelY};

export const PRESS_BACK_SVG = ${JSON.stringify(backXml)};
export const PRESS_HEAD_SVG = ${JSON.stringify(headOnlyXml)};
export const PRESS_FRONT_SVG = ${JSON.stringify(frontXml)};

export const COIN_FRONT_SVG = ${JSON.stringify(coinFrontSvg)};
export const COIN_BACK_SVG = ${JSON.stringify(coinBackSvg)};
`;

writeFileSync(new URL('../app/src/lib/generated-svgs.ts', import.meta.url), output, 'utf8');
console.log('Generated app/src/lib/generated-svgs.ts successfully!', {
  backLen: backXml.length,
  headLen: headOnlyXml.length,
  frontLen: frontXml.length,
  travelY,
});
