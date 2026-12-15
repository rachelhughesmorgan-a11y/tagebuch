// Little hand-drawn sketches for the idiom cards on the Start page.
const A = "#0c6e99";
const Y = "#f5c542";
const R = "#e5654f";

const SKETCHES: [RegExp, React.ReactNode][] = [
  [/Wurst/i, <><rect x="8" y="24" width="48" height="16" rx="8" transform="rotate(-18 32 32)" fill={R} /><path d="M18 30l4-3M28 28l4-3M38 25l4-3" /></>],
  [/Bär|Bären/i, <><circle cx="20" cy="18" r="6" /><circle cx="44" cy="18" r="6" /><circle cx="32" cy="34" r="19" fill="#c98f5a" /><circle cx="26" cy="30" r="1.5" fill="#37352f" /><circle cx="38" cy="30" r="1.5" fill="#37352f" /><ellipse cx="32" cy="40" rx="5" ry="3.5" fill="#fff" /></>],
  [/Affen/i, <><circle cx="14" cy="34" r="6" /><circle cx="50" cy="34" r="6" /><circle cx="32" cy="32" r="18" fill="#b9854f" /><ellipse cx="32" cy="38" rx="10" ry="8" fill="#f2d6b0" /><circle cx="26" cy="28" r="1.5" fill="#37352f" /><circle cx="38" cy="28" r="1.5" fill="#37352f" /><path d="M27 41q5 4 10 0" /></>],
  [/Bier|Feierabend/i, <><path d="M16 18h26v34H16z" fill={Y} /><path d="M42 24h8a4 4 0 014 4v10a4 4 0 01-4 4h-8" /><path d="M14 18q3-8 9-5 4-6 10-1 7-3 9 6z" fill="#fff" /></>],
  [/Tomaten/i, <><circle cx="32" cy="36" r="18" fill={R} /><path d="M24 20l8 6 8-6M32 26v-8" stroke="#3b8f4d" /></>],
  [/Kirche/i, <><path d="M14 54V30l18-12 18 12v24z" fill="#f2efe8" /><path d="M32 18V6M27 11h10" /><path d="M26 54V42a6 6 0 0112 0v12" /></>],
  [/Schneekönig/i, <><path d="M12 46l-2-24 14 10 8-16 8 16 14-10-2 24z" fill={Y} /><circle cx="32" cy="38" r="2" fill="#37352f" /></>],
  [/Keks/i, <><circle cx="32" cy="32" r="21" fill="#e0b176" /><circle cx="24" cy="26" r="2" fill="#6b4524" /><circle cx="39" cy="30" r="2" fill="#6b4524" /><circle cx="29" cy="40" r="2" fill="#6b4524" /><circle cx="40" cy="42" r="1.5" fill="#6b4524" /></>],
  [/Bahnhof/i, <><rect x="12" y="16" width="40" height="30" rx="6" fill={A} /><rect x="18" y="22" width="12" height="10" fill="#fff" /><rect x="34" y="22" width="12" height="10" fill="#fff" /><circle cx="22" cy="50" r="4" fill="#fff" /><circle cx="42" cy="50" r="4" fill="#fff" /></>],
  [/Schwein/i, <><ellipse cx="32" cy="34" rx="22" ry="18" fill="#f4b6c0" /><path d="M16 20l-2-8 8 4M48 20l2-8-8 4" /><ellipse cx="32" cy="40" rx="8" ry="6" fill="#ee94a3" /><circle cx="29" cy="40" r="1.2" fill="#37352f" /><circle cx="35" cy="40" r="1.2" fill="#37352f" /><circle cx="23" cy="28" r="1.5" fill="#37352f" /><circle cx="41" cy="28" r="1.5" fill="#37352f" /></>],
  [/Fliegen/i, <><ellipse cx="32" cy="36" rx="7" ry="10" fill="#37352f" /><ellipse cx="22" cy="26" rx="9" ry="6" fill="#dcebf1" /><ellipse cx="42" cy="26" rx="9" ry="6" fill="#dcebf1" /></>],
  [/Nagel/i, <><path d="M30 8h4v34l-2 6-2-6z" fill="#a5a29a" /><rect x="16" y="6" width="32" height="8" rx="2" fill={R} /></>],
  [/Katzen/i, <><path d="M14 52V22l10 8h16l10-8v30z" fill="#e8a65c" /><circle cx="26" cy="38" r="1.5" fill="#37352f" /><circle cx="38" cy="38" r="1.5" fill="#37352f" /><path d="M29 44q3 3 6 0" /></>],
  [/Daumen/i, <><path d="M22 54V30l8-18c4 0 5 4 4 8l-2 6h16a4 4 0 013 5l-4 19z" fill={Y} /><path d="M12 30h10v24H12z" fill={A} /></>],
];

export default function Doodle({ phrase }: { phrase: string }) {
  const found = SKETCHES.find(([re]) => re.test(phrase));
  return (
    <svg
      viewBox="0 0 64 64"
      width="72"
      height="72"
      fill="none"
      stroke="#37352f"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {found ? (
        found[1]
      ) : (
        <>
          <path d="M10 14h44a4 4 0 014 4v22a4 4 0 01-4 4H30l-12 10V44h-8a4 4 0 01-4-4V18a4 4 0 014-4z" fill={Y} />
          <path d="M22 28h20M22 35h12" />
        </>
      )}
    </svg>
  );
}
