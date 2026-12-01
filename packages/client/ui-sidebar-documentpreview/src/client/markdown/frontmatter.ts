/** Leading YAML frontmatter split from a Markdown document before Markdown parsing. */

/** Frontmatter source between its delimiters and the Markdown body after the closing delimiter. */
export interface FrontmatterSplit {
  source: string
  body: string
  /** File lines the frontmatter block occupies; the body starts on the next line. */
  lines: number
}

// Only an opening `---` on the first line (after an optional BOM) counts; the block ends at the
// first closing `---` or `...` line, and `??` lets an empty block close on the next line.
const FRONTMATTER = /^﻿?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u

/**
 * Split a leading YAML frontmatter block from Markdown text without parsing its YAML.
 * @param text - Markdown source; an unterminated block is not frontmatter.
 * @returns frontmatter source, the remaining body, and the lines the block occupies, or `undefined` when the text has none.
 */
export function splitFrontmatter(text: string): FrontmatterSplit | undefined {
  const match = FRONTMATTER.exec(text)
  if (match === null) return undefined
  // The block ends on its closing delimiter's line, so it occupies one line per
  // line break it contains, plus a closing line without a break of its own.
  const lines = match[0].split('\n').length - (match[0].endsWith('\n') ? 1 : 0)
  return { source: match[1] ?? '', body: text.slice(match[0].length), lines }
}
