/**
 * XLSX preview copies without DrawingML parts; ISO date cells are restated as epoch serials.
 *
 * Source bytes are never written to: every part the preview does not change is copied through
 * from the archive the source already holds.
 */
import { unzipSync, zipSync, type Unzipped } from 'fflate'
import { XMLParser } from 'fast-xml-parser'
import type { ExcelUnsupportedFeature } from './model.ts'
import { date1904Workbook, restateIsoDateCells } from './xlsx-dates.ts'

/** Owns the unpacked preview copy and its detected unsupported content. */
export class XlsxPreviewArchive {
  /** Detected workbook content that the preview does not display. */
  readonly unsupportedFeatures = new Set<ExcelUnsupportedFeature>()
  private readonly files: Unzipped
  private readonly parts = new Map<string, Uint8Array>()

  /**
   * Read an archive without modifying the borrowed source buffer.
   * @param bytes - Complete XLSX source bytes.
   * @throws When ZIP entries have ASCII case-equivalent names.
   */
  constructor(private readonly bytes: Uint8Array<ArrayBuffer>) {
    this.files = unzipSync(bytes)
    for (const [path, bytes] of Object.entries(this.files)) {
      if (path.endsWith('/')) continue
      const key = partKey(path)
      if (this.parts.has(key)) throw new Error(`Ambiguous XLSX part: ${path}`)
      this.parts.set(key, bytes)
    }
  }

  /**
   * Omit DrawingML parts before ExcelJS parses them; callers must also ignore worksheet drawing references.
   * @returns Source bytes when no part was omitted or restated, otherwise an uncompressed temporary ZIP.
   * @throws When a relationship names no target, a named part is absent, or no part holds the workbook.
   */
  withoutDrawings(): Uint8Array<ArrayBuffer> {
    const entries = Object.entries(this.files)
    const omitted = new Set<string>()
    const worksheets = new Set<string>()
    let workbookBytes: Uint8Array | undefined
    for (const [path, bytes] of entries) {
      // ExcelJS also discovers unreferenced drawings in its conventional directory.
      if (/^xl\/drawings\/(?:[^/]+\.xml|_rels\/[^/]+\.xml\.rels)$/i.test(path)) omitted.add(partKey(path))
      const match = /^(.*\/)?_rels\/([^/]*)\.rels$/i.exec(path)
      if (match === null) continue
      const owner = `${match[1] ?? ''}${match[2]}`
      new XMLParser({
        removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '', parseAttributeValue: false,
        updateTag: (tag: string, _path, attributes: Record<string, unknown>) => {
          const type = typeof attributes.Type === 'string'
            ? attributes.Type.replace(/^http:\/\/purl\.oclc\.org\/ooxml\/officeDocument\/relationships\//, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/') : undefined
          if (tag !== 'Relationship' || attributes.TargetMode === 'External') return tag
          const drawing = type === DRAWING_TYPE
          const worksheet = type === WORKSHEET_TYPE
          const document = type === OFFICE_DOCUMENT_TYPE
          if (!drawing && !worksheet && !document) return tag
          if (typeof attributes.Target !== 'string') throw new Error('Missing XLSX relationship target')
          const target = resolvePart(owner, attributes.Target)
          const content = this.parts.get(partKey(target))
          if (content === undefined) throw new Error(`Missing XLSX part: ${target}`)
          if (document) workbookBytes = content
          if (worksheet) worksheets.add(partKey(target))
          if (drawing || worksheet) this.inspectContent(content)
          if (drawing) {
            omitted.add(partKey(target))
            const split = target.lastIndexOf('/')
            omitted.add(partKey(`${target.slice(0, split + 1)}_rels/${target.slice(split + 1)}.rels`))
          }
          return tag
        },
      }).parse(decodeXml(bytes))
    }
    if (workbookBytes === undefined) throw new Error('Missing XLSX workbook part')
    const date1904 = date1904Workbook(decodeXml(workbookBytes))
    const preview: [string, Uint8Array][] = []
    let changed = omitted.size > 0
    for (const [path, bytes] of entries) {
      if (omitted.has(partKey(path))) continue
      const restated = worksheets.has(partKey(path)) ? restateIsoDateCells(decodeXml(bytes), date1904) : undefined
      if (restated === undefined) preview.push([path, bytes])
      else { preview.push([path, encodeXml(restated, bytes)]); changed = true }
    }
    return changed ? new Uint8Array(zipSync(Object.fromEntries(preview), { level: 0 })) : this.bytes
  }

  private inspectContent(bytes: Uint8Array): void {
    new XMLParser({
      removeNSPrefix: true,
      processEntities: false,
      parseTagValue: false,
      stopNodes: ['*.sheetData'],
      updateTag: (tag: string) => {
        if (tag === 'chart') this.unsupportedFeatures.add('charts')
        if (tag === 'pic' || tag === 'picture') this.unsupportedFeatures.add('images')
        if (tag === 'sp' || tag === 'grpSp' || tag === 'cxnSp') this.unsupportedFeatures.add('shapes')
        if (tag === 'conditionalFormatting') this.unsupportedFeatures.add('conditionalFormatting')
        if (tag === 'sheetData') return false
        return tag
      },
    }).parse(decodeXml(bytes))
  }
}

/** Relationship types whose target part the preview copy must read. */
const OFFICE_DOCUMENT_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument'
const WORKSHEET_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet'
const DRAWING_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing'

/** OPC compares part names using ASCII case equivalence, leaving ZIP names intact. */
function partKey(path: string): string {
  return path.replace(/[A-Z]/g, character => character.toLowerCase())
}

/** The XML encoding a part's first bytes declare, before any BOM is removed. */
function xmlEncoding(bytes: Uint8Array): string {
  return (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0x3c && bytes[1] === 0)
    ? 'utf-16le'
    : (bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0 && bytes[1] === 0x3c)
      ? 'utf-16be' : 'utf-8'
}

/** Decode the mandatory XML encodings without rewriting the archived bytes. */
function decodeXml(bytes: Uint8Array): string {
  return new TextDecoder(xmlEncoding(bytes), { fatal: true }).decode(bytes)
}

/** Encode decoded XML in the encoding the part declared, keeping a BOM the part carried. */
function encodeXml(text: string, source: Uint8Array): Uint8Array {
  const encoding = xmlEncoding(source)
  if (encoding === 'utf-8') return new TextEncoder().encode(text)
  const encoded = utf16Bytes(text, encoding === 'utf-16le')
  if (source[0] !== 0xff && source[0] !== 0xfe) return encoded
  const withBom = new Uint8Array(encoded.length + 2)
  withBom.set(source.subarray(0, 2), 0)
  withBom.set(encoded, 2)
  return withBom
}

/** Write a string as UTF-16 bytes; each code unit, including a surrogate half, takes two bytes. */
function utf16Bytes(text: string, littleEndian: boolean): Uint8Array {
  const result = new Uint8Array(text.length * 2)
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    result[index * 2] = littleEndian ? code & 0xff : code >> 8
    result[index * 2 + 1] = littleEndian ? code >> 8 : code & 0xff
  }
  return result
}

/** Resolve internal relationship targets without accepting traversal above the package root. */
function resolvePart(owner: string, target: string): string {
  const parts = target.startsWith('/') ? [] : owner.split('/').slice(0, -1)
  for (const segment of target.split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      if (parts.length === 0) throw new Error('XLSX relationship escapes package')
      parts.pop()
    } else parts.push(segment)
  }
  return parts.join('/')
}
