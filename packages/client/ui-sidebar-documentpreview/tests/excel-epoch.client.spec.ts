/** XLSX date systems: the workbook epoch and the ISO 8601 date cells ExcelJS does not read. */
import ExcelJS from 'exceljs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { Buffer } from 'node:buffer'
import { expect, it } from 'vitest'
import { convertExcel } from '../src/client/excel/convert.ts'
import { EXCEL_DEFAULTS } from '../src/defaults.ts'
import { XlsxPreviewArchive } from '../src/client/excel/xlsx-archive.ts'
import { restateIsoDateCells } from '../src/client/excel/xlsx-dates.ts'

const limits = EXCEL_DEFAULTS
const SHEET_PART = 'xl/worksheets/sheet1.xml'

/** The serial 2026-11-07 carries in each date system. */
const SERIAL_1900 = 46333
const SERIAL_1904 = 44871

/** Seconds after midnight in 2026-11-07T13:45:30. */
const DAY_SECONDS = 13 * 3600 + 45 * 60 + 30

/**
 * Write a one-row workbook whose cells all carry a date format, then rewrite the worksheet part.
 * @param date1904 - Whether the workbook counts days from 1904-01-01.
 * @param rewrite - Replacement applied to the decoded worksheet XML.
 * @returns Complete workbook bytes owned by the caller.
 */
async function dateWorkbook(date1904: boolean, rewrite: (xml: string) => string): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook()
  workbook.properties.date1904 = date1904
  const sheet = workbook.addWorksheet('Dates')
  // A styled cell with no value stays self-closing in the written worksheet.
  sheet.getCell('A1').numFmt = 'yyyy-mm-dd'
  for (const address of ['B1', 'C1', 'D1', 'E1', 'F1']) {
    const cell = sheet.getCell(address)
    cell.value = date1904 ? SERIAL_1904 : SERIAL_1900
    cell.numFmt = 'yyyy-mm-dd'
  }
  const files = unzipSync(new Uint8Array(await workbook.xlsx.writeBuffer()))
  files[SHEET_PART] = strToU8(rewrite(strFromU8(files[SHEET_PART]!)))
  return new Uint8Array(zipSync(files))
}

/** Restate one cell as an ISO 8601 date cell, the cell type ExcelJS does not read. */
function isoDateCell(address: string, value: string, cdata = false): (xml: string) => string {
  const text = cdata ? `<![CDATA[${value}]]>` : value
  return xml => xml
    .replace(new RegExp(`<c r="${address}"([^>]*)>`), `<c r="${address}"$1 t="d">`)
    .replace(new RegExp(`(<c r="${address}"[^>]*>\\s*)<v>[^<]*</v>`), `$1<v>${text}</v>`)
}

/** Restate one cell as a numeric serial without a date cell type. */
function serialCell(address: string, serial: number): (xml: string) => string {
  return xml => xml.replace(new RegExp(`(<c r="${address}"[^>]*>\\s*)<v>[^<]*</v>`), `$1<v>${serial}</v>`)
}

/** Replace one cell with an inline string holding literal worksheet markup. */
function literalCell(address: string, text: string): (xml: string) => string {
  return xml => xml.replace(new RegExp(`<c r="${address}"[^>]*>\\s*<v>[^<]*</v>\\s*</c>`),
    `<c r="${address}" t="inlineStr"><is><t><![CDATA[${text}]]></t></is></c>`)
}

const cellValue = (preview: Awaited<ReturnType<typeof convertExcel>>, column: number) =>
  preview.sheets[0]!.celldata!.find(cell => cell.c === column)!.v!

/** The serial a cell displays, for cells the preview stores as a date. */
const serialOf = (preview: Awaited<ReturnType<typeof convertExcel>>, column: number): number =>
  Number(cellValue(preview, column).v)

it.each([false, true])('reads one date from a serial and from an ISO cell in a %s workbook', async (date1904) => {
  const preview = await convertExcel(await dateWorkbook(date1904, isoDateCell('C1', '2026-11-07')), 'xlsx', limits)
  expect(cellValue(preview, 1)).toMatchObject({ m: '2026-11-07' })
  expect(cellValue(preview, 2)).toMatchObject({ m: '2026-11-07' })
})

it('reads an ISO cell that carries a time, a fraction, an offset, or a CDATA wrapper', async () => {
  const preview = await convertExcel(await dateWorkbook(false, xml => [
    isoDateCell('C1', '2026-11-07T13:45:30'), isoDateCell('D1', '2026-11-07T13:45:30.5'),
    isoDateCell('E1', '2026-11-07T13:45:30+08:00'), isoDateCell('F1', '2026-11-07', true),
    serialCell('B1', SERIAL_1900 + DAY_SECONDS / 86400),
  ].reduce((text, restate) => restate(text), xml)), 'xlsx', limits)
  // The stated wall clock is read as written: an offset moves nothing, because a serial holds no zone.
  expect(serialOf(preview, 1)).toBe(serialOf(preview, 2))
  expect(serialOf(preview, 3)).toBe(serialOf(preview, 2) + 0.5 / 86400)
  expect(serialOf(preview, 4)).toBe(serialOf(preview, 2))
  expect(serialOf(preview, 1)).toBeCloseTo(SERIAL_1900 + DAY_SECONDS / 86400, 9)
  expect(cellValue(preview, 5).m).toBe('2026-11-07')
})

it('leaves a literal cell element inside a string value and reads the cells after it', async () => {
  const preview = await convertExcel(await dateWorkbook(false, xml => [
    literalCell('D1', '<c t="d">1999-01-01</c>'), isoDateCell('E1', '2026-11-07'),
  ].reduce((text, restate) => restate(text), xml)), 'xlsx', limits)
  expect(cellValue(preview, 3).v).toBe('<c t="d">1999-01-01</c>')
  expect(cellValue(preview, 4)).toMatchObject({ m: '2026-11-07' })
})

it('leaves an ISO date cell that carries no value', async () => {
  const preview = await convertExcel(await dateWorkbook(false, xml => isoDateCell('C1', '2026-11-07')(
    xml.replace(/(<c r="A1"[^>]*)\/>/, '$1 t="d"></c>'))), 'xlsx', limits)
  expect(cellValue(preview, 0)).toMatchObject({})
  expect(cellValue(preview, 2)).toMatchObject({ m: '2026-11-07' })
})

it.each(['2026-02-30', '1999-13-01', 'not-a-date', '', '2026-11-07T12:99:00', '2026-11-07T25:00:00',
  '2026-11-07T12:00:60', '2026-11-07T12:00:00+15:00'])('rejects an ISO date cell that states %o', async (value) => {
  await expect(convertExcel(await dateWorkbook(false, isoDateCell('C1', value)), 'xlsx', limits))
    .rejects.toMatchObject({ code: 'invalid' })
})

it('restates ISO cells with namespace prefixes and preserves the value prefix', async () => {
  expect(restateIsoDateCells('<s:c r="A1" t="d"><s:v>2026-11-07</s:v></s:c>', false))
    .toBe('<s:c r="A1"><s:v>46333</s:v></s:c>')
  const source = await dateWorkbook(false, xml => isoDateCell('C1', '2026-11-07')(xml)
    .replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
      'xmlns:s="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
    .replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g, '<$1s:$2'))
  const preview = await convertExcel(source, 'xlsx', limits)
  expect(cellValue(preview, 2)).toMatchObject({ m: '2026-11-07' })
})

it('restates a worksheet referenced with differently cased part names', async () => {
  const files = unzipSync(await dateWorkbook(false, isoDateCell('C1', '2026-11-07')))
  const rels = 'xl/_rels/workbook.xml.rels'
  files[rels] = strToU8(strFromU8(files[rels]!).replace('worksheets/sheet1.xml', 'Worksheets/Sheet1.xml'))
  const rewritten = unzipSync(new XlsxPreviewArchive(new Uint8Array(zipSync(files))).withoutDrawings())
  expect(strFromU8(rewritten[SHEET_PART]!)).toContain('<v>46333</v>')
  expect(strFromU8(rewritten[SHEET_PART]!)).not.toContain('t="d"')
})

it.each(['utf-16le', 'utf-16be'] as const)('reads ISO date cells from %s worksheet parts', async (encoding) => {
  const restate = isoDateCell('C1', '2026-11-07T13:45:30')
  const expected = await convertExcel(await dateWorkbook(false, restate), 'xlsx', limits)
  for (const bom of [false, true]) {
    const files = unzipSync(await dateWorkbook(false, restate))
    for (const [path, bytes] of Object.entries(files)) {
      if (!/\.(xml|rels)$/.test(path)) continue
      const xml = strFromU8(bytes).replace(/encoding="UTF-8"/i, 'encoding="UTF-16"')
      const encoded = Buffer.from(`${bom ? '﻿' : ''}${xml}`, 'utf16le')
      if (encoding === 'utf-16be') encoded.swap16()
      files[path] = encoded
    }
    expect(await convertExcel(new Uint8Array(zipSync(files)), 'xlsx', limits)).toEqual(expected)
  }
})
