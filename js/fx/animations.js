// Entry point of the visual effects (task T8). initFx() subscribes every fx module to the event bus
// (ARCHITECTURE §6). Handlers are isolated by events.js: an fx error can never break the game.
import { initTransitions } from './transitions.js';
import { initAuctionFx } from './auctionFx.js';
import { initJudgeFx } from './judgeFx.js';
import { initFinaleFx } from './finale.js';

let started = false;

export function initFx() {
  if (started) return;
  started = true;
  initTransitions();
  initAuctionFx();
  initJudgeFx();
  initFinaleFx();
}
