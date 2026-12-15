// German expressions to learn while a correction is running.
export type Phrase = { de: string; en: string; example: string; level: "B1" | "B2" | "C1" };

export const PHRASES: Phrase[] = [
  { de: "etwas in Kauf nehmen", en: "to accept a downside for the sake of something", example: "Für die schöne Wohnung nehme ich den langen Arbeitsweg in Kauf.", level: "B2" },
  { de: "Ich verstehe nur Bahnhof.", en: "It’s all Greek to me.", example: "Bei der Steuererklärung verstehe ich nur Bahnhof.", level: "B1" },
  { de: "jemandem die Daumen drücken", en: "to keep your fingers crossed for someone", example: "Morgen ist dein Vorstellungsgespräch? Ich drücke dir die Daumen!", level: "B1" },
  { de: "Schwein haben", en: "to be lucky", example: "Der Zug hatte Verspätung, also habe ich ihn noch erwischt. Schwein gehabt!", level: "B1" },
  { de: "den Nagel auf den Kopf treffen", en: "to hit the nail on the head", example: "Mit deinem Kommentar hast du den Nagel auf den Kopf getroffen.", level: "B2" },
  { de: "etwas auf die lange Bank schieben", en: "to keep putting something off", example: "Den Zahnarzttermin schiebe ich schon seit Monaten auf die lange Bank.", level: "C1" },
  { de: "ins Fettnäpfchen treten", en: "to put your foot in it", example: "Ich habe nach ihrem Ex gefragt und bin voll ins Fettnäpfchen getreten.", level: "B2" },
  { de: "fix und fertig sein", en: "to be completely worn out", example: "Nach dem Spinning-Kurs war ich fix und fertig.", level: "B1" },
  { de: "Das Leben ist kein Ponyhof.", en: "Life isn’t always easy.", example: "Montags um sechs aufstehen? Tja, das Leben ist kein Ponyhof.", level: "B2" },
  { de: "jemandem auf den Keks gehen", en: "to get on someone’s nerves", example: "Das ständige Bauen im Haus nebenan geht mir auf den Keks.", level: "B2" },
  { de: "die Nase voll haben", en: "to be fed up", example: "Vom Regen habe ich langsam die Nase voll.", level: "B1" },
  { de: "um den heißen Brei herumreden", en: "to beat around the bush", example: "Red nicht um den heißen Brei herum, sag einfach, was los ist.", level: "C1" },
  { de: "ein Katzensprung", en: "a stone’s throw", example: "Das Café ist nur einen Katzensprung von meiner Wohnung entfernt.", level: "B2" },
  { de: "seinen Senf dazugeben", en: "to add your two cents (unasked)", example: "Mein Onkel muss zu jedem Thema seinen Senf dazugeben.", level: "C1" },
  { de: "auf dem Holzweg sein", en: "to be on the wrong track", example: "Wenn du glaubst, dass das von allein besser wird, bist du auf dem Holzweg.", level: "C1" },
  { de: "Das ist mir Wurst.", en: "I couldn’t care less.", example: "Ob wir Pizza oder Pasta essen, ist mir Wurst.", level: "B1" },
  { de: "den Faden verlieren", en: "to lose your train of thought", example: "Mitten in der Präsentation habe ich den Faden verloren.", level: "B2" },
  { de: "sich ins Zeug legen", en: "to put real effort in", example: "Für die Prüfung habe ich mich richtig ins Zeug gelegt.", level: "C1" },
  { de: "Tomaten auf den Augen haben", en: "to miss something obvious", example: "Hast du Tomaten auf den Augen? Der Schlüssel liegt doch direkt vor dir!", level: "B2" },
  { de: "unter vier Augen", en: "in private, just the two of us", example: "Können wir das kurz unter vier Augen besprechen?", level: "B2" },
  { de: "Da steppt der Bär.", en: "That’s where the party is.", example: "Am Samstag auf dem Weihnachtsmarkt? Da steppt der Bär!", level: "C1" },
  { de: "sich zum Affen machen", en: "to make a fool of yourself", example: "Beim Karaoke habe ich mich total zum Affen gemacht.", level: "B2" },
  { de: "Ende gut, alles gut.", en: "All’s well that ends well.", example: "Wir haben uns verlaufen, aber das Essen war super. Ende gut, alles gut.", level: "B1" },
  { de: "nicht mein Bier", en: "not my problem / business", example: "Ob die beiden sich wieder vertragen, ist nicht mein Bier.", level: "B2" },
  { de: "Feierabend machen", en: "to call it a day (after work)", example: "So, für heute mache ich Feierabend.", level: "B1" },
  { de: "jemandem einen Bären aufbinden", en: "to pull someone’s leg", example: "Du hast im Lotto gewonnen? Du willst mir doch einen Bären aufbinden!", level: "C1" },
  { de: "etwas aus dem Ärmel schütteln", en: "to do something effortlessly", example: "Sie schüttelt perfekte Texte einfach aus dem Ärmel.", level: "C1" },
  { de: "zwei Fliegen mit einer Klappe schlagen", en: "to kill two birds with one stone", example: "Ich schreibe Tagebuch auf Deutsch und lerne dabei: zwei Fliegen mit einer Klappe.", level: "B2" },
  { de: "die Kirche im Dorf lassen", en: "to not get carried away", example: "Lass mal die Kirche im Dorf, so schlimm war der Fehler nicht.", level: "C1" },
  { de: "sich wie ein Schneekönig freuen", en: "to be over the moon", example: "Über das Geschenk habe ich mich wie ein Schneekönig gefreut.", level: "C1" },
];

const RANK = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 } as const;

/** Phrases suited to the target level, shuffled. Higher targets favour harder idioms. */
export function phrasesFor(target: keyof typeof RANK): Phrase[] {
  const t = RANK[target];
  const fitting = PHRASES.filter((p) => Math.abs(RANK[p.level] - t) <= 1 || (t >= 4 && RANK[p.level] >= 3));
  const pool = fitting.length >= 4 ? fitting : PHRASES;
  return [...pool].sort(() => Math.random() - 0.5);
}
