// Blocks slurs/hate terms and strong swears (f-word family, sexual terms) in
// public text. Complaint and mild annoyance words (damn, crap, hell, sucks,
// gross, ugh, wtf, nasty, disgusting, shit) are allowed on purpose.
// Matching is per word, so innocent words that merely contain a blocked
// string (Scunthorpe, cocktail, assessment) are not flagged.

// A word starting with one of these is blocked (fucking, fucker, cunts...).
const blockedPrefixes = [
  "fuck",
  "fuk",
  "fck",
  "motherfuck",
  "cunt",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "whore",
  "slut",
  "bitch",
  "twat",
  "cocksuck",
  "dickhead",
  "wetback"
];

// Only the exact word (or its plural) is blocked.
const blockedWords = [
  "fag",
  "spic",
  "chink",
  "kike",
  "dyke",
  "pussy",
  "pussies",
  "cock",
  "tranny",
  "dick"
];

const leet = {
  0: "o",
  1: "i",
  3: "e",
  4: "a",
  5: "s",
  7: "t",
  "@": "a",
  $: "s"
};

function tokens(text) {
  const normalized = String(text)
    .toLowerCase()
    .replace(/[013457@$]/g, (character) => leet[character]);
  const words = normalized.split(/[^a-z*]+/).filter(Boolean);
  // Re-join letters typed with spaces between them ("f u c k").
  const joined = [];
  let run = "";
  for (const word of words) {
    if (word.length === 1) {
      run += word;
    } else {
      if (run.length > 1) joined.push(run);
      run = "";
    }
  }
  if (run.length > 1) joined.push(run);
  return [...words, ...joined];
}

// `*` stands for one hidden letter (f*ck).
function matches(word, target, prefix) {
  if (word.length < target.length) return false;
  const candidate = prefix
    ? word.slice(0, target.length)
    : word;
  if (!prefix && candidate.length !== target.length)
    return false;
  for (let index = 0; index < target.length; index += 1) {
    if (
      candidate[index] !== "*" &&
      candidate[index] !== target[index]
    )
      return false;
  }
  return true;
}

function containsBlockedLanguage(text) {
  if (typeof text !== "string" || !text) return false;
  return tokens(text).some(
    (word) =>
      blockedPrefixes.some((root) =>
        matches(word, root, true)
      ) ||
      blockedWords.some(
        (root) =>
          matches(word, root, false) ||
          matches(word, `${root}s`, false)
      )
  );
}

function assertCleanText(text) {
  if (containsBlockedLanguage(text)) {
    throw Object.assign(
      new Error(
        "Please remove offensive language. Complaints are welcome; slurs and strong swearing are not."
      ),
      { statusCode: 400 }
    );
  }
}

module.exports = { assertCleanText, containsBlockedLanguage };
