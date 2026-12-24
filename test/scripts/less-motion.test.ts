import { preprocessCSS, resolveConfig } from "vite";
import { expect, it } from "vitest";
import { lessMotionCss } from "../../scripts/less-motion.ts";

const config = await resolveConfig(
  {
    configFile: false,
    envDir: false,
    logLevel: "silent",
    css: { postcss: { plugins: [lessMotionCss()] } },
  },
  "serve",
);
const run = async (css: string) =>
  (await preprocessCSS(css, "/some/file.css", config)).code.replace(
    /\s+/g,
    " ",
  );
const reduce = (css: string) =>
  `@media (prefers-reduced-motion: reduce) { ${css} }`;

it("repeats a block's rules right after it, for the switch", async () => {
  const block = reduce(
    ":root { --dur: 0ms; } /* all */ *, *::before { /* x */ top: 0 !important; } .a :is(.b, .c) { top: 1px; }",
  );
  expect(await run(`${block} .d { top: 2px; }`)).toBe(
    `${block} :root:where([data-motion="less"]) { --dur: 0ms; } :where([data-motion="less"]) *, :where([data-motion="less"]) *::before { /* x */ top: 0 !important; } :where([data-motion="less"]) .a :is(.b, .c) { top: 1px; } .d { top: 2px; }`,
  );
});

it("leaves everything else alone", async () => {
  const css =
    "@media (hover: hover) { .a { top: 0; } } @media (prefers-reduced-motion: no-preference) { .a { top: 0; } }";
  expect(await run(css)).toBe(css);
});

it("stops, naming the file, at what it cannot repeat", async () => {
  for (const css of [
    reduce("@media (hover: hover) { .a { top: 0; } }"),
    reduce(".a { &:hover { top: 0; } }"),
    reduce("html { top: 0; }"),
    `@supports (top: 0) { ${reduce(".a { top: 0; }")} }`,
    `.a { ${reduce("top: 0;")} }`,
    "@media (hover: hover) and (prefers-reduced-motion: reduce) { .a { top: 0; } }",
  ]) {
    await expect(run(css), css).rejects.toThrow("/some/file.css");
  }
});
