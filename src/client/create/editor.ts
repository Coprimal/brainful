import type { ComponentChildren } from "preact";
import type { LocaleText } from "../../core/level.ts";
import type { Cell } from "../board/pointer";
import type { Locale } from "../i18n";

// What a type brings to the level editor: its document and one component. The
// frame around it, never the type, owns undo, saving, checking, the title and
// test play.

export type Problem = {
  text: LocaleText;
  /** The cells to mark, where that helps. */
  cells?: Cell[];
};

/** A document as a level, or at least one reason why it is none yet. */
export type EditorResult =
  | {
      /** The level's `data`. */
      data: unknown;
      /** As `verify` takes it, when the document knows one. */
      solution?: unknown;
      /** Advice only. */
      notes?: Problem[];
    }
  /** They stop the check, the test play and publishing. */
  | { problems: Problem[] };

export type EditorProps<Doc> = {
  /** Never changed in place: the frame keeps the older ones for undo. */
  doc: Doc;
  /**
   * One undo step per call. The changes of one drag give the same `join`, an
   * object made at its press (compared with `===`): they are one step, as long
   * as no other change, undo or redo comes between them.
   */
  onChange(doc: Doc, how?: { join?: object }): void;
  /** What `toData` says about `doc`, its notes too. */
  problems: Problem[];
  /**
   * A second solution of `doc`, as `verify` takes it; null when there is none
   * or none is known yet. Each type narrows `unknown`.
   */
  second: unknown;
  /** The check found that `doc` has one solution; false until it is done. */
  single: boolean;
  locale: Locale;
  /** Shows the document, takes no edit. */
  disabled: boolean;
};

/**
 * `Doc` is plain JSON: it is stored as text. The registry does not know it, so
 * the frame holds it as `unknown` and gives a module only documents that came
 * from that module. That fits because these are all written as methods, also
 * `default` and `onChange`: TypeScript refuses it for function properties.
 */
export type EditorModule<Doc = unknown> = {
  blank(): Doc;
  /** A stored document, maybe old or broken; null when it cannot be used. */
  read(raw: unknown): Doc | null;
  toData(doc: Doc): EditorResult;
  /**
   * The component: the board, and the type's own tools below it. The active
   * mode or tool is its own state, never saved and never undone.
   */
  default(props: EditorProps<Doc>): ComponentChildren;
};
