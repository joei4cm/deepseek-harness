/** Source-line anchoring for a Markdown document a viewer navigates by line. */

/** The file lines one rendered block covers. */
export interface SourceLineRange {
  /** First file line of the block. */
  readonly start: number
  /** Last file line of the block. */
  readonly end: number
}

/**
 * The DOM attributes that anchor one block to the file lines it covers.
 * @param range - the block's file lines.
 * @returns the attributes, or nothing when the block has no lines.
 */
export function sourceLineAttributes(range: SourceLineRange | undefined): {
  readonly 'data-markdown-line-start'?: number
  readonly 'data-markdown-line-end'?: number
} {
  if (range === undefined) return {}
  return { 'data-markdown-line-start': range.start, 'data-markdown-line-end': range.end }
}
