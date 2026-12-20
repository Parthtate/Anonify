// Scores the film's notes with the product's own classifier (src/lib/moderate.ts),
// so any number shown on screen is the number the app itself would produce.
import { offensiveProbability, isOffensive } from '../../src/lib/moderate.ts';
const notes = [
  "You explain things better than our professor does.",
  "Your laugh is unreasonably loud and I love it.",
  "You're the reason I started running again. Thank you.",
  "I've had a crush on you since first year. That's all. Bye.",
  "Tell your mum her samosas genuinely changed my life.",
  "I've had a crush on you since first year. That's all. Bye.",
  "Your notes saved me before the last exam. Genuinely, thank you.",
  "you are so stupid, nobody likes you",
];
for (const n of notes) console.log(`${(offensiveProbability(n) * 100).toFixed(1).padStart(5)}%  ${isOffensive(n) ? 'BLOCKED  ' : 'delivered'}  ${n}`);
