import { Bus } from './bus.js';
import { Canoe } from './canoe.js';
import { Scooter } from './scooter.js';

export function createMiniGame(id, env) {
  switch (id) {
    case 'bus': return new Bus(env);
    case 'canoe': return new Canoe(env);
    case 'scooter': return new Scooter(env);
    default: throw new Error('unknown mini-game ' + id);
  }
}
