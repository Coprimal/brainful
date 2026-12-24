// PostCSS plugin: "Less motion" in the settings does what the system's setting
// does. Every rule of a `@media (prefers-reduced-motion: reduce)` block comes
// again right after the block, for `<html data-motion="less">` (store/prefs.ts)
// and with the same specificity, so stylesheets only write the media query.
import type { CSSOptions } from "vite";

// PostCSS is Vite's own copy: its types are reached through Vite's.
type PostcssOptions = Exclude<CSSOptions["postcss"], string | undefined>;
type Plugin = Extract<
  NonNullable<PostcssOptions["plugins"]>[number],
  { postcssPlugin: string }
>;

const LESS = ':where([data-motion="less"])';

/** Null: it names the root in a way that would never match. */
function forSwitch(selector: string): string | null {
  // The attribute is on the root itself.
  const root = selector.replace(/^:root(?![\w-])/, `:root${LESS}`);
  if (root !== selector) return root;
  return /:root|\bhtml\b/.test(selector) ? null : `${LESS} ${selector}`;
}

export function lessMotionCss(): Plugin {
  return {
    postcssPlugin: "brainful:less-motion",
    Once(root) {
      root.walkAtRules(/^media$/i, (media) => {
        const query = media.params.toLowerCase().replace(/\s/g, "");
        if (!query.includes("prefers-reduced-motion")) return;
        // Stays: the catch-all in motion.css stops what moves in there.
        if (query === "(prefers-reduced-motion:no-preference)") return;
        if (query !== "(prefers-reduced-motion:reduce)") {
          throw media.error("Less motion: this query cannot be repeated");
        }
        if (media.parent !== root) {
          throw media.error("Less motion: the block must not be nested");
        }
        const rules = (media.nodes ?? []).flatMap((node) => {
          if (node.type === "comment") return [];
          if (
            node.type !== "rule" ||
            node.some((n) => n.type !== "decl" && n.type !== "comment")
          ) {
            throw node.error("Less motion: only plain rules can be repeated");
          }
          const selectors = node.selectors.map((s) => {
            const own = forSwitch(s);
            if (own) return own;
            throw node.error("Less motion: write the root as a leading :root");
          });
          return node.clone({ selectors });
        });
        media.after(rules);
      });
    },
  };
}
