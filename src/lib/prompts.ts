/**
 * Starter prompts, grouped by who the inbox belongs to.
 *
 * Curated rather than generated, on purpose. Generating these per visit would cost
 * money on every page view, add latency to the one screen that has to feel instant,
 * and turn the prompts into an AI claim that has to be defended — the FTC's order
 * against NGL covered exactly that. At this scale a hand-written pool is
 * indistinguishable from a generated one.
 *
 * Every prompt is validated by tests/verify-prompts.mjs: 10-300 characters, unique,
 * and not blocked by the moderation filter. A suggestion the filter refuses would be
 * an embarrassing dead end — tap it, send it, get told it is inappropriate.
 */

export const ROLES = [
  'student',
  'employee',
  'teacher',
  'event',
  'friend',
  'creator',
  'teammate',
  'other',
] as const;

export type Role = (typeof ROLES)[number];

export const DEFAULT_ROLE: Role = 'student';

/** Shown in the dashboard selector. */
export const ROLE_LABELS: Record<Role, string> = {
  student: 'Student',
  employee: 'Working professional',
  teacher: 'Teacher or professor',
  event: 'Event host',
  friend: 'Friends and family',
  creator: 'Creator',
  teammate: 'Team or club',
  other: 'Someone else',
};

/** One line of help per role, so the choice is obvious without a manual. */
export const ROLE_HINTS: Record<Role, string> = {
  student: 'Classmates, juniors, campus life',
  employee: 'Colleagues and teammates at work',
  teacher: 'Feedback and questions from students',
  event: 'Guests writing in after something you hosted',
  friend: 'People who already know you well',
  creator: 'An audience that follows your work',
  teammate: 'A club, a project group, or a sports team',
  other: 'A mix of people, or none of the above',
};

const STUDENT = [
  'Your notes saved me before the last exam. Genuinely, thank you.',
  'You explain things better than most of our professors do.',
  "What's a subject you secretly enjoy but pretend not to?",
  'You always look like you know what is going on. Do you?',
  "Which teacher's class do you actually look forward to?",
  'I have been meaning to say your presentation last month was really good.',
  "What's your honest plan after graduation?",
  'You are funnier than you think you are.',
  'Which canteen order do you get every single time?',
  "What's something you would change about this campus?",
  'You make group projects bearable. That is a real compliment.',
  'Do you ever actually read the syllabus?',
  "What's the most useless thing we have been taught?",
  'Your attendance is a mystery to all of us.',
  "What's a skill you picked up outside class?",
  'You were kind to me on a day I needed it. You probably do not remember.',
  'Which exam are you most scared of, honestly?',
  'What song gets you through late-night study sessions?',
  'You should speak up more in class. People listen when you do.',
  "What's the best thing that happened to you this semester?",
  'If you could switch branches tomorrow, would you?',
  'You have the best handwriting I have ever seen in a lab manual.',
  "What's one thing you wish juniors knew?",
  'Honestly, how are you doing this semester?',
];

const EMPLOYEE = [
  'You made my first week here so much easier.',
  "What's the part of your job you would quietly drop if you could?",
  'Your standup updates are the only ones that make sense.',
  'You stay calm in meetings that make everyone else tense. How?',
  "What's something you are proud of this quarter that nobody noticed?",
  'You give feedback in a way that does not sting. Thank you.',
  'Which meeting could honestly have been an email?',
  'What would you fix about how we work, if nobody could say no?',
  'You answered my question without making me feel small. It mattered.',
  "What's the best thing about working here right now?",
  'You should take more credit for your work.',
  'What do you wish your manager understood better?',
  'Your documentation has saved me more times than I can count.',
  "What's a skill you are trying to build this year?",
  'You are the reason I did not quit in month two.',
  'Which project are you actually excited about?',
  "What's one habit of yours the rest of us should copy?",
  'You notice when people are struggling. That is rarer than you think.',
  'How do you switch off after work?',
  "What's something you would tell your first-week self?",
  'Your patience in that review call was something else.',
  "What's the most underrated tool you use every day?",
  'Honestly, how is your workload right now?',
];

const TEACHER = [
  'Your class is the one I never skip.',
  'What made you want to teach in the first place?',
  'You explained something this term that finally clicked. Thank you.',
  "What's the hardest part of teaching that students never see?",
  'Please keep giving us real examples. They help more than the textbook.',
  'You noticed I was struggling before I said anything.',
  'What topic do you wish you had more time for?',
  'Your assignments are hard, but they are the ones I remember.',
  "What's a question students ask you that you love getting?",
  'You treat us like adults. We notice.',
  'Could we go slower on the parts that build on each other?',
  'What were you like as a student?',
  'Your feedback on my last submission changed how I work.',
  "What's a book you would want every student to read?",
  'You make a difficult subject feel possible.',
  'Which batch has been your favourite so far, honestly?',
  'I was too shy to say this in class, so: thank you.',
  'What do you wish students told you more often?',
  'Your enthusiasm is contagious, even at eight in the morning.',
  'Is there something we do as a class that frustrates you?',
  "What's the most rewarding part of your week?",
  'You gave me a second chance once. It mattered more than you know.',
];

const EVENT = [
  'The event was genuinely well organised. Thank you for pulling it off.',
  "What's the hardest part of putting this together?",
  'The food was the highlight, and I am only slightly joking.',
  'One thing for next time: the schedule felt rushed near the end.',
  'You looked calm the whole way through. How?',
  'The best part for me was the bit nobody planned.',
  'What would you do differently if you ran it again?',
  'Thank you for thinking of the small details. People noticed.',
  'The venue was a great choice.',
  'Honestly, it ran better than I expected.',
  'Could we have more time to actually talk to people next time?',
  'Which part were you most nervous about?',
  'You handled the last-minute changes really well.',
  'I came on my own and still had a good time. That says something.',
  'What do you think went wrong that nobody else noticed?',
  'More of this, please. Same time next year?',
  'The music choice was perfect.',
  'I would have liked clearer directions to the venue.',
  "What's the one thing you are proudest of about today?",
  'Thank you for including me. It meant more than you would guess.',
  'The timing worked well for people travelling from far away.',
  'If you need help next time, ask. Genuinely.',
];

const FRIEND = [
  'You are the reason I started running again. Thank you.',
  'Your laugh is unreasonably loud and I love it.',
  'Tell your mum her cooking genuinely changed my life.',
  "What's something you have never told me but almost did?",
  'I think about that trip we took more than I admit.',
  'You have changed a lot in the last year, and all of it good.',
  'What do you need right now that you have not asked for?',
  'You are better at keeping in touch than I am. Sorry about that.',
  "What's a memory of us you still think about?",
  'I have had a crush on you since first year. That is all. Bye.',
  'You were right about that thing. I am not going to say which.',
  "What's the nicest thing anyone has done for you lately?",
  'You are allowed to be tired. Stop apologising for it.',
  'What would you do with a completely free month?',
  'I do not say it enough: I am glad you are around.',
  "What's something small that always cheers you up?",
  'You give the best advice and take none of it.',
  'Honestly, how are you? Not the short answer.',
  'You reply at two in the morning and never make it weird. Thank you.',
  "What's a dream you have quietly given up on?",
  'You are the first person I want to tell good news to.',
  'Can we finally do that thing we keep saying we will do?',
];

const CREATOR = [
  'Your last post is the one that made me follow you.',
  "What's a topic you want to make something about but have not yet?",
  'Please do not change your style to fit the algorithm.',
  'Which piece of yours deserves more attention than it got?',
  'You helped me without knowing I existed. Thank you.',
  "What's the hardest part of posting consistently?",
  'I would watch a whole series on the thing you mentioned once.',
  'Your early work is still your best, and I mean that kindly.',
  'What do you wish your audience understood about the work?',
  'You sound like a real person. That is rarer than it should be.',
  'What would you make if views did not matter?',
  'Your captions are quietly the best part.',
  'How do you handle the mean comments?',
  'I showed your work to my family. They loved it.',
  "What's a collaboration you would say yes to instantly?",
  'Take the break. We will still be here.',
  "What's a piece you almost did not post?",
  'You have got better at this and it shows.',
  'What should someone watch first if they are new to your work?',
  'The one where you talked about failing helped me a lot.',
  "What's a comment you have never forgotten?",
  'Please keep going, even on the slow weeks.',
];

const TEAMMATE = [
  'You show up when it is inconvenient. That is the whole thing.',
  "What's a part of the team you would change if you could?",
  'The best decision you made all season was that one call.',
  'You stayed back to help pack up and nobody asked you to.',
  'What do you wish the rest of us did better?',
  'You get the blame more than you deserve and the credit less.',
  'Which practice do you secretly dread?',
  'You made me want to actually try. Thank you.',
  "What's your favourite memory from this season?",
  'You are the one who keeps the group chat alive.',
  'Honestly, are you enjoying it, or just doing it?',
  'That one match we lost taught me more than the wins did.',
  "What's something we should start doing next season?",
  'You handled losing better than most of us handled winning.',
  'Who on the team deserves more credit than they get?',
  'You are a better captain than you think you are.',
  "What's the most annoying thing about me on this team?",
  'You were patient with me when I was clearly useless.',
  "What's one thing you would tell someone just joining?",
  'Thanks for never making it about you.',
  'Which win are you proudest of?',
  'Are we actually going to do that team trip or not?',
];

const OTHER = [
  "What's something good that happened to you recently?",
  'You seem like someone worth knowing. What should I ask you?',
  "What's a small thing that made you smile this week?",
  'If you could be really good at one thing overnight, what would it be?',
  "What's something you have changed your mind about?",
  'You are doing better than you think you are.',
  "What's the best advice anyone ever gave you?",
  'What would you do with a completely free day?',
  "What's something you are looking forward to?",
  'If you could tell everyone one thing, what would it be?',
  "What's a thing you wish more people knew about you?",
  'You handle things more calmly than most people would.',
  "What's the last thing that genuinely surprised you?",
  'What do you do when you need to switch off?',
  "What's something small you are proud of?",
  'If money were not a factor, what would you spend your time on?',
  "What's a song, book, or film you would recommend to anyone?",
  'You are kinder than you need to be, and people notice.',
  "What's a question nobody ever asks you, but should?",
  'What is something you have always wanted to try?',
  "What's the nicest thing a stranger has ever done for you?",
  'Honestly, how are you doing at the moment?',
];

export const PROMPTS: Record<Role, readonly string[]> = {
  student: STUDENT,
  employee: EMPLOYEE,
  teacher: TEACHER,
  event: EVENT,
  friend: FRIEND,
  creator: CREATOR,
  teammate: TEAMMATE,
  other: OTHER,
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Falls back to the default pool rather than returning nothing. */
export function promptsFor(role: unknown): readonly string[] {
  return PROMPTS[isRole(role) ? role : DEFAULT_ROLE];
}

/**
 * Rotates a pool by an offset derived from the day and the inbox name.
 *
 * Two reasons it is not simply random: a random order chosen on the client would
 * differ from the server render and trip a hydration mismatch, and a fixed order
 * would greet every visitor to a link with the same three prompts forever. Day plus
 * username is stable within a request, different per inbox, and moves on tomorrow.
 */
export function rotateDaily(pool: readonly string[], seed = ''): string[] {
  const day = Math.floor(Date.now() / 86_400_000);
  let hash = day;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const offset = Math.abs(hash) % pool.length;
  return [...pool.slice(offset), ...pool.slice(0, offset)];
}
