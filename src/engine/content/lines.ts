/**
 * What people say (§4.7, 3.19.0, step 7): short lines in their own voice, eight words at most, shown in a bubble over
 * them in the yard now and then, and on the battle stage when someone goes down, makes a kill or is pulled back up.
 * Aviel (2026-12-01): a bubble or two a visit to the yard; in the yard and on the fight stage only; text, no voices.
 *
 * Placeholders: {b} someone else's first name; {place} a place; {dead} someone gone; {thing} a trinket and {athing} with its article;
 * {building} a building; {nemesis} a named enemy. A line that needs one is only picked when there is one.
 */
import type { BuildingId, WantKind } from '../types.ts';

/** By trait: every personality, earned and stress trait has some (`lines.test.ts` fails otherwise). */
export const TRAIT_LINES: Readonly<Record<string, readonly string[]>> = {
  brave: ['Somebody has to go first.', 'I’ll take the door. I always do.', 'Scared? Sure. Going anyway.'],
  cowardly: ['I’m not going back out there.', 'Did anyone else hear that?', 'Someone else can be the hero.'],
  loyal: ['I don’t leave people behind.', 'Whatever happens, we stick together.', 'You’d do the same for me.'],
  loner: ['Too many people here today.', 'I’ll eat over there, thanks.', 'Quiet is underrated.'],
  greedy: ['Bet there’s more out there.', 'That’s mine. I saw it first.', 'Who’s counting the scrap? I am.'],
  generous: ['Take mine, I’m not hungry.', 'Everyone eats first. Then me.', 'Here. You need it more.'],
  hothead: ['Say that again. Go on.', 'Somebody’s getting a fist today.', 'I’m fine! Stop asking!'],
  calm: ['Breathe. It’ll keep till morning.', 'Nothing’s on fire. Yet.', 'One thing at a time.'],
  curious: ['What do you think’s under there?', 'I wonder what’s over the next hill.', 'I just want to look.'],
  cautious: ['Check the fence again, would you?', 'Slow is how we get home.', 'I counted the exits. Twice.'],
  optimist: ['Tomorrow’s going to be better.', 'We’re still here, aren’t we?', 'Could be worse. Could be raining.'],
  cynic: ['It’ll go wrong. It always does.', 'Hope is for people with food.', 'Sure. And I’m the mayor.'],
  tinkerer: ['Give me an hour with it.', 'It’s not dead, just sulking.', 'Who took my good wrench?'],
  patcher: ['Scrapes go bad fast out here.', 'Keep it clean or lose it.', 'Who’s been bleeding on my bandages?'],
  lucky: ['Something good’s coming. I can feel it.', 'Found a coin today. Heads up.', 'Never lost a bet yet.'],
  unlucky: ['Stepped in it again. Of course.', 'Why does it always happen to me?', 'Don’t stand too close.'],
  glutton: ['Is it supper yet?', 'I could eat a whole goat.', 'Anyone finishing that?'],
  animal_lover: ['Every stray deserves a name.', 'The crows know my face now.', 'Animals don’t lie to you.'],
  steady: ['I used to run. Not anymore.', 'Easy. I’ve got this.', 'Hands don’t shake now.'],
  veteran: ['Seen worse. Plenty worse.', 'Forty runs. Still counting.', 'Rookies. Every one of them.'],
  rad_hardened: ['Glow doesn’t bother me much now.', 'I barely notice the counters anymore.'],
  survivor: ['Death had its chance with me.', 'They tried. I’m still breathing.', 'Every day’s extra now.'],
  dead_eye: ['One breath, one shot.', 'I never miss twice.', 'Wind’s from the east today.'],
  scav: ['Always check under the floor.', 'Smell that? Old copper.', 'Best stuff is behind the worst doors.'],
  tough_as_nails: ['Knock me down. I get up.', 'This? It’s a scratch.', 'Hit harder next time.'],
  hardened: ['Nothing gets to me anymore.', 'I stopped counting the dead.', 'Cry later. Work now.'],
  vengeful: ['I haven’t forgotten. I won’t.', 'Someone out there owes me.', 'They’ll pay for it. All of it.'],
  beast_friend: ['The dogs out there know me.', 'Even ferals can be reasoned with.'],
  jittery: ['Did the fence just move?', 'My hands won’t stop. Sorry.', 'Don’t sneak up on me!'],
  paranoid: ['Who’s been in my things?', 'Somebody’s watching the gate. I know it.', 'Don’t trust the quiet ones.'],
  drinker: ['Just one to take the edge off.', 'Who hid the bottle?', 'Tonight I drink. Tomorrow, maybe.'],
  haunted: ['I keep seeing it. Every night.', 'Don’t ask me about it.', 'Some places don’t let you go.'],
  unshakable: ['I broke once. Never again.', 'Bring it. I’m ready.', 'Fear’s just weather.'],
};

/** By how someone is right now. */
export const MOOD_LINES = {
  stressed: ['I can’t do this much longer.', 'Just need one quiet night.', 'Everything’s too loud today.', 'I need to sit down.'],
  wounded: ['It only hurts when I breathe.', 'Give me a day. Maybe two.', 'Patch me up and send me out.'],
  badly: ['I’m not going anywhere soon.', 'Don’t look at the leg.', 'Stay with me a while?'],
  fever: ['Everything’s spinning a bit.', 'Is it hot, or is it me?', 'Keep the bucket close.'],
  tired: ['Back in one piece. Barely.', 'Wake me tomorrow. Late.', 'My feet are done.'],
  grieving: ['I keep setting a place for {dead}.', '{dead} would’ve laughed at that.', 'It should’ve been me, not {dead}.'],
  expecting: ['Kicking again. Strong one.', 'A whole new person. Here.', 'Nobody touch my rations.'],
  hungry: ['When did we last eat properly?', 'My belt’s on the last hole.', 'Rations are getting thin.'],
  happy: ['Good day today. I mean it.', 'Feels almost like home.', 'Quiet day. I’ll take it.'],
} as const;

/** About someone else at home. */
export const BOND_LINES = {
  partner: ['Has anyone seen {b}?', '{b} snores, you know. Loudly.', 'I worry when {b}’s out there.'],
  bonded: ['{b} saved my neck once. Twice.', 'Me and {b}, we’re all right.', 'If {b} goes, I go.'],
  rival: ['{b} always has to win.', 'Watch {b}. Just watch.', 'Of course {b} got the good boots.'],
  feud: ['Keep {b} away from me.', 'One more word from {b}...', 'I’m not sharing a fire with {b}.'],
} as const;

/** At a post, by building. */
export const POST_LINES: Readonly<Record<BuildingId, readonly string[]>> = {
  bunks: ['Somebody’s left boots on my bed.', 'Best sleep I’ve had in years.'],
  garden: ['These beans won’t water themselves.', 'Something’s eating the squash again.', 'Dirt under my nails. Feels right.'],
  scrapyard: ['There’s always more under the pile.', 'Mind the sharp edges.', 'Half of this is still good.'],
  firepit: ['Pull up a log. Stay a while.', 'Who wants a story?', 'Keep the fire going, would you?'],
  infirmary: ['Wash your hands first.', 'Lie still. That’s an order.', 'We’re low on clean cloth.'],
  workshop: ['Nearly got it. Nearly.', 'Pass the pliers, would you?', 'Made a dozen rounds today.'],
  radio_tower: ['Mostly static. Mostly.', 'Somebody out there is talking.', 'Turn it down a hair.'],
  watchtower: ['Quiet out there. Too quiet.', 'Dust on the road. Probably nothing.', 'I can see for miles up here.'],
  training_yard: ['Again. Faster this time.', 'Keep your guard up!', 'My arms are jelly.'],
};

/** Someone who wants something says so (the want shows on their sheet and the top of the Depot's yard too). */
export const WANT_LINES: Readonly<Record<WantKind, readonly string[]>> = {
  place: ['There’s something at {place}. For me.', 'Somebody take me to {place}.'],
  trinket: ['If anyone finds {athing}, it’s mine.', 'I’d give a lot for {athing}.', 'Keep an eye out for {athing}.'],
  nemesis: ['I want {nemesis} dead. Soon.', 'Nobody rests while {nemesis} walks.', 'Bring me {nemesis}’s head.'],
  rest: ['Just one day off. That’s all.', 'I need a day doing nothing.', 'Let me sit by the fire tomorrow.'],
  post: ['Put me on the {building}. Please.', 'I’d be good at the {building}.', 'Let me work the {building}.'],
  apart: ['Don’t send me out with {b}.', 'Not with {b}. Anyone but {b}.', 'Keep {b} off my crew.'],
};

/** Wanting to go back where someone died ({dead}), or to see somewhere for themselves: used instead of `place`'s. */
export const PLACE_WANT_LINES = {
  lost: ['I need to see {place} again.', 'Take me back to {place}. Please.', 'I left {dead} at {place}.'],
  see: ['I want to see {place} for myself.', 'What’s really at {place}, I wonder?'],
} as const;

/** In a fight, on the battle stage. */
export const FIGHT_LINES = {
  /** Someone of the crew sees {b} go down. */
  down: ['Get up, {b}! Get up!', '{b}! No!', 'Somebody get to {b}!', 'Hang on, {b}!', 'They got {b}!'],
  /** A kill. */
  kill: ['One less.', 'Stay down.', 'Next!', 'That’s for the Depot.', 'Got it!'],
  /** Pulling {b} back to their feet, or patching them up. */
  save: ['I’ve got you, {b}.', 'Hold on, {b}. Nearly done.', 'Not today, {b}.', 'Breathe, {b}. Breathe.'],
  /** Taking a hard hit. */
  hurt: ['Argh! I’m fine!', 'That’s going to bruise.', 'Is that blood? That’s mine.'],
  /** A kill when a bonded friend of theirs is down or dead in the fight: for them. */
  avenge: ['For {b}.', 'That was for {b}.'],
} as const;

/** In a fight, in someone's own voice: used instead of the general ones now and then, by trait. */
export const FIGHT_TRAIT_LINES: Readonly<Record<string, Partial<Record<'down' | 'kill' | 'hurt', readonly string[]>>>> = {
  hothead: { kill: ['Who’s next? Come on!', 'Is that all you’ve got?'], hurt: ['Oh, now I’m angry.'] },
  brave: { down: ['I’m coming, {b}!'], kill: ['Hold the line!'] },
  cowardly: { down: ['We have to go. Now!'], hurt: ['I want to go home!'] },
  cynic: { kill: ['Told you it’d come to this.'], hurt: ['Knew it. Knew it.'] },
  optimist: { kill: ['See? We’ve got this!'], hurt: ['Just a scratch! Mostly.'] },
  calm: { down: ['Easy. Cover {b}. Now.'], kill: ['Done. Next.'] },
  dead_eye: { kill: ['Never saw it coming.', 'Clean.'] },
  vengeful: { kill: ['Remember me? Good.'] },
  veteran: { kill: ['Like old times.'], hurt: ['Getting too old for this.'] },
  greedy: { kill: ['Dibs on whatever it’s carrying.'] },
  drinker: { hurt: ['I need a drink after this.'] },
  tough_as_nails: { hurt: ['Hit harder.', 'Is that it?'] },
};

/** The longest a line may be, in words. */
export const LINE_MAX_WORDS = 8;
