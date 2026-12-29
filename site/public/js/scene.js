// The moment at Finish, as one timeline: he holds out the bouquet, she is surprised, takes it, smells it, and they smile.
import { bouquet, el, her, him } from './people.js';

const GROUND = 300, HIS_X = 150, HER_X = 262, PETALS = [[-20, 0, '#d9195f'], [12, 0.7, '#c41527'], [30, 1.3, '#eadbcf'], [-6, 2, '#d9195f'], [22, 2.7, '#e9a08a']];
export const HIS_PLACE = 1 - HIS_X / 400, FEET = GROUND / 320; // the drawing is mirrored on the page
export const SCENE_END = 9.5; // seconds; after this they only breathe
const ease = (from, to, t) => { const x = Math.min(1, Math.max(0, (t - from) / (to - from))); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], k)) : a + (b - a) * k);

export function makeScene(svg) {
  const he = him(), she = her(), flowers = bouquet();
  const hisBack = el('g', { transform: `translate(${HIS_X} ${GROUND})` }, he.back), hisFront = el('g', { transform: `translate(${HIS_X} ${GROUND})` }, he.front);
  const herBack = el('g', { transform: `translate(${HER_X} ${GROUND}) scale(-1 1)` }, she.back), herFront = el('g', { transform: `translate(${HER_X} ${GROUND}) scale(-1 1)` }, she.front);
  const petals = PETALS.map(([, , fill]) => el('path', { d: 'M0-4C4-4 5 1 1 5C-4 4-5-2 0-4Z', fill, opacity: 0 }));
  svg.append(hisBack, herBack, flowers, hisFront, herFront, ...petals);

  // t: seconds since he arrived. now: seconds on the clock, for breathing. alone: he is somewhere on the line.
  return function draw(t, now, alone) {
    for (const part of [hisBack, hisFront, flowers]) part.style.display = alone ? 'none' : '';
    const breath = Math.sin(now * 1.5), sway = Math.sin(now * 0.7);
    if (alone) { she.pose({ hands: [[17, -124 + breath], [21, -126 + breath]], nod: 2 + sway * 2, wind: sway * 1.5 }); petals.forEach((p) => p.setAttribute('opacity', 0)); return; }

    const offer = ease(0.4, 1.9, t), gone = ease(3.9, 5.3, t), shy = ease(5.2, 6.5, t) * (1 - ease(8.2, 9.4, t));
    const hisHand = he.pose({ hold: mix(mix([36, -140], [58, -142], offer), [15, -112 + breath * 0.5], gone), lean: 3.5 * offer * (1 - gone), nod: 3 * offer - 5 * shy, other: mix([4, -112], [-10, -196], shy) });
    const gasp = ease(0.9, 1.6, t), reach = ease(2.3, 3.3, t), hug = ease(3.6, 5, t), smell = ease(4.8, 5.8, t) * (1 - ease(6.9, 7.7, t)), glad = ease(7.4, 8, t);
    const near = mix(mix(mix([21, -126], [15, -203], gasp), [54, -142], reach), [30, -138 + breath], hug), far = mix(mix(mix([17, -124], [18, -201], gasp), [50, -146], reach), [26, -142 + breath], hug);
    const rise = 3 * gasp * (1 - reach) + 5 * glad * Math.abs(Math.sin((t - 7.4) * 3.6)) * (1 - ease(8.6, 9.3, t));
    she.pose({ hands: [far, near], nod: 15 * smell - 5 * glad + sway * (1 - smell), rise, lean: 3 * smell + 1.5 * hug, joy: Math.max(gasp * (1 - reach) * 0.01, ease(3.2, 3.6, t) * (1 - smell)), wind: sway * 2 - 7 * gasp * (1 - hug) });

    const swap = ease(3.2, 3.7, t), at = mix([HIS_X + hisHand[0], GROUND + hisHand[1]], [HER_X - near[0], GROUND + near[1] - rise], swap);
    flowers.setAttribute('transform', `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${(6 * offer * (1 - swap) - 8 * hug + sway * 0.6).toFixed(1)})`);
    petals.forEach((petal, i) => {
      const [x, wait] = PETALS[i], k = (t - 3.4 - wait) / 3.2;
      petal.setAttribute('opacity', k <= 0 || k >= 1 ? 0 : Math.min(1, k * 8, (1 - k) * 4).toFixed(2));
      petal.setAttribute('transform', `translate(${(215 + x + Math.sin(k * 7 + i) * 12).toFixed(1)} ${(130 + 168 * k).toFixed(1)}) rotate(${(k * 260 + i * 60).toFixed(0)})`);
    });
  };
}
