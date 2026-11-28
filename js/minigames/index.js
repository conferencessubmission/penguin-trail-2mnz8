import { Hurdles } from './hurdles.js';
import { Canoe } from './canoe.js';
import { Climb } from './climb.js';
import { Drive } from './drive.js';

export function createMiniGame(id, env) {
  switch (id) {
    case 'hurdles': return new Hurdles(env);
    case 'canoe': return new Canoe(env);
    case 'climb': return new Climb(env);
    case 'drive': return new Drive(env);
    default: throw new Error('unknown mini-game ' + id);
  }
}
