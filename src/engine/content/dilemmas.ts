/**
 * Decisions at the Depot (§9.5): now and then something needs the player to
 * choose. Four answers, and what follows each isn't written on the button: it
 * depends on who's involved (their traits, stats and how they get along) and
 * on luck. Left unanswered for about a real day, the people involved settle it
 * themselves, usually not the best way.
 *
 * Text placeholders: {a.first}, {b.first}, {s.first} (the stranger), {v.first}
 * (the Vultures' envoy), {p.first} (a Vulture the guild holds prisoner), and each
 * role's pronouns: {a.they}, {b.Their}, {s.them}... Survivors are men or women,
 * so verbs are singular: "{a.They} says".
 *
 * Every outcome list is checked in order; the first whose test passes is what
 * happens, and the last one has no test.
 */
import type { Lean, Resources, StatId } from '../types.ts';

/** Who an effect or test is about. `home` is everyone at the Depot; `best` is whoever there is best at the stat. */
export type DilemmaWho = 'a' | 'b' | 'both' | 'home';

export type DilemmaTest =
  | { stat: StatId; who: 'a' | 'b' | 'best'; dc: number }
  | { chance: number }
  | { trait: string; who: 'a' | 'b' }
  | { close: true }
  | { apart: true };

export type DilemmaEffect =
  /** Stress up (or down, negative). */
  | { kind: 'stress'; who: DilemmaWho; amount: number }
  /** a and b's relationship; with `stranger`, a and the stranger (who must have joined). */
  | { kind: 'bond'; amount: number; stranger?: true }
  /** How everyone else at the Depot feels about them. */
  | { kind: 'standing'; who: 'a' | 'b'; amount: number }
  /** Every pair at the Depot warms (or cools) by this much. */
  | { kind: 'warm'; amount: number }
  /** Supplies gained (positive) or lost (negative, never below zero). */
  | { kind: 'supplies'; change: Partial<Resources> }
  /** Health lost, never below 1; Wounded under a third. */
  | { kind: 'hurt'; who: DilemmaWho; amount: number }
  | { kind: 'trait'; who: 'a' | 'b'; trait: string }
  | { kind: 'practice'; who: 'a' | 'b'; stat: StatId; amount: number }
  /** The stranger joins, if there's a bed; otherwise they move on in the morning. */
  | { kind: 'joins' }
  /** Word of a place nobody in the guild has found. */
  | { kind: 'reveal' }
  /** Someone new turns up at the gate. */
  | { kind: 'wanderer' }
  /** They walk out of the guild for good, with what they carry (1.9.0). `reason` is their last Chronicle line. */
  | { kind: 'leaves'; who: 'a' | 'b'; reason: string }
  /** The Vultures (§7.11): standing and strength up or down; `atLeast` raises standing to at least this. */
  | { kind: 'vultures'; standing?: number; strength?: number; atLeast?: number }
  /** The envoy is taken prisoner. */
  | { kind: 'captured' }
  /** The prisoner goes back to the Vultures. */
  | { kind: 'released' }
  /** The Vultures raid the Depot, now. */
  | { kind: 'raid' };

export interface DilemmaOutcome {
  test?: DilemmaTest;
  text: string;
  effects: readonly DilemmaEffect[];
}

export interface DilemmaChoice {
  label: string;
  outcomes: readonly DilemmaOutcome[];
  /** Which way answering this leans the Depot (§9.14, 3.22.0), whatever comes of it. Not leaving it unanswered. */
  lean?: Lean;
}

export interface DilemmaDef {
  id: string;
  title: string;
  text: string;
  /** Who it's about: `a` and, for most, `b`. */
  cast: {
    a?: { trait?: string };
    b?: { with?: 'close' | 'apart' | 'feud' | 'partner' };
  };
  /** What has to be true for it to come up. */
  needs?: {
    supplies?: Partial<Resources>;
    stranger?: true;
    undiscovered?: true;
    /**
     * An envoy from the Vultures (§7.11): comes only on their schedule, with one of their people as {v}.
     * `first`: their first visit. `bands`: how things must stand. `prisoner`: the guild holds one of theirs, as {p}.
     */
    vultures?: { first?: true; bands?: readonly ('war' | 'wary' | 'truce' | 'trade')[]; minStrength?: number; prisoner?: true };
  };
  choices: readonly [DilemmaChoice, DilemmaChoice, DilemmaChoice, DilemmaChoice];
  /** What happens when nobody decides. */
  unanswered: readonly DilemmaOutcome[];
  /** Subject-less Chronicle lines for those involved, whatever was decided. */
  chronicle?: { a?: string; b?: string };
}

export const DILEMMAS: readonly DilemmaDef[] = [
  {
    id: 'good_coat',
    title: 'A good coat',
    text: '{a.first} and {b.first} both swear they saw it first: a thick wool coat, no holes, found in a locker at the back of the station house. Winter is coming. Neither will let go of the sleeve.',
    cast: { a: {}, b: {} },
    chronicle: { a: 'Argued with {b.first} over a good coat.', b: 'Argued with {a.first} over a good coat.' },
    choices: [
      {
        label: 'Give it to {a.first}.',
        outcomes: [
          { test: { close: true }, text: '{b.first} shrugs. "Wear it well." It\'s only a coat, between friends.', effects: [{ kind: 'stress', who: 'a', amount: -5 }] },
          {
            text: '{a.first} wears it to dinner. {b.first} eats somewhere else.',
            effects: [
              { kind: 'stress', who: 'a', amount: -5 },
              { kind: 'stress', who: 'b', amount: 6 },
              { kind: 'bond', amount: -10 },
            ],
          },
        ],
      },
      {
        label: 'Give it to {b.first}.',
        outcomes: [
          { test: { close: true }, text: '{a.first} lets go of the sleeve and laughs. "It never fit me anyway."', effects: [{ kind: 'stress', who: 'b', amount: -5 }] },
          {
            text: '{b.first} wears it everywhere. {a.first} notices every time.',
            effects: [
              { kind: 'stress', who: 'b', amount: -5 },
              { kind: 'stress', who: 'a', amount: 6 },
              { kind: 'bond', amount: -10 },
            ],
          },
        ],
      },
      {
        label: 'Cut it in two.',
        outcomes: [
          {
            test: { chance: 0.35 },
            text: 'Two halves of a good coat. {a.first} starts laughing first, and then neither of them can stop.',
            effects: [
              { kind: 'bond', amount: 8 },
              { kind: 'stress', who: 'both', amount: -4 },
            ],
          },
          { text: 'Two halves of a good coat, and two people who are both cold now. Nobody won, which was the point.', effects: [{ kind: 'stress', who: 'both', amount: 3 }] },
        ],
      },
      {
        label: 'Sell it and be done with it.',
        outcomes: [
          {
            test: { chance: 0.3 },
            text: 'Sewn into the lining: a strip of circuit boards someone was smuggling. The coat fetches six scrap; the boards are worth more.',
            effects: [
              { kind: 'supplies', change: { scrap: 6, tech: 3 } },
              { kind: 'bond', amount: 3 },
            ],
          },
          {
            text: 'It fetches six scrap down the line. {a.first} and {b.first} watch it go and find they\'re not that angry with each other any more.',
            effects: [
              { kind: 'supplies', change: { scrap: 6 } },
              { kind: 'bond', amount: 2 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        test: { stat: 'brawn', who: 'a', dc: 10 },
        text: 'Nobody decided, so they settled it with their fists. {a.first} kept the coat, and {b.first} kept the grudge.',
        effects: [
          { kind: 'bond', amount: -15 },
          { kind: 'hurt', who: 'b', amount: 2 },
          { kind: 'stress', who: 'b', amount: 8 },
        ],
      },
      {
        text: 'Nobody decided, so they settled it with their fists, and {a.first} came off worse. {b.first} has the coat now.',
        effects: [
          { kind: 'bond', amount: -15 },
          { kind: 'hurt', who: 'a', amount: 2 },
          { kind: 'stress', who: 'a', amount: 8 },
        ],
      },
    ],
  },

  {
    id: 'missing_rations',
    title: 'Missing rations',
    text: 'Six rations are gone from the stores, and {b.first} says {a.first} was up in the night. {a.first} says {a.they} only went out for air.',
    cast: { a: {}, b: {} },
    needs: { supplies: { rations: 10 } },
    chronicle: { a: 'Suspected of taking rations from the stores.', b: 'Pointed the finger at {a.first} over missing rations.' },
    choices: [
      {
        label: 'Search {a.first}\'s cot.',
        lean: { mercy: -4 },
        outcomes: [
          {
            test: { trait: 'greedy', who: 'a' },
            text: 'The rations are under {a.first}\'s blanket, with a few more besides. {a.first} doesn\'t look anyone in the eye for days.',
            effects: [
              { kind: 'supplies', change: { rations: 3 } },
              { kind: 'stress', who: 'a', amount: 10 },
              { kind: 'standing', who: 'a', amount: -5 },
            ],
          },
          {
            text: 'Nothing under the cot but a photo and a knife. {a.first} won\'t forget who pointed, or that you looked.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'stress', who: 'a', amount: 8 },
              { kind: 'bond', amount: -10 },
            ],
          },
        ],
      },
      {
        label: 'Ask everyone, at dinner.',
        outcomes: [
          {
            test: { trait: 'greedy', who: 'a' },
            text: 'Under all those eyes, {a.first} owns up and brings back what {a.they} hasn\'t eaten.',
            effects: [
              { kind: 'supplies', change: { rations: -2 } },
              { kind: 'stress', who: 'a', amount: 6 },
              { kind: 'standing', who: 'a', amount: -3 },
            ],
          },
          {
            test: { chance: 0.4 },
            text: 'It was rats. {b.first} finds the hole behind the shelves the next morning, and apologizes, more or less.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'bond', amount: 4 },
            ],
          },
          {
            text: 'Everyone looks at everyone. Dinner is very quiet, and nobody owns up.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'stress', who: 'home', amount: 3 },
            ],
          },
        ],
      },
      {
        label: 'Let it go, and put a lock on the stores.',
        lean: { mercy: 4 },
        outcomes: [
          {
            test: { trait: 'greedy', who: 'a' },
            text: 'The lock holds. Somebody rattles it twice in the night, then stops trying.',
            effects: [
              { kind: 'supplies', change: { rations: -6, scrap: -2 } },
              { kind: 'stress', who: 'a', amount: 3 },
            ],
          },
          { text: 'The lock holds, and nothing else goes missing. Nobody ever finds out.', effects: [{ kind: 'supplies', change: { rations: -6, scrap: -2 } }] },
        ],
      },
      {
        label: 'Put {b.first} on the stores at night.',
        outcomes: [
          {
            test: { stat: 'wits', who: 'b', dc: 11 },
            text: 'On the second night {b.first} finds where the rats get in. Nobody stole anything, and {b.first} says so to {a.first}\'s face.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'bond', amount: 6 },
              { kind: 'practice', who: 'b', stat: 'wits', amount: 2 },
            ],
          },
          {
            text: '{b.first} sits up two nights and sees nothing but {b.their} own breath. Tired and sour, {b.they} still blames {a.first}.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'stress', who: 'b', amount: 6 },
              { kind: 'bond', amount: -8 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        text: 'Nobody settled it, so {b.first} did: {b.they} told everyone it was {a.first}. Whether or not it was, it stuck.',
        effects: [
          { kind: 'supplies', change: { rations: -6 } },
          { kind: 'bond', amount: -15 },
          { kind: 'standing', who: 'a', amount: -5 },
        ],
      },
    ],
  },

  {
    id: 'stranger_at_gate',
    title: 'Someone at the gate',
    text: 'A stranger stands at the gate at dusk: {s.first}, thin, a pack too light for the road. {a.first} found {s.them} and wants to know what to do. {s.They} won\'t say where {s.they} came from.',
    cast: { a: {} },
    needs: { stranger: true },
    chronicle: { a: 'Found {s.first} at the gate at dusk.' },
    choices: [
      {
        label: 'Let {s.them} in.',
        lean: { open: 10, mercy: 2 },
        outcomes: [
          {
            test: { chance: 0.15 },
            text: '{s.first} was gone before dawn, and so were some of the supplies.',
            effects: [
              { kind: 'supplies', change: { scrap: -8, ammo: -5 } },
              { kind: 'stress', who: 'a', amount: 5 },
            ],
          },
          {
            test: { chance: 0.18 },
            text: '{s.first} stays, and brings a fever in with {s.them}. {a.first} catches it first.',
            effects: [{ kind: 'joins' }, { kind: 'trait', who: 'a', trait: 'feverish' }],
          },
          { text: '{s.first} stays. {s.They} eats like {s.they} hasn\'t in a week, and is up before anyone to help.', effects: [{ kind: 'joins' }] },
        ],
      },
      {
        label: 'Feed {s.them} and send {s.them} on.',
        lean: { open: -3, mercy: 6 },
        outcomes: [
          {
            test: { chance: 0.3 },
            text: '{s.first} eats, thanks everyone twice, and leaves at first light. Two days later there\'s a bundle at the gate: radio parts, wrapped in a shirt.',
            effects: [
              { kind: 'supplies', change: { rations: -2, tech: 3 } },
              { kind: 'stress', who: 'home', amount: -2 },
            ],
          },
          {
            text: '{s.first} eats and goes. It felt right, and everyone sleeps a little better.',
            effects: [
              { kind: 'supplies', change: { rations: -2 } },
              { kind: 'stress', who: 'home', amount: -3 },
            ],
          },
        ],
      },
      {
        label: 'Turn {s.them} away.',
        lean: { open: -10, mercy: -2 },
        outcomes: [
          {
            test: { trait: 'generous', who: 'a' },
            text: '{a.first} does as {a.they} is told, and slips {s.first} a ration through the fence anyway. {a.They} doesn\'t sleep well.',
            effects: [
              { kind: 'supplies', change: { rations: -1 } },
              { kind: 'stress', who: 'a', amount: 6 },
            ],
          },
          { text: '{s.first} goes without a word. {a.first} watches {s.them} until the road bends.', effects: [{ kind: 'stress', who: 'a', amount: 3 }] },
        ],
      },
      {
        label: 'Make {s.them} earn a place: a night on watch with {a.first}.',
        lean: { open: 4, mercy: -2 },
        outcomes: [
          {
            test: { stat: 'wits', who: 'a', dc: 11 },
            text: '{a.first} keeps one eye on the road and one on {s.first}. {s.first} doesn\'t close {s.their} eyes all night, and in the morning {a.first} vouches for {s.them}.',
            effects: [{ kind: 'joins' }, { kind: 'bond', amount: 15, stranger: true }, { kind: 'practice', who: 'a', stat: 'nerve', amount: 1 }],
          },
          {
            text: 'Some time after midnight {s.first} was gone, and so was {a.first}\'s good knife. {a.first} slept through it.',
            effects: [
              { kind: 'supplies', change: { scrap: -4 } },
              { kind: 'stress', who: 'a', amount: 6 },
            ],
          },
        ],
      },
    ],
    unanswered: [{ text: 'Nobody decided, and by morning {s.first} had moved on, with a few rations from the stores.', effects: [{ kind: 'supplies', change: { rations: -3 } }] }],
  },

  {
    id: 'light_on_the_hill',
    title: 'A light on the hill',
    text: 'There\'s been a light on the hill past the rail yard three nights running. {a.first} wants to go and look, alone, tonight. "In and out. Nobody needs to come."',
    cast: { a: {}, b: {} },
    chronicle: { a: 'Wanted to find out what the light on the hill was.' },
    choices: [
      {
        label: 'Let {a.first} go.',
        outcomes: [
          {
            test: { stat: 'wits', who: 'a', dc: 12 },
            text: '{a.first} comes back at dawn with a tin of meds and a story about an old man who wouldn\'t come down.',
            effects: [
              { kind: 'supplies', change: { meds: 4 } },
              { kind: 'practice', who: 'a', stat: 'wits', amount: 2 },
              { kind: 'stress', who: 'a', amount: -4 },
            ],
          },
          { test: { stat: 'nerve', who: 'a', dc: 10 }, text: '{a.first} found nothing up there but a cold camp and the feeling of being watched, and came back fast.', effects: [{ kind: 'stress', who: 'a', amount: 8 }] },
          {
            text: '{a.first} came back limping, with no light and no story {a.they} will tell.',
            effects: [
              { kind: 'hurt', who: 'a', amount: 5 },
              { kind: 'stress', who: 'a', amount: 10 },
            ],
          },
        ],
      },
      {
        label: 'Send {b.first} along.',
        outcomes: [
          {
            test: { close: true },
            text: 'They go together. The light was a lantern at an empty camp, and whoever lit it left a crate of ammo behind. They come back laughing.',
            effects: [
              { kind: 'supplies', change: { ammo: 8 } },
              { kind: 'bond', amount: 8 },
            ],
          },
          {
            test: { stat: 'aim', who: 'b', dc: 11 },
            text: 'The light was a lantern at an empty camp, and something was waiting by it in the dark. {b.first} saw it first and drove it off. They come back shaken, with a box of ammo from the camp.',
            effects: [
              { kind: 'supplies', change: { ammo: 6 } },
              { kind: 'stress', who: 'both', amount: 6 },
              { kind: 'bond', amount: 6 },
            ],
          },
          {
            text: 'They argued all the way up and all the way down, and found nothing.',
            effects: [
              { kind: 'bond', amount: -6 },
              { kind: 'stress', who: 'both', amount: 3 },
            ],
          },
        ],
      },
      {
        label: 'Forbid it.',
        outcomes: [
          {
            test: { trait: 'curious', who: 'a' },
            text: '{a.first} goes anyway, after midnight, and is back in {a.their} cot before anyone notices. {a.They} leaves a radio part on the workbench and says nothing.',
            effects: [
              { kind: 'supplies', change: { tech: 2 } },
              { kind: 'standing', who: 'a', amount: -2 },
            ],
          },
          { text: '{a.first} sulks for a day, then lets it go. The light goes out on its own.', effects: [{ kind: 'stress', who: 'a', amount: 5 }] },
        ],
      },
      {
        label: 'Tell {a.first} to wait for a proper crew.',
        outcomes: [
          { test: { chance: 0.5 }, text: 'By the time a crew could go, the light was gone, and so was whoever made it. {a.first} keeps looking at the hill.', effects: [{ kind: 'stress', who: 'a', amount: 3 }] },
          { text: 'The light comes back every night. {a.first} stops talking about it, which is worse.', effects: [{ kind: 'stress', who: 'a', amount: 6 }] },
        ],
      },
    ],
    unanswered: [
      {
        test: { stat: 'wits', who: 'a', dc: 13 },
        text: 'Nobody answered, so {a.first} took that for a yes and went. {a.They} came back with a tin of meds.',
        effects: [{ kind: 'supplies', change: { meds: 3 } }],
      },
      {
        text: 'Nobody answered, so {a.first} took that for a yes and went. {a.They} came back hurt, and won\'t say how.',
        effects: [
          { kind: 'hurt', who: 'a', amount: 5 },
          { kind: 'stress', who: 'a', amount: 8 },
        ],
      },
    ],
  },

  {
    id: 'bad_blood',
    title: 'Bad blood at dinner',
    text: '{a.first} and {b.first} were at it again over dinner, and this time the plates went flying. The others want it settled.',
    cast: { a: {}, b: { with: 'apart' } },
    chronicle: { a: 'Came to blows with {b.first} over dinner.', b: 'Came to blows with {a.first} over dinner.' },
    choices: [
      {
        label: 'Put them to work together for a week.',
        outcomes: [
          {
            test: { stat: 'nerve', who: 'a', dc: 11 },
            text: 'A week of digging the same beds. By the end they\'re not friends, but they\'ve stopped counting each other\'s mistakes.',
            effects: [{ kind: 'bond', amount: 15 }],
          },
          {
            text: 'A week of digging the same beds, in silence. On the eighth day {b.first} asks for any other job in the Reach.',
            effects: [
              { kind: 'bond', amount: -5 },
              { kind: 'stress', who: 'both', amount: 4 },
            ],
          },
        ],
      },
      {
        label: 'Keep them apart.',
        outcomes: [{ text: 'They take turns at the fire. It works, mostly. Nobody enjoys the arrangement.', effects: [{ kind: 'stress', who: 'both', amount: 2 }] }],
      },
      {
        label: 'Let them fight it out.',
        lean: { mercy: -4 },
        outcomes: [
          {
            test: { stat: 'brawn', who: 'a', dc: 11 },
            text: '{a.first} puts {b.first} in the dirt and offers a hand. To everyone\'s surprise, {b.first} takes it.',
            effects: [
              { kind: 'hurt', who: 'b', amount: 3 },
              { kind: 'bond', amount: 10 },
            ],
          },
          {
            test: { chance: 0.4 },
            text: '{b.first} wins, {a.first} limps for days, and it is not over.',
            effects: [
              { kind: 'hurt', who: 'a', amount: 3 },
              { kind: 'bond', amount: -10 },
            ],
          },
          {
            text: 'Nobody wins. Both are bruised, and the Depot is two pairs of hands short for a day.',
            effects: [
              { kind: 'hurt', who: 'both', amount: 2 },
              { kind: 'bond', amount: -5 },
              { kind: 'stress', who: 'home', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Make them apologize, in front of everyone.',
        lean: { mercy: -2 },
        outcomes: [
          {
            test: { chance: 0.35 },
            text: 'Through their teeth, they do. Something shifts, a little.',
            effects: [
              { kind: 'bond', amount: 8 },
              { kind: 'stress', who: 'both', amount: 3 },
            ],
          },
          {
            text: 'They say the words. Nobody believes them, least of all each other.',
            effects: [
              { kind: 'bond', amount: -4 },
              { kind: 'stress', who: 'both', amount: 6 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        text: 'Nobody stepped in, so they settled it behind the freight cars. Both came back bloody, and nothing is settled.',
        effects: [
          { kind: 'hurt', who: 'both', amount: 3 },
          { kind: 'bond', amount: -15 },
          { kind: 'stress', who: 'home', amount: 3 },
        ],
      },
    ],
  },

  {
    id: 'grief',
    title: 'Grief at the fire',
    text: '{a.first} hasn\'t eaten since the news. Tonight {a.they} asked whether the Depot would do something, anything, to mark it.',
    cast: { a: { trait: 'grieving' }, b: {} },
    chronicle: { a: 'Asked the Depot to mark the loss.' },
    choices: [
      {
        label: 'Hold a wake, with the good rations.',
        outcomes: [
          {
            text: 'Everyone eats, someone sings badly, and {a.first} laughs for the first time in days.',
            effects: [
              { kind: 'supplies', change: { rations: -6 } },
              { kind: 'stress', who: 'home', amount: -8 },
              { kind: 'stress', who: 'a', amount: -6 },
              { kind: 'warm', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Ask {b.first} to sit with {a.first}.',
        outcomes: [
          {
            test: { close: true },
            text: '{b.first} sits up with {a.first} all night. Neither of them says much. It helps.',
            effects: [
              { kind: 'bond', amount: 10 },
              { kind: 'stress', who: 'a', amount: -8 },
            ],
          },
          {
            text: '{b.first} tries. {a.first} sends {b.them} away after an hour.',
            effects: [
              { kind: 'bond', amount: -3 },
              { kind: 'stress', who: 'a', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Give {a.first} work to do.',
        outcomes: [
          {
            test: { stat: 'nerve', who: 'a', dc: 10 },
            text: 'Work helps. {a.first} rebuilds the Garden fence by hand, every post of it.',
            effects: [
              { kind: 'practice', who: 'a', stat: 'brawn', amount: 2 },
              { kind: 'stress', who: 'a', amount: -4 },
            ],
          },
          {
            text: '{a.first} goes through the motions, and breaks two tools doing it.',
            effects: [
              { kind: 'supplies', change: { scrap: -3 } },
              { kind: 'stress', who: 'a', amount: 4 },
            ],
          },
        ],
      },
      {
        label: 'Leave {a.first} be.',
        outcomes: [
          { test: { chance: 0.3 }, text: 'Some things you get through alone. {a.first} does.', effects: [{ kind: 'stress', who: 'a', amount: -5 }] },
          { text: '{a.first} keeps to {a.themself}, and the Depot lets {a.them}.', effects: [{ kind: 'stress', who: 'a', amount: 4 }] },
        ],
      },
    ],
    unanswered: [
      {
        text: '{a.first} took the Depot\'s silence as an answer.',
        effects: [
          { kind: 'stress', who: 'a', amount: 8 },
          { kind: 'standing', who: 'a', amount: -4 },
        ],
      },
    ],
  },

  {
    id: 'floorboards',
    title: 'Under the floorboards',
    text: '{b.first} found a stash under the floorboards by {a.first}\'s cot: scrap, a few rations, a box of shells. {a.first} says {a.they} was saving it for a bad winter.',
    cast: { a: { trait: 'greedy' }, b: {} },
    chronicle: { a: 'Caught keeping a stash under the floorboards.', b: 'Found {a.first}\'s stash under the floorboards.' },
    choices: [
      {
        label: 'Into the stores, all of it.',
        lean: { mercy: -3 },
        outcomes: [
          {
            text: '{a.first} hands it over without a word, and eats alone for a week.',
            effects: [
              { kind: 'supplies', change: { scrap: 8, rations: 4, ammo: 6 } },
              { kind: 'stress', who: 'a', amount: 8 },
              { kind: 'bond', amount: -8 },
            ],
          },
        ],
      },
      {
        label: 'Let {a.first} keep it.',
        lean: { mercy: 4 },
        outcomes: [
          {
            text: '{a.first} keeps it, and {b.first} makes sure everyone hears about it.',
            effects: [
              { kind: 'stress', who: 'a', amount: -4 },
              { kind: 'standing', who: 'a', amount: -5 },
              { kind: 'bond', amount: -5 },
            ],
          },
        ],
      },
      {
        label: 'Split it: half to the stores.',
        outcomes: [
          {
            test: { chance: 0.5 },
            text: '{a.first} takes the deal, a little ashamed and a little relieved.',
            effects: [
              { kind: 'supplies', change: { scrap: 4, rations: 2, ammo: 3 } },
              { kind: 'stress', who: 'a', amount: 2 },
            ],
          },
          { text: '{a.first} takes the deal, and starts a new stash the same night.', effects: [{ kind: 'supplies', change: { scrap: 4, rations: 2, ammo: 3 } }] },
        ],
      },
      {
        label: 'Put {a.first} in charge of the stores.',
        outcomes: [
          {
            test: { stat: 'wits', who: 'a', dc: 11 },
            text: 'Set someone who hoards to count the shelves: {a.first} knows every trick, and nothing goes missing on {a.their} watch.',
            effects: [
              { kind: 'supplies', change: { scrap: 8, rations: 4, ammo: 6 } },
              { kind: 'practice', who: 'a', stat: 'wits', amount: 2 },
              { kind: 'stress', who: 'a', amount: -3 },
            ],
          },
          { text: 'It seemed clever at the time. By the end of the week the shelves are a little lighter.', effects: [{ kind: 'supplies', change: { rations: -5, scrap: -4 } }] },
        ],
      },
    ],
    unanswered: [
      {
        text: '{a.first} moved the stash before anyone decided anything. Nobody knows where it is now.',
        effects: [
          { kind: 'bond', amount: -8 },
          { kind: 'standing', who: 'a', amount: -3 },
        ],
      },
    ],
  },

  {
    id: 'sick_child',
    title: 'A sick child',
    text: 'A woman from the road is at the gate with a feverish boy. She has nothing to trade, and asks for medicine. {a.first} is looking at you.',
    cast: { a: {} },
    needs: { supplies: { meds: 3 } },
    chronicle: { a: 'Was at the gate when a woman came asking for medicine for her boy.' },
    choices: [
      {
        label: 'Give her the meds she needs.',
        lean: { open: 6, mercy: 10 },
        outcomes: [
          {
            test: { chance: 0.4 },
            text: 'Two weeks later she\'s back, the boy walking beside her, with a sack of shells she says she owes.',
            effects: [
              { kind: 'supplies', change: { meds: -3, ammo: 10 } },
              { kind: 'stress', who: 'home', amount: -4 },
            ],
          },
          {
            text: 'She cries, and goes. Everyone at the Depot stands a little straighter.',
            effects: [
              { kind: 'supplies', change: { meds: -3 } },
              { kind: 'stress', who: 'home', amount: -4 },
            ],
          },
        ],
      },
      {
        label: 'Give her one dose.',
        lean: { open: 2, mercy: 4 },
        outcomes: [
          {
            test: { chance: 0.5 },
            text: 'One dose is enough. She sends word with a caravan a week later: he lived.',
            effects: [
              { kind: 'supplies', change: { meds: -1 } },
              { kind: 'stress', who: 'home', amount: -2 },
            ],
          },
          {
            text: 'One dose wasn\'t enough. Nobody hears what happened to them, and nobody asks.',
            effects: [
              { kind: 'supplies', change: { meds: -1 } },
              { kind: 'stress', who: 'home', amount: 3 },
              { kind: 'stress', who: 'a', amount: 4 },
            ],
          },
        ],
      },
      {
        label: 'Turn her away.',
        lean: { open: -8, mercy: -6 },
        outcomes: [
          { test: { trait: 'cynic', who: 'a' }, text: '{a.first} closes the gate. "We can\'t save everyone." {a.They} believes it, mostly.', effects: [] },
          {
            text: '{a.first} closes the gate, and doesn\'t talk for the rest of the day.',
            effects: [
              { kind: 'stress', who: 'a', amount: 6 },
              { kind: 'stress', who: 'home', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Ask what she can do in return.',
        lean: { mercy: -3 },
        outcomes: [
          {
            test: { chance: 0.35 },
            text: 'She was a nurse, before. She stays three days, sets a broken finger, and leaves the Infirmary better stocked than she found it.',
            effects: [
              { kind: 'supplies', change: { meds: 2 } },
              { kind: 'practice', who: 'a', stat: 'wits', amount: 2 },
            ],
          },
          {
            text: 'She can\'t do anything but beg, and she\'s too proud for that. She leaves.',
            effects: [{ kind: 'stress', who: 'a', amount: 3 }],
          },
        ],
      },
    ],
    unanswered: [{ text: 'By the time anyone thought to answer, she had gone.', effects: [{ kind: 'stress', who: 'home', amount: 2 }] }],
  },

  {
    id: 'whose_kill',
    title: 'Whose kill was it?',
    text: 'Back from the Reach, {a.first} and {b.first} both tell the story of the same kill, and only one of them can be right. The Depot is taking sides.',
    cast: { a: {}, b: {} },
    chronicle: { a: 'Argued with {b.first} over whose kill it was.', b: 'Argued with {a.first} over whose kill it was.' },
    choices: [
      {
        label: 'Back {a.first}.',
        outcomes: [
          { test: { close: true }, text: 'Friends can laugh it off. {b.first} pours the next round.', effects: [{ kind: 'bond', amount: 2 }] },
          {
            text: '{b.first} goes quiet, and stays quiet.',
            effects: [
              { kind: 'bond', amount: -8 },
              { kind: 'stress', who: 'b', amount: 5 },
              { kind: 'standing', who: 'a', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Back {b.first}.',
        outcomes: [
          { test: { close: true }, text: '{a.first} grins and lets {b.first} have it. "Next one\'s mine."', effects: [{ kind: 'bond', amount: 2 }] },
          {
            text: '{a.first} goes quiet, and stays quiet.',
            effects: [
              { kind: 'bond', amount: -8 },
              { kind: 'stress', who: 'a', amount: 5 },
              { kind: 'standing', who: 'b', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'Say it was both of them.',
        outcomes: [
          { test: { chance: 0.5 }, text: 'Good enough. They drink to it.', effects: [{ kind: 'bond', amount: 5 }] },
          { text: 'Neither of them likes sharing it.', effects: [{ kind: 'bond', amount: -3 }] },
        ],
      },
      {
        label: 'Tell them nobody cares who killed what.',
        outcomes: [
          {
            test: { trait: 'hothead', who: 'a' },
            text: '{a.first} cares, a lot, and says so with a chair.',
            effects: [
              { kind: 'hurt', who: 'b', amount: 1 },
              { kind: 'bond', amount: -10 },
            ],
          },
          { text: 'It ends the argument and spoils the evening.', effects: [{ kind: 'stress', who: 'both', amount: 3 }] },
        ],
      },
    ],
    unanswered: [
      {
        test: { stat: 'aim', who: 'a', dc: 11 },
        text: 'They settled it with a shooting contest at dawn and two wasted boxes of shells. {a.first} won, and {b.first} says the wind changed.',
        effects: [
          { kind: 'supplies', change: { ammo: -6 } },
          { kind: 'bond', amount: -5 },
          { kind: 'stress', who: 'b', amount: 4 },
        ],
      },
      {
        text: 'They settled it with a shooting contest at dawn and two wasted boxes of shells. {b.first} won, and {a.first} wants a rematch.',
        effects: [
          { kind: 'supplies', change: { ammo: -6 } },
          { kind: 'bond', amount: -5 },
          { kind: 'stress', who: 'a', amount: 4 },
        ],
      },
    ],
  },

  {
    id: 'old_map',
    title: 'An old map',
    text: '{a.first} found a map in the station master\'s desk, marked in red pencil. Most of the marks are places the Depot knows. One isn\'t.',
    cast: { a: {} },
    needs: { undiscovered: true },
    chronicle: { a: 'Found an old map in the station master\'s desk.' },
    choices: [
      {
        label: 'Trust the map.',
        outcomes: [
          {
            test: { chance: 0.6 },
            text: 'The red mark is real: {place}, a place nobody at the Depot has seen. It\'s on the Reach map now.',
            effects: [{ kind: 'reveal' }, { kind: 'practice', who: 'a', stat: 'wits', amount: 1 }],
          },
          { text: 'The red mark is a gas station that burned down years ago. {a.first} keeps the map anyway.', effects: [{ kind: 'stress', who: 'a', amount: 2 }] },
        ],
      },
      {
        label: 'Sell it to a caravan.',
        outcomes: [{ text: 'A trader pays eight scrap for it, and seems pleased about it, which is worrying.', effects: [{ kind: 'supplies', change: { scrap: 8 } }] }],
      },
      {
        label: 'Have {a.first} check it against the radio chatter.',
        outcomes: [
          { test: { stat: 'wits', who: 'a', dc: 10 }, text: '{a.first} matches the mark to a call sign that keeps coming up: {place}. It\'s on the Reach map now.', effects: [{ kind: 'reveal' }] },
          { text: 'Nights of static, and nothing that matches. The map goes in a drawer.', effects: [{ kind: 'stress', who: 'a', amount: 2 }] },
        ],
      },
      {
        label: 'Burn it. Maps get people killed.',
        outcomes: [
          { test: { trait: 'cautious', who: 'a' }, text: '"Good," says {a.first}, and feeds it to the fire {a.themself}.', effects: [{ kind: 'stress', who: 'a', amount: -3 }] },
          { text: '{a.first} watches it burn. "You might be right." {a.They} doesn\'t sound sure.', effects: [{ kind: 'stress', who: 'a', amount: 3 }] },
        ],
      },
    ],
    unanswered: [{ text: '{a.first} pinned the map above {a.their} cot, and stares at it every night.', effects: [{ kind: 'stress', who: 'a', amount: 3 }] }],
  },

  {
    id: 'party',
    title: 'They want a party',
    text: '{a.first} and {b.first} want to mark their time together. They\'d like the whole Depot there, and the good rations.',
    cast: { a: {}, b: { with: 'partner' } },
    needs: { supplies: { rations: 10 } },
    chronicle: { a: 'Asked the Depot for a party with {b.first}.', b: 'Asked the Depot for a party with {a.first}.' },
    choices: [
      {
        label: 'Throw the party.',
        outcomes: [
          {
            text: 'Someone finds a fiddle, someone else finds a bottle, and for one night the Reach is a long way off.',
            effects: [
              { kind: 'supplies', change: { rations: -10 } },
              { kind: 'stress', who: 'home', amount: -10 },
              { kind: 'warm', amount: 2 },
            ],
          },
        ],
      },
      {
        label: 'A toast, nothing more.',
        outcomes: [
          {
            text: 'A toast at the fire. It\'s enough for them.',
            effects: [
              { kind: 'supplies', change: { rations: -2 } },
              { kind: 'stress', who: 'both', amount: -5 },
            ],
          },
        ],
      },
      {
        label: 'Not now.',
        outcomes: [
          {
            test: { chance: 0.3 },
            text: 'They throw it anyway, behind the freight cars, with rations they\'d been saving.',
            effects: [
              { kind: 'supplies', change: { rations: -4 } },
              { kind: 'stress', who: 'both', amount: -5 },
            ],
          },
          { text: 'They take it well, to your face.', effects: [{ kind: 'stress', who: 'both', amount: 5 }] },
        ],
      },
      {
        label: 'Make it a feast for anyone on the road.',
        lean: { open: 8, mercy: 2 },
        outcomes: [
          {
            test: { chance: 0.5 },
            text: 'Word gets around. Travelers come in for the food, and one of them asks to stay.',
            effects: [
              { kind: 'supplies', change: { rations: -16 } },
              { kind: 'stress', who: 'home', amount: -10 },
              { kind: 'wanderer' },
            ],
          },
          {
            text: 'Half the Reach seems to come, eat, and leave.',
            effects: [
              { kind: 'supplies', change: { rations: -16 } },
              { kind: 'stress', who: 'home', amount: -6 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        text: 'Nobody answered, so they threw it themselves, with the rations they thought they had coming.',
        effects: [
          { kind: 'supplies', change: { rations: -8 } },
          { kind: 'stress', who: 'both', amount: -6 },
        ],
      },
    ],
  },

  {
    id: 'asleep_on_watch',
    title: 'Asleep on watch',
    text: '{b.first} says {a.first} was asleep on watch last night. {a.first} says {a.they} was resting {a.their} eyes. Anything could have walked in.',
    cast: { a: {}, b: {} },
    chronicle: { a: 'Accused by {b.first} of sleeping on watch.', b: 'Caught {a.first} asleep on watch.' },
    choices: [
      {
        label: 'Double watches for {a.first}.',
        lean: { mercy: -4 },
        outcomes: [
          {
            test: { stat: 'nerve', who: 'a', dc: 10 },
            text: '{a.first} takes it, and doesn\'t close {a.their} eyes on watch again.',
            effects: [
              { kind: 'practice', who: 'a', stat: 'nerve', amount: 2 },
              { kind: 'stress', who: 'a', amount: 6 },
            ],
          },
          {
            text: '{a.first} takes it badly, and blames {b.first} for every hour of it.',
            effects: [
              { kind: 'stress', who: 'a', amount: 8 },
              { kind: 'bond', amount: -8 },
            ],
          },
        ],
      },
      {
        label: 'Believe {a.first}.',
        lean: { mercy: 4 },
        outcomes: [
          { test: { chance: 0.6 }, text: 'Nothing comes of it, except that {b.first} feels nobody listened.', effects: [{ kind: 'bond', amount: -4 }] },
          {
            text: 'Two nights later, someone cut through the fence while {a.first} watched the stars, and took scrap before anyone woke.',
            effects: [
              { kind: 'supplies', change: { scrap: -10 } },
              { kind: 'stress', who: 'home', amount: 4 },
            ],
          },
        ],
      },
      {
        label: 'Put {b.first} on watch with {a.first}.',
        outcomes: [
          { test: { close: true }, text: 'Two on watch talk the night away. Nobody sleeps, and nothing gets in.', effects: [{ kind: 'bond', amount: 6 }] },
          {
            text: 'Two on watch who can\'t stand each other: nobody sleeps, out of spite.',
            effects: [
              { kind: 'bond', amount: -6 },
              { kind: 'stress', who: 'both', amount: 3 },
            ],
          },
        ],
      },
      {
        label: 'Let it go.',
        lean: { mercy: 2 },
        outcomes: [
          {
            text: '{b.first} lets it go too, loudly, to anyone who will listen.',
            effects: [
              { kind: 'standing', who: 'a', amount: -3 },
              { kind: 'stress', who: 'b', amount: 3 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        text: '{b.first} told everyone, and nobody has trusted {a.first} with a watch since.',
        effects: [
          { kind: 'standing', who: 'a', amount: -5 },
          { kind: 'stress', who: 'a', amount: 5 },
        ],
      },
    ],
  },
  {
    // A feud bad enough that someone walks out (step 17, 1.9.0).
    id: 'them_or_me',
    title: 'Them or me',
    text: '{a.first} has a bag packed by the gate. "{b.first} goes, or I do," {a.they} says, loud enough for the whole Depot to hear. {b.first} says nothing, which is worse.',
    cast: { a: {}, b: { with: 'feud' } },
    chronicle: { a: 'Told the Depot it was {b.first} or {a.them}.', b: 'Heard {a.first} say it was {b.them} or {a.them}.' },
    choices: [
      {
        label: 'Ask {b.first} to leave.',
        lean: { mercy: -4 },
        outcomes: [
          {
            test: { trait: 'loyal', who: 'b' },
            text: '{b.first} goes without a word, and stops at the gate to look back once. Some of the others think the wrong one went.',
            effects: [
              { kind: 'leaves', who: 'b', reason: 'Left the Depot when asked to, rather than live with {a.first}.' },
              { kind: 'stress', who: 'a', amount: -10 },
              { kind: 'standing', who: 'a', amount: -8 },
            ],
          },
          {
            text: '{b.first} doesn\'t argue. By noon {b.they} is a speck on the road with what {b.they} carries, and the Depot is quieter.',
            effects: [
              { kind: 'leaves', who: 'b', reason: 'Left the Depot when asked to, rather than live with {a.first}.' },
              { kind: 'stress', who: 'a', amount: -10 },
              { kind: 'standing', who: 'a', amount: -4 },
            ],
          },
        ],
      },
      {
        label: 'Let {a.first} go, then.',
        outcomes: [
          {
            test: { chance: 0.25 },
            text: '{a.first} gets as far as the gate, puts the bag down, and comes back for dinner. Nobody mentions it. It is not over with {b.first}, but it is quieter.',
            effects: [
              { kind: 'stress', who: 'a', amount: 6 },
              { kind: 'bond', amount: 5 },
            ],
          },
          {
            text: 'Nobody stops {a.first}. {b.first} watches from the fire until {a.they} is out of sight.',
            effects: [
              { kind: 'leaves', who: 'a', reason: 'Left the Depot over the feud with {b.first}.' },
              { kind: 'stress', who: 'b', amount: -8 },
            ],
          },
        ],
      },
      {
        label: 'Sit them down and talk it through.',
        outcomes: [
          {
            test: { stat: 'nerve', who: 'best', dc: 13 },
            text: 'It takes all night and most of a bottle. By morning they aren\'t friends, but {a.first} unpacks the bag.',
            effects: [
              { kind: 'bond', amount: 30 },
              { kind: 'stress', who: 'both', amount: -5 },
            ],
          },
          {
            test: { chance: 0.5 },
            text: '{a.first} unpacks the bag. Nothing is settled; they just ran out of shouting.',
            effects: [{ kind: 'stress', who: 'both', amount: 5 }],
          },
          {
            text: 'Halfway through, {a.first} stands up, picks up the bag and walks out of the gate without another word.',
            effects: [
              { kind: 'leaves', who: 'a', reason: 'Walked out in the middle of a talk meant to settle the feud with {b.first}.' },
              { kind: 'stress', who: 'b', amount: 5 },
            ],
          },
        ],
      },
      {
        label: 'Give them a week apart.',
        outcomes: [
          {
            test: { chance: 0.4 },
            text: 'A week of not seeing each other does more than any talk would have. The bag goes back under {a.first}\'s bunk.',
            effects: [{ kind: 'bond', amount: 15 }],
          },
          {
            text: 'A week apart, and on the eighth morning they meet at the water barrel and it starts all over again.',
            effects: [
              { kind: 'bond', amount: -5 },
              { kind: 'stress', who: 'both', amount: 4 },
            ],
          },
        ],
      },
    ],
    unanswered: [
      {
        test: { chance: 0.5 },
        text: '{a.first} didn\'t wait for an answer. The bag, and a week of rations, were gone by morning.',
        effects: [
          { kind: 'leaves', who: 'a', reason: 'Left the Depot in the night over the feud with {b.first}.' },
          { kind: 'supplies', change: { rations: -7 } },
        ],
      },
      {
        text: '{a.first} and {b.first} settled it with fists behind the bunks. {b.first} limps for a week, and {a.first} left anyway.',
        effects: [
          { kind: 'hurt', who: 'b', amount: 4 },
          { kind: 'leaves', who: 'a', reason: 'Fought {b.first} one last time, and left the Depot.' },
        ],
      },
    ],
  },
  // ------------------------------------------------------------ the Vultures' envoys (§7.11)
  // They come on the Vultures' own schedule, with one of their people as {v}.
  {
    id: 'vulture_first_contact',
    title: 'Black feathers at the gate',
    text: '{v.first} {v.last} of the Vultures is at the gate, alone, hands where everyone can see them. "The Reach is big. We\'d like to keep it that way: you work your places, we work ours." {a.first} went out to hear {v.them} out.',
    cast: { a: {} },
    needs: { vultures: { first: true } },
    chronicle: { a: 'Met {v.first} {v.last} of the Vultures at the gate.' },
    choices: [
      {
        label: 'Agree: your places and ours.',
        lean: { mercy: 2 },
        outcomes: [{ text: '{v.first} nods once and leaves the way {v.they} came. The Vultures will remember that the Depot talked first.', effects: [{ kind: 'vultures', standing: 20 }] }],
      },
      {
        label: 'Ask {v.them} in for a meal.',
        lean: { open: 8, mercy: 4 },
        outcomes: [
          {
            test: { stat: 'nerve', who: 'a', dc: 10 },
            text: '{v.first} eats like someone who hasn\'t in a while, and talks more than {v.they} meant to: about the Vultures, and about a place the Depot hasn\'t found, {place}.',
            effects: [{ kind: 'supplies', change: { rations: -6 } }, { kind: 'vultures', standing: 15 }, { kind: 'reveal' }],
          },
          { text: '{v.first} eats in silence, thanks {a.first}, and goes. Hard to say what {v.they} made of the place.', effects: [{ kind: 'supplies', change: { rations: -6 } }, { kind: 'vultures', standing: 10 }] },
        ],
      },
      {
        label: 'Tell {v.them} the Reach is ours.',
        lean: { open: -6, mercy: -2 },
        outcomes: [
          {
            test: { stat: 'nerve', who: 'best', dc: 12 },
            text: '{v.first} looks at the fence, the people on it, and nods slowly. "We\'ll see." It sounded more like respect than a threat.',
            effects: [{ kind: 'vultures', standing: -10 }],
          },
          { text: '{v.first} laughs. "We\'ll see." It sounded like a threat.', effects: [{ kind: 'vultures', standing: -20 }] },
        ],
      },
      {
        label: 'Take {v.them} prisoner.',
        lean: { open: -4, mercy: -10 },
        outcomes: [
          { test: { chance: 0.7 }, text: '{a.first} and two others have {v.first} on the ground before {v.they} can run. The Vultures will hear of it by nightfall.', effects: [{ kind: 'captured' }, { kind: 'vultures', standing: -40 }] },
          { text: '{v.first} is faster than {v.they} looks, and over the fence before anyone reaches {v.them}. The Vultures will hear of it by nightfall.', effects: [{ kind: 'vultures', standing: -30 }] },
        ],
      },
    ],
    unanswered: [{ text: 'Nobody came out to talk. {v.first} waited an hour at the gate, spat, and left.', effects: [{ kind: 'vultures', standing: -5 }] }],
  },
  {
    id: 'vulture_tribute',
    title: 'A toll for the Reach',
    text: '{v.first} is back, with more of them this time, waiting just out of range. "Everybody who works the Reach pays the Vultures. Thirty scrap and twenty rations, and your crews come home." {a.first} is the one at the gate.',
    cast: { a: {} },
    needs: { vultures: { bands: ['war', 'wary'], minStrength: 40 } },
    choices: [
      {
        label: 'Pay it.',
        lean: { mercy: 4 },
        outcomes: [{ text: '{v.first} counts it twice, and they go. For now, the roads are quieter.', effects: [{ kind: 'supplies', change: { scrap: -30, rations: -20 } }, { kind: 'vultures', standing: 10, strength: 2 }] }],
      },
      {
        label: 'Haggle.',
        outcomes: [
          {
            test: { stat: 'nerve', who: 'best', dc: 12 },
            text: 'It takes an hour at the gate, but {v.first} goes away with half, and something like a grin.',
            effects: [{ kind: 'supplies', change: { scrap: -15, rations: -10 } }, { kind: 'vultures', standing: 5, strength: 1 }],
          },
          {
            text: '{v.first} doesn\'t haggle. The Depot pays the full toll, and a little more for the trouble.',
            effects: [{ kind: 'supplies', change: { scrap: -35, rations: -20 } }, { kind: 'vultures', standing: 5, strength: 2 }],
          },
        ],
      },
      {
        label: 'Refuse.',
        lean: { mercy: -4 },
        outcomes: [
          { test: { chance: 0.5 }, text: '{v.first} shrugs. "Your funeral." They go, slowly.', effects: [{ kind: 'vultures', standing: -15 }] },
          { text: 'They don\'t wait for the funeral.', effects: [{ kind: 'vultures', standing: -15 }, { kind: 'raid' }] },
        ],
      },
      {
        label: 'Take {v.first} prisoner.',
        lean: { mercy: -10 },
        outcomes: [
          { test: { stat: 'aim', who: 'best', dc: 11 }, text: 'Two shots over their heads, and the rest of them scatter. {v.first} doesn\'t get as far.', effects: [{ kind: 'captured' }, { kind: 'vultures', standing: -30 }] },
          { text: 'They were ready for that. {a.first} comes back inside bleeding, and {v.first} comes back not at all.', effects: [{ kind: 'hurt', who: 'a', amount: 6 }, { kind: 'vultures', standing: -25 }] },
        ],
      },
    ],
    unanswered: [{ text: 'Nobody answered. The Vultures took their toll anyway, from the gardens, in the night.', effects: [{ kind: 'supplies', change: { rations: -25 } }, { kind: 'vultures', standing: -5 }] }],
  },
  {
    id: 'vulture_trade',
    title: 'A deal with the Vultures',
    text: '{v.first} has a cart of salvage and a proposal for {a.first}: "Your rations for our tech. You\'ve more mouths than parts, and we\'re the other way round." Twenty rations for eight tech.',
    cast: { a: {} },
    needs: { vultures: { bands: ['truce', 'trade'] }, supplies: { rations: 20 } },
    choices: [
      {
        label: 'Deal.',
        lean: { open: 3 },
        outcomes: [{ text: 'They load the rations and unload the tech, and {v.first} shakes {a.first}\'s hand.', effects: [{ kind: 'supplies', change: { rations: -20, tech: 8 } }, { kind: 'vultures', standing: 5 }] }],
      },
      {
        label: 'Ask for more.',
        outcomes: [
          { test: { stat: 'nerve', who: 'a', dc: 11 }, text: '{v.first} grumbles, and throws in four more.', effects: [{ kind: 'supplies', change: { rations: -20, tech: 12 } }, { kind: 'vultures', standing: 3 }] },
          { text: '{v.first} turns the cart around. "Some other day."', effects: [{ kind: 'vultures', standing: -3 }] },
        ],
      },
      {
        label: 'Ask what they\'ve heard instead.',
        outcomes: [{ text: '{v.first} trades gossip for a cup of something hot: a place the Depot hasn\'t found, {place}.', effects: [{ kind: 'reveal' }, { kind: 'vultures', standing: 2 }] }],
      },
      {
        label: 'Not today.',
        lean: { open: -3 },
        outcomes: [{ text: '{v.first} shrugs. There\'ll be other days.', effects: [{ kind: 'vultures', standing: -2 }] }],
      },
    ],
    unanswered: [{ text: '{v.first} waited at the gate until dark, and took the cart home.', effects: [{ kind: 'vultures', standing: -3 }] }],
  },
  {
    id: 'vulture_truce_offer',
    title: 'Peace, or something like it',
    text: '{v.first} comes under a white rag tied to a pole. "This is costing us both. A truce: nobody hits anybody\'s camp, crews pass crews." {a.first} has the gate.',
    cast: { a: {} },
    needs: { vultures: { bands: ['war'] } },
    choices: [
      {
        label: 'Accept.',
        lean: { mercy: 6 },
        outcomes: [{ text: '{v.first} ties the rag to the gate and leaves it there. The Depot leaves it there too.', effects: [{ kind: 'vultures', atLeast: 10 }] }],
      },
      {
        label: 'Make them pay for it.',
        lean: { mercy: -3 },
        outcomes: [
          {
            test: { stat: 'nerve', who: 'best', dc: 12 },
            text: 'It costs the Vultures twenty scrap and ten meds, and {v.first} pays it with a straight face.',
            effects: [{ kind: 'supplies', change: { scrap: 20, meds: 10 } }, { kind: 'vultures', atLeast: 10 }],
          },
          { text: '{v.first} walks away. The war goes on.', effects: [{ kind: 'vultures', standing: -5 }] },
        ],
      },
      {
        label: 'Refuse.',
        lean: { mercy: -5 },
        outcomes: [{ text: '{v.first} takes the rag down and goes. The war goes on.', effects: [{ kind: 'vultures', standing: -5 }] }],
      },
      {
        label: 'Take the messenger.',
        lean: { mercy: -10 },
        outcomes: [
          {
            test: { chance: 0.6 },
            text: 'They have {v.first} before {v.they} gets the pole down. Not everyone at the Depot liked how.',
            effects: [{ kind: 'captured' }, { kind: 'vultures', standing: -20 }, { kind: 'stress', who: 'home', amount: 4 }],
          },
          { text: '{v.first} got away, and so did any chance of peace for a while.', effects: [{ kind: 'vultures', standing: -20 }] },
        ],
      },
    ],
    unanswered: [{ text: 'Nobody came out under a white flag of their own. {v.first} left the rag on the gate, and the war went on.', effects: [] }],
  },
  {
    id: 'vulture_defector',
    title: 'A Vulture at the gate',
    text: 'Someone is at the gate with the black feathers torn off {s.their} collar: {s.first}, who says the Vultures are no place for {s.them} any more. "I know how they work. Let me in." {v.first} won\'t like it, whatever the Depot does. {a.first} keeps an eye on {s.them}.',
    cast: { a: {} },
    needs: { vultures: {}, stranger: true },
    choices: [
      {
        label: 'Let {s.them} in.',
        lean: { open: 8, mercy: 2 },
        outcomes: [{ text: '{s.first} takes the bunk nobody wanted, and the Vultures are a little smaller tonight.', effects: [{ kind: 'joins' }, { kind: 'vultures', standing: -10, strength: -3 }] }],
      },
      {
        label: 'Hear {s.them} out, then send {s.them} on.',
        lean: { open: -2 },
        outcomes: [{ text: '{s.first} talks for an hour: where they go, who they fear. One of the places is {place}. Then {s.they} goes, toward the edge of the Reach.', effects: [{ kind: 'reveal' }] }],
      },
      {
        label: 'Send {s.them} back to the Vultures.',
        lean: { open: -6, mercy: -6 },
        outcomes: [{ text: '{v.first} comes for {s.first} the next morning, and nods at the gate on the way out.', effects: [{ kind: 'vultures', standing: 10 }, { kind: 'stress', who: 'a', amount: 4 }] }],
      },
      {
        label: 'Turn {s.them} away.',
        outcomes: [{ text: '{s.first} goes, without looking back.', effects: [] }],
      },
    ],
    unanswered: [{ text: '{s.first} waited a night at the gate, and moved on toward the edge of the Reach.', effects: [] }],
  },
  {
    id: 'vulture_exchange',
    title: 'A prisoner exchange',
    text: '{v.first} wants {p.first} back. "Twenty-five scrap and ten tech. More than {p.they}\'s worth, between us." {p.first} is listening from the storeroom. {a.first} has the gate.',
    cast: { a: {} },
    needs: { vultures: { prisoner: true } },
    choices: [
      {
        label: 'Agree.',
        lean: { mercy: 4 },
        outcomes: [{ text: '{p.first} walks out to {v.first} without a word, and the scrap and tech come in.', effects: [{ kind: 'released' }, { kind: 'supplies', change: { scrap: 25, tech: 10 } }, { kind: 'vultures', standing: 15 }] }],
      },
      {
        label: 'Ask for more.',
        outcomes: [
          { test: { stat: 'nerve', who: 'best', dc: 12 }, text: '{v.first} pays forty scrap and fifteen tech, and doesn\'t look happy about it.', effects: [{ kind: 'released' }, { kind: 'supplies', change: { scrap: 40, tech: 15 } }, { kind: 'vultures', standing: 10 }] },
          { text: '"Keep {p.them}, then." {v.first} doesn\'t look back.', effects: [{ kind: 'vultures', standing: -5 }] },
        ],
      },
      {
        label: 'Let {p.first} go for nothing.',
        lean: { mercy: 10 },
        outcomes: [{ text: '{p.first} stops at the gate, looks back once, and goes with {v.first}.', effects: [{ kind: 'released' }, { kind: 'vultures', standing: 20 }] }],
      },
      {
        label: '{p.first} stays.',
        lean: { mercy: -6 },
        outcomes: [{ text: '{v.first} goes. {p.first} watches {v.them} go.', effects: [{ kind: 'vultures', standing: -10 }] }],
      },
    ],
    unanswered: [{ text: 'Nobody answered. {v.first} left, and {p.first} watched {v.them} go.', effects: [{ kind: 'vultures', standing: -5 }] }],
  },
];

export function getDilemma(id: string): DilemmaDef {
  const d = DILEMMAS.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown dilemma: ${id}`);
  return d;
}
