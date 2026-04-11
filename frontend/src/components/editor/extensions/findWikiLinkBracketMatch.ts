import { findSuggestionMatch as defaultFindSuggestionMatch } from "@tiptap/suggestion";
import type { SuggestionMatch } from "@tiptap/suggestion";
import type { ResolvedPos } from "@tiptap/pm/model";

type SuggestionTrigger = Parameters<typeof defaultFindSuggestionMatch>[0];

const OPEN = "[[";

/**
 * Совпадение для подсказки wiki-страниц: последнее «[[» в блоке до курсора,
 * запрос — текст после «[[» до курсора (без перевода строки).
 */
export function findWikiLinkBracketMatch(config: SuggestionTrigger): SuggestionMatch | null {
  const { $position } = config;

  if (isInCodeBlock($position)) {
    return null;
  }

  const blockStart = $position.start();
  const cursor = $position.pos;
  const textBefore = $position.doc.textBetween(blockStart, cursor, "\ufffc", "\ufffc");

  const idx = textBefore.lastIndexOf(OPEN);
  if (idx === -1) {
    return null;
  }

  const afterOpen = textBefore.slice(idx + OPEN.length);
  if (afterOpen.includes("\n") || afterOpen.includes("\r")) {
    return null;
  }

  const from = blockStart + idx;
  const to = cursor;
  if (from >= to) {
    return null;
  }

  if (cursor < from || cursor > to) {
    return null;
  }

  return {
    range: { from, to },
    query: afterOpen,
    text: textBefore.slice(idx),
  };
}

export function isInCodeBlock($pos: ResolvedPos): boolean {
  for (let d = $pos.depth; d > 0; d--) {
    const n = $pos.node(d);
    if (n.type.name === "codeBlock") {
      return true;
    }
  }
  return false;
}
