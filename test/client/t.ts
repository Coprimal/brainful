import { translator } from "../../src/client/i18n.ts";

/** The translate function of each language that is written in the code. */
export const T = {
  en: translator({ language: "en", words: {} }),
  vi: translator({ language: "vi", words: {} }),
};
