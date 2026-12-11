// Quests and clues: one quest per seed, one true clue, and rumours that may lie.
// The hermit in Region 3 always tells the truth; carved stones tell rumours, and only the
// rumours whose `trueFor` matches this seed's quest are true.

import { QUESTS, QUEST_KEYS, RUMOURS } from './config.js';
import { randPick, shuffle } from './random.js';

/** Pick the seed's quest from the quest table. */
export function questForSeed(random) {
  const key = randPick(random, QUEST_KEYS);
  return { key, ...QUESTS[key] };
}

/** The true clue, as the hermit gives it. Names the real target and the real gear. */
export function trueClue(quest) {
  if (quest.key === 'relic') return 'TRUE CLUE — the Sun Relic sleeps in the Dark Hollow, Region 5. The dark there eats light: bring a Lantern.';
  if (quest.key === 'curse') return 'TRUE CLUE — three curse-stones wait in Regions 4, 6 and 8. Only a Ward Charm stills them. Break all three.';
  return 'TRUE CLUE — the Beast dens at the Summit Shrine, Region 9. Steel will not move it. Ring the Bell.';
}

/** Three rumours for the stones: one true, two false, shuffled. */
export function rumoursFor(random, quest) {
  const truths = RUMOURS.filter((r) => r.trueFor === quest.key);
  const lies = RUMOURS.filter((r) => r.trueFor === null);
  const picked = [randPick(random, truths), ...shuffle(random, lies).slice(0, 2)];
  return shuffle(random, picked).map((r) => ({ text: r.text, isTrue: r.trueFor === quest.key }));
}

/** Short quest progress line for the side panel. */
export function questProgress(quest, world) {
  if (quest.key === 'relic') return world.flags.relic ? 'Relic recovered — return to the trailhead!' : 'Find the Sun Relic (Region 5)';
  if (quest.key === 'curse') {
    const broken = world.flags.curseBroken;
    return `Curse-stones broken: ${broken}/3${broken === 3 ? ' — return to the trailhead!' : ''}`;
  }
  return world.flags.beastDriven ? 'Beast driven out — return to the trailhead!' : 'Drive out the Beast (Region 9)';
}

/** Is the quest's objective done (before the return journey)? */
export function questDone(quest, world) {
  if (quest.key === 'relic') return world.flags.relic;
  if (quest.key === 'curse') return world.flags.curseBroken === 3;
  return world.flags.beastDriven;
}
