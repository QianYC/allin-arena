// Preload for demo recordings: stacks the deck of the FIRST hand dealt by the server.
// usage: HOLDEM_RIG='{"button":1,"seats":8,"holes":{"0":["Ac","Ah"],...},"board":["8c","4d","Js","2h","Kc"]}'
//        node --import ./tools/dev/rig-deck.mjs src/server.js
// `button` is the seat that holds the button BEFORE the hand (the table moves it one live seat on), so
// with every seat live the button of the rigged hand is button+1 and the cards go out from button+2.
// It works by answering the Fisher–Yates calls of cards.shuffle() (crypto.randomInt(52), (51), …) so that
// the shuffled deck comes out as wanted. Only the first 52-card shuffle is rigged; later hands are random.
import crypto from 'node:crypto';
import { newDeck } from '../../src/cards.js';

const rig = process.env.HOLDEM_RIG ? JSON.parse(process.env.HOLDEM_RIG) : null;
if (rig) {
  const n = rig.seats;
  const btn = (rig.button + 1) % n;
  const order = Array.from({ length: n }, (_, k) => (btn + 1 + k) % n);
  const pops = [];
  for (let r = 0; r < 2; r++) for (const s of order) pops.push(rig.holes[s]?.[r] ?? null);
  const [f1, f2, f3, turn, river] = rig.board;
  pops.push(null, f3, f2, f1, null, turn, null, river); // burn, flop (splice(-3) keeps array order), burn, turn, burn, river
  const used = new Set(pops.filter(Boolean));
  const spare = newDeck().filter((c) => !used.has(c));
  const filled = pops.map((c) => c ?? spare.pop());
  const target = [...spare, ...filled.reverse()];
  if (target.length !== 52 || new Set(target).size !== 52) throw new Error('rig-deck: bad deck');
  const deck = newDeck();
  const js = [];
  for (let i = 51; i > 0; i--) {
    const j = deck.indexOf(target[i]);
    js.push(j);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const original = crypto.randomInt;
  let queue = null;
  crypto.randomInt = function (...args) {
    if (!queue && args.length === 1 && args[0] === 52 && js.length) queue = js.splice(0);
    if (queue && args.length === 1 && typeof args[0] === 'number') {
      const v = queue.shift();
      if (!queue.length) crypto.randomInt = original;
      return v;
    }
    return original.apply(this, args);
  };
  console.log('[rig-deck] first hand stacked, button seat', btn);
}
