/** XLSX date-system knowledge: the workbook epoch and the ISO date cells ExcelJS does not read. */
import { XMLParser } from 'fast-xml-parser'

/** OOXML `t="d"` value: an ISO 8601 date, optionally with a wall-clock time. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d+))?)?(?:Z|[+-](?:0\d|1[0-4]):?[0-5]\d)?)?$/

/** One `<c>` element, its attributes, and its content; a self-closing element carries no value. */
const CELL = /<((?:[\w.-]+:)?c)\s+([^>]*?)(?<!\/)>([\s\S]*?)<\/\1\s*>/g

/** The value element ExcelJS reads, with or without the CDATA wrapper some writers add. */
const VALUE = /<((?:[\w.-]+:)?v)>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/\1\s*>/

/** The cell type attribute ExcelJS does not read. */
const ISO_TYPE = /\s*t\s*=\s*(["'])d\1/

/** The serial 1970-01-01 carries in the 1900 date system. */
const EPOCH_1900 = 25569

/** The day count the 1904 date system omits from the 1900 one. */
const EPOCH_1904_OFFSET = 1462

/**
 * Read which date system a workbook counts days from.
 * @param xml - Decoded workbook part.
 * @returns True when the workbook properties declare the 1904 date system.
 */
export function date1904Workbook(xml: string): boolean {
  const parsed: unknown = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, processEntities: false }).parse(xml)
  const declared = record(record(record(parsed).workbook).workbookPr)['@_date1904']
  return declared === '1' || declared === 'true'
}

/**
 * Restate every ISO 8601 date cell as the serial its date states in the workbook's own epoch.
 *
 * ExcelJS 4.4.0 has no reader for a `t="d"` cell. It runs `parseFloat` over the ISO text and
 * then converts the resulting number through the workbook epoch, so the cell shows a date the
 * file never stated. Restating the value as the epoch's own serial leaves the rest of the
 * parse, including the epoch conversion, unchanged.
 * @param xml - Decoded worksheet part.
 * @param date1904 - Whether the workbook counts days from 1904-01-01.
 * @returns The rewritten part, or undefined when the worksheet holds no ISO date cell.
 * @throws When an ISO date cell carries a value the pattern does not describe.
 */
export function restateIsoDateCells(xml: string, date1904: boolean): string | undefined {
  const rewritten = xml.replace(CELL, (cell: string, tag: string, attributes: string, content: string) => {
    if (!ISO_TYPE.test(attributes)) return cell
    const value = VALUE.exec(content)?.[2]
    if (value === undefined) return cell
    const serial = isoDateSerial(value, date1904)
    if (serial === undefined) throw new Error(`Unreadable ISO date cell value: ${value}`)
    return `<${tag} ${attributes.replace(ISO_TYPE, '')}>${content.replace(VALUE, (_value, name: string) => `<${name}>${serial}</${name}>`)}</${tag}>`
  })
  return rewritten === xml ? undefined : rewritten
}

/**
 * Convert an ISO 8601 date-time to the serial the workbook's epoch counts.
 * @param text - Cell value text.
 * @param date1904 - Whether the workbook counts days from 1904-01-01.
 * @returns The serial, or undefined when the text is not a date the pattern describes.
 */
function isoDateSerial(text: string, date1904: boolean): number | undefined {
  const match = ISO_DATE.exec(text)
  if (match === null) return undefined
  const [, year, month, day, hour, minute, second, fraction] = match
  const stamp = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0), Number(second ?? 0))
  const read = new Date(stamp)
  const stated = read.getUTCFullYear() === Number(year)
    && read.getUTCMonth() === Number(month) - 1
    && read.getUTCDate() === Number(day)
  if (!stated) return undefined
  const serial = stamp / 86_400_000 + EPOCH_1900 + Number(`0.${fraction ?? '0'}`) / 86_400
  return date1904 ? serial - EPOCH_1904_OFFSET : serial
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}
