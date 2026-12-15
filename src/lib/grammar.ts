// Grammar challenges: "try writing with …". Each one suits a level and can
// also be picked because of a kind of mistake you make a lot.
import { LEVELS, type Category, type Level } from "./correction";

export type Challenge = {
  id: string;
  /** The lowest level it makes sense for. */
  level: Level;
  /** Short German name. */
  title: string;
  /** One line in English: what to do. */
  hint: string;
  /** A sentence to copy the pattern from. */
  example: string;
  /** Kinds of mistake this challenge helps with. */
  helps?: Category[];
};

export const CHALLENGES: Challenge[] = [
  // A1
  { id: "sein-haben", level: "A1", title: "Ich bin, ich habe", hint: "Describe your day with sein and haben.", example: "Ich bin müde, aber ich habe gute Laune.", helps: ["verb_conjugation"] },
  { id: "und-aber", level: "A1", title: "und, aber, oder", hint: "Join two short sentences.", example: "Ich wollte laufen, aber es hat geregnet.", helps: ["punctuation"] },
  { id: "akkusativ-a1", level: "A1", title: "Ich möchte einen …", hint: "Use the accusative: einen / eine / ein.", example: "Ich habe heute einen Kaffee und eine Brezel gekauft.", helps: ["case", "gender_article"] },
  // A2
  { id: "trennbar", level: "A2", title: "Trennbare Verben", hint: "Split the verb: the prefix goes to the end.", example: "Ich stehe früh auf und ziehe mich schnell an.", helps: ["word_order", "verb_conjugation"] },
  { id: "perfekt", level: "A2", title: "Das Perfekt", hint: "Tell what happened with haben/sein + Partizip.", example: "Ich bin nach Hause gelaufen und habe gekocht.", helps: ["tense", "verb_conjugation"] },
  { id: "weil-denn", level: "A2", title: "weil und denn", hint: "Give a reason. After weil the verb goes last.", example: "Ich bin zu Hause geblieben, weil ich krank war.", helps: ["word_order"] },
  { id: "dativ", level: "A2", title: "Dativ: mit, bei, nach", hint: "mit, bei, nach, von, zu always take the dative.", example: "Ich habe mit meiner Schwester im Park gesprochen.", helps: ["case", "preposition"] },
  { id: "modal", level: "A2", title: "Modalverben", hint: "Use können, müssen, wollen, dürfen with an infinitive at the end.", example: "Ich muss morgen früh aufstehen, aber ich will lange schlafen.", helps: ["word_order", "verb_conjugation"] },
  // B1
  { id: "wechsel", level: "B1", title: "Wechselpräpositionen", hint: "Wohin? → Akkusativ. Wo? → Dativ.", example: "Ich lege das Buch auf den Tisch, und dann liegt es auf dem Tisch.", helps: ["case", "preposition"] },
  { id: "dass", level: "B1", title: "dass-Sätze", hint: "Say what you think or feel. The verb goes last.", example: "Ich finde, dass der Tag zu schnell vergangen ist.", helps: ["word_order", "punctuation"] },
  { id: "verb-praep", level: "B1", title: "Verben mit Präpositionen", hint: "warten auf, sich freuen über/auf, denken an …", example: "Ich freue mich auf das Wochenende und denke schon an den Urlaub.", helps: ["preposition", "case"] },
  { id: "praeteritum", level: "B1", title: "Präteritum", hint: "Use war, hatte, ging, kam in a story.", example: "Es war kalt, und ich hatte keine Lust, rauszugehen.", helps: ["tense", "verb_conjugation"] },
  { id: "reflexiv", level: "B1", title: "Reflexive Verben", hint: "sich freuen, sich ärgern, sich erinnern.", example: "Ich habe mich über die Nachricht gefreut.", helps: ["verb_conjugation", "case"] },
  { id: "adj-endungen", level: "B1", title: "Adjektivendungen", hint: "Describe with an adjective before a noun.", example: "Ich habe einen langen Spaziergang durch den kalten Wald gemacht.", helps: ["adjective_ending"] },
  { id: "relativ", level: "B1", title: "Relativsätze", hint: "der, die, das + verb at the end.", example: "Ich habe die Freundin getroffen, die ich lange nicht gesehen hatte.", helps: ["word_order", "case"] },
  // B2
  { id: "obwohl", level: "B2", title: "obwohl und trotzdem", hint: "Show a contrast. After obwohl the verb goes last; after trotzdem it comes second.", example: "Obwohl ich müde war, bin ich trotzdem noch ausgegangen.", helps: ["word_order"] },
  { id: "konjunktiv2", level: "B2", title: "Konjunktiv II", hint: "Wishes and what-ifs: wäre, hätte, würde.", example: "Wenn ich mehr Zeit hätte, würde ich öfter reisen.", helps: ["verb_conjugation", "tense"] },
  { id: "passiv", level: "B2", title: "Das Passiv", hint: "Focus on what happens, not who does it.", example: "In meiner Straße wird gerade ein Haus gebaut.", helps: ["verb_conjugation", "tense"] },
  { id: "nachdem", level: "B2", title: "nachdem, bevor, während", hint: "Order events. nachdem + Plusquamperfekt.", example: "Nachdem ich gegessen hatte, bin ich spazieren gegangen.", helps: ["tense", "word_order"] },
  { id: "infinitiv-zu", level: "B2", title: "um … zu, ohne … zu", hint: "Say why or how with zu + Infinitiv.", example: "Ich habe die Tür leise geschlossen, um niemanden zu wecken.", helps: ["word_order", "punctuation"] },
  { id: "da-wo", level: "B2", title: "darauf, worüber, damit", hint: "Use da- and wo- with prepositions.", example: "Worüber hast du dich geärgert? – Darüber, dass der Zug ausgefallen ist.", helps: ["preposition"] },
  { id: "partizip", level: "B2", title: "Partizip als Adjektiv", hint: "Squeeze a clause into one phrase.", example: "Der gestern gekaufte Mantel passt mir leider nicht.", helps: ["adjective_ending"] },
  // C1
  { id: "konj1", level: "C1", title: "Indirekte Rede", hint: "Report what someone said with Konjunktiv I.", example: "Sie sagte, sie habe keine Zeit und sei schon spät dran.", helps: ["verb_conjugation", "tense"] },
  { id: "nominal", level: "C1", title: "Nominalisierung", hint: "Turn verbs into nouns for a more formal tone.", example: "Trotz der Verspätung des Zuges kam ich pünktlich an.", helps: ["style", "case"] },
  { id: "konnektoren", level: "C1", title: "Elegante Konnektoren", hint: "Use dennoch, allerdings, folglich, zumal, sodass.", example: "Der Film war lang, dennoch hat er mich gefesselt.", helps: ["style", "word_order"] },
  { id: "futur-vermutung", level: "C1", title: "Vermutungen", hint: "Guess with wohl, vermutlich, müsste, dürfte.", example: "Er wird wohl noch im Büro sein, es dürfte spät werden.", helps: ["style"] },
  // C2
  { id: "partikeln", level: "C2", title: "Modalpartikeln", hint: "Make it sound native with doch, ja, eben, halt, mal.", example: "Das ist halt so, da kann man eben nichts machen.", helps: ["style", "vocabulary"] },
  { id: "funktionsverb", level: "C2", title: "Funktionsverbgefüge", hint: "in Betracht ziehen, zur Verfügung stehen …", example: "Ich ziehe in Betracht, im Frühjahr umzuziehen.", helps: ["vocabulary", "style"] },
];

const rank = (l: Level) => LEVELS.indexOf(l);

/** The challenge with this id, if it still exists. */
export function challengeById(id: string | null | undefined): Challenge | null {
  return CHALLENGES.find((c) => c.id === id) ?? null;
}

/** Days since 1970, in local time, so picks are stable all day. */
function dayNumber(d: Date): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
}

/** Challenges that suit a goal level: this level and the one below. */
function suitable(goal: Level): Challenge[] {
  const g = rank(goal);
  const near = CHALLENGES.filter((c) => rank(c.level) === g || rank(c.level) === g - 1);
  return near.length ? near : CHALLENGES.filter((c) => rank(c.level) <= g);
}

export type Idea = { kind: "level" | "mistakes" | "new"; challenge: Challenge; why: string };

/**
 * Up to three challenges for today: one for your goal level, one for the kind
 * of mistake you made most recently, one more to try. Same picks all day.
 */
export function ideasFor(date: Date, goal: Level, topMistake: Category | null): Idea[] {
  const n = dayNumber(date);
  const pool = suitable(goal);
  const used = new Set<string>();
  const out: Idea[] = [];
  const take = (list: Challenge[], offset: number) => {
    const free = list.filter((c) => !used.has(c.id));
    return free.length ? free[(n + offset) % free.length] : null;
  };

  const forLevel = take(pool, 0);
  if (forLevel) {
    used.add(forLevel.id);
    out.push({ kind: "level", challenge: forLevel, why: `Passt zu Ziel ${goal}` });
  }
  if (topMistake) {
    const match = take(
      CHALLENGES.filter((c) => c.helps?.includes(topMistake) && rank(c.level) <= rank(goal)),
      0,
    );
    if (match) {
      used.add(match.id);
      out.push({ kind: "mistakes", challenge: match, why: "Gegen deine häufigsten Fehler" });
    }
  }
  const extra = take(pool, 3);
  if (extra) {
    used.add(extra.id);
    out.push({ kind: "new", challenge: extra, why: "Zum Ausprobieren" });
  }
  return out;
}

// ── Today's chosen challenge: remembered on this laptop, per day ──
const key = (date: string) => `tagebuch:challenge:${date}`;

export function getChosen(date: string): string | null {
  try {
    return localStorage.getItem(key(date));
  } catch {
    return null;
  }
}

export function setChosen(date: string, id: string | null) {
  try {
    if (id) localStorage.setItem(key(date), id);
    else localStorage.removeItem(key(date));
  } catch {
    // ignore
  }
}
