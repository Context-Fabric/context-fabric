// The codes of the ETCBC's text hierarchy in words, for the titles shown when
// hovering over them.

const FUNCTIONS: Record<string, string> = {
  "..": "Unknown",
  Aj: "Adjunct",
  Co: "Complement",
  Cj: "Conjunction",
  Ep: "Enclitic personal pronoun",
  Xs: "Existence with subject suffix",
  eX: "Existence",
  Fr: "Fronted element",
  Ij: "Interjection",
  Is: "Interjection with subject suffix",
  Lo: "Locative",
  Mo: "Modifier",
  Ms: "Modifier with subject suffix",
  NC: "Negative copula",
  Ns: "Negative copula with subject suffix",
  Ng: "Negation",
  Ob: "Object",
  Pj: "Predicative adjunct",
  PS: "Predicate complement with subject suffix",
  PC: "Predicate complement",
  Pr: "Predicate",
  PO: "Predicate with object suffix",
  Ps: "Predicate with subject suffix",
  po: "Participle with object suffix",
  Qu: "Question",
  Re: "Relative",
  Su: "Subject",
  sc: "Supplementary constituent",
  Ti: "Time reference",
  Vo: "Vocative",
  // relations between the parts of a phrase
  ap: "Apposition",
  cj: "Link",
  pa: "Parallel",
  ss: "Suffix specification",
  sp: "Specification",
};

export const functionName = (code: string): string => FUNCTIONS[code] ?? code;

const CLAUSES: Record<string, string> = {
  AjCl: "Adjective clause",
  CPen: "Casus pendens",
  Defc: "Defective clause atom",
  Ellp: "Ellipsis",
  InfA: "Infinitive absolute clause",
  InfC: "Infinitive construct clause",
  MSyn: "Macrosyntactic sign",
  NmCl: "Nominal clause",
  Ptcp: "Participle clause",
  Reop: "Reopening",
  Voct: "Vocative",
  XPos: "Extraposition",
};

const VERBS: Record<string, string> = {
  Way: "wayyiqtol",
  Im: "imperative",
  I: "imperative",
  Qt: "qatal",
  Q: "qatal",
  Yq: "yiqtol",
  Y: "yiqtol",
};

/** `WayX` → `Wayyiqtol clause, with a subject`. */
export function clauseType(code: string): string {
  if (CLAUSES[code]) return CLAUSES[code];
  const way = /^Way([0X])$/.exec(code);
  if (way) return way[1] === "X" ? "Wayyiqtol clause, with a subject" : "Wayyiqtol clause, without a subject";
  // the subject before the verb: XQtl, WXYq, XImp, …
  const before = /^(W?)X(Qtl?|Yqt?|Imp?)$/.exec(code);
  if (before) {
    const verb = before[2][0] === "Q" ? "qatal" : before[2][0] === "Y" ? "yiqtol" : "imperative";
    return `Clause with ${before[1] ? "we- and " : ""}the subject before the ${verb}`;
  }
  const rest = /^(Z|W|x|Wx)(Im|Qt|Yq|I|Q|Y)([0X])$/.exec(code);
  if (!rest) return code;
  const verb = VERBS[rest[2]];
  const start = {
    Z: `Clause that begins with the ${verb}`,
    W: `We-${verb} clause`,
    x: `Clause with something before the ${verb}`,
    Wx: `Clause with we- and something before the ${verb}`,
  }[rest[1]];
  return `${start}, ${rest[3] === "X" ? "with" : "without"} a subject after it`;
}

const TEXT_TYPES: Record<string, string> = { "?": "unknown", D: "discursive", N: "narrative", Q: "quotation" };

/** `NQ` → `narrative › quotation`. */
export const textType = (code: string): string => [...code].map((c) => TEXT_TYPES[c] ?? c).join(" › ");

const PREDICATE: Record<string, string> = {
  c: "casus pendens",
  d: "defective",
  l: "ellipsis",
  m: "macrosyntactic sign",
  r: "reopening",
  v: "vocative",
  x: "extraposition",
};

const STATUS: Record<string, string> = {
  "#": "new paragraph",
  N: "no connection",
  "\\": "connected to a later clause atom",
  e: "embedding",
  p: "proleptic ellipsis",
  q: "direct speech",
};

/** The two subtypes: `.#` → `new paragraph`; empty when both are. */
export const instruction = (code: string): string =>
  [PREDICATE[code[0]], STATUS[code[1]]].filter(Boolean).join(", ");

const PERSONS: Record<string, string> = { 1: "first person", 2: "second person", 3: "third person" };
const NUMBERS: Record<string, string> = { sg: "singular", pl: "plural", du: "dual" };
const GENDERS: Record<string, string> = { M: "masculine", F: "feminine" };

/** `3sgM` → `third person singular masculine`; `----` → empty. */
export const verb = (code: string): string =>
  [PERSONS[code[0]], NUMBERS[code.slice(1, 3)], GENDERS[code[3]]].filter(Boolean).join(" ");

const RELATIONS: Record<string, string> = {
  Adju: "adjunct",
  Attr: "attributive clause",
  Cmpl: "complement",
  Coor: "coordinated clause",
  Objc: "object",
  PrAd: "predicative adjunct",
  PreC: "predicate complement",
  ReVo: "referral to the vocative",
  Resu: "resumption",
  RgRc: "regens/rectum connection",
  Spec: "specification",
  Subj: "subject",
};

/** What a clause atom is to its mother, for the title of the mother's code. */
export function motherTitle(row: { kind: string; relation: string | null; mother: number | null; code: number }): string {
  if (row.kind === "root") return "No mother: the root of the hierarchy";
  const what =
    row.kind === "speech"
      ? "Direct speech introduced by its mother"
      : row.relation
        ? `Relation to its mother: ${RELATIONS[row.relation] ?? row.relation}`
        : "Connected to its mother";
  const where = row.mother === null ? "in another chapter" : `clause atom ${row.mother}`;
  return `${what} (${where}; relation code ${row.code})`;
}
