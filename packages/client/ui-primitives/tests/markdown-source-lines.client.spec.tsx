// @vitest-environment jsdom
/** The blocks of a Markdown document name the file lines they cover. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MarkdownText } from './markdown-test-components.tsx'

afterEach(cleanup)

/** The anchored blocks of a rendered document, in document order. */
function anchors(container: HTMLElement): [string, string][] {
  return [...container.querySelectorAll<HTMLElement>('[data-markdown-line-start]')]
    .map(element => [
      element.getAttribute('data-markdown-line-start') ?? '',
      element.getAttribute('data-markdown-line-end') ?? '',
    ])
}

/** The blocks of a rendered document, by their element name. */
function blocks(container: HTMLElement): [string, string, string][] {
  return [...container.querySelectorAll<HTMLElement>('[data-markdown-line-start]')]
    .map(element => [
      element.tagName.toLowerCase(),
      element.getAttribute('data-markdown-line-start') ?? '',
      element.getAttribute('data-markdown-line-end') ?? '',
    ])
}

const DOCUMENT = [
  '# Title', '', 'Paragraph.', '', '- one', '- two', '', '```ts', 'const a = 1', '```', '',
].join('\n')

describe('Markdown source lines', () => {
  it('anchors every block to the lines it covers', () => {
    const view = render(<MarkdownText text={DOCUMENT} sourceLines={{}} />)
    expect(blocks(view.container)).toEqual([
      ['h1', '1', '1'],
      ['p', '3', '3'],
      ['ul', '5', '6'],
      ['li', '5', '5'],
      ['li', '6', '6'],
      ['div', '8', '10'],
    ])
  })

  it('anchors no block when the owner asks for no lines', () => {
    const view = render(<MarkdownText text={DOCUMENT} />)
    expect(anchors(view.container)).toEqual([])
  })

  it('names the file lines of a document whose first lines were stripped', () => {
    const view = render(<MarkdownText text={DOCUMENT} sourceLines={{ firstLine: 4 }} />)
    expect(blocks(view.container)).toEqual([
      ['h1', '4', '4'],
      ['p', '6', '6'],
      ['ul', '8', '9'],
      ['li', '8', '8'],
      ['li', '9', '9'],
      ['div', '11', '13'],
    ])
  })

  it('anchors a streaming document to the same lines as its settled render', () => {
    const view = render(<MarkdownText text={DOCUMENT} streaming sourceLines={{}} />)
    const settled = render(<MarkdownText text={DOCUMENT} sourceLines={{}} />)
    expect(blocks(view.container)).toEqual(blocks(settled.container))
  })

  it('keeps the anchors of earlier blocks when a streamed document grows', () => {
    const first = '# Title\n\nParagraph.\n\n- one\n- two\n'
    const view = render(<MarkdownText text={first} streaming sourceLines={{}} />)
    expect(blocks(view.container)).toEqual([
      ['h1', '1', '1'],
      ['p', '3', '3'],
      ['ul', '5', '6'],
      ['li', '5', '5'],
      ['li', '6', '6'],
    ])
    view.rerender(<MarkdownText text={`${first}\nSecond paragraph.\n`} streaming sourceLines={{}} />)
    expect(blocks(view.container)).toEqual([
      ['h1', '1', '1'],
      ['p', '3', '3'],
      ['ul', '5', '6'],
      ['li', '5', '5'],
      ['li', '6', '6'],
      ['p', '8', '8'],
    ])
  })
})
