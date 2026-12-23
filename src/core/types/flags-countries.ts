// The countries of the flags type: the 193 members of the United Nations and
// its two observer states, by their ISO 3166-1 code. Names are the client's.

export type Tier = 1 | 2 | 3;

/** 1: a flag most people know; 3: one that is rarely seen. */
const TIERS: Readonly<Record<Tier, string>> = {
  1: `ar au be br ca ch cn cu de dk eg es fi fr gb gr id ie il in it jm jp kh
      kp kr la mx my nl no ph pl pt ru sa se sg th tr ua us vn za`,
  2: `ad ae af al am ao at az ba bb bd bg bh bn bo bs bt by cd cg ci cl cm co
      cr cy cz do dz ec ee et fj ge gh gt hn hr ht hu iq ir is jo ke kg kw kz
      lb li lk lt lu lv ly ma mc md me mg mk mm mn mt mv mz ni np nz om pa pe
      pg pk ps py qa ro rs rw sd si sk sm sn so sv sy tj tl tm tn tt tz ug uy
      uz va ve ye zw`,
  3: `ag bf bi bj bw bz cf cv dj dm er fm ga gd gm gn gq gw gy ki km kn lc lr
      ls mh ml mr mu mw na ne ng nr pw sb sc sl sr ss st sz td tg to tv vc vu
      ws zm`,
};

export const COUNTRIES: ReadonlyMap<string, Tier> = new Map(
  ([1, 2, 3] as const).flatMap((tier) =>
    TIERS[tier].split(/\s+/).map((code) => [code, tier] as const),
  ),
);

/** No one can tell these apart, so they never stand in one question. */
export const TWINS: readonly (readonly [string, string])[] = [
  ["ro", "td"],
  ["id", "mc"],
];

/**
 * Flags that are easily taken for each other, though one look at the details
 * tells them apart. Chosen by eye, all 195 side by side.
 */
export const LOOK_ALIKES: readonly (readonly string[])[] = [
  "ad md ro td",
  "ae jo kw ps sd",
  "al me",
  "ar hn ni sv",
  "at lv",
  "au fj nz tv",
  "bd jp pw",
  "be de",
  "bg hu",
  "bh qa",
  "bj gw",
  "bo et gh",
  "cd kn na tt tz",
  "ch dk to",
  "dk no",
  "ci ie it mx",
  "cm gn ml sn",
  "cn ma vn",
  "co ec ve",
  "cr th",
  "eg iq sy ye",
  "fm so",
  "gr uy",
  "hu it",
  "id mc pl sg",
  "in ne",
  "ir tj",
  "is no",
  "ke mw",
  "li ht",
  "lr my us",
  "lu nl py",
  "nl ru",
  "mg om",
  "rs ru si sk",
  "sl uz",
  "tn tr",
].map((codes) => codes.split(" "));
