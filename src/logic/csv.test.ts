import { describe, expect, it } from 'vitest'
import { parseCsv, parseCsvRecords, toCsv } from './csv'

describe('csv', () => {
  it('parses quotes, embedded commas, newlines and CRLF', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi""\nthere"\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"\nthere']])
  })
  it('handles a BOM, empty fields and no trailing newline', () => {
    expect(parseCsvRecords('\ufeffname,weight\nPull Up,\nBench,22.5')).toEqual([
      { name: 'Pull Up', weight: '' }, { name: 'Bench', weight: '22.5' },
    ])
  })
  it('round-trips through toCsv', () => {
    const text = toCsv(['a', 'b'], [['8 Dec 2026, 19:30', 'He said "go"'], [null, 42.5]])
    expect(parseCsv(text)).toEqual([['a', 'b'], ['8 Dec 2026, 19:30', 'He said "go"'], ['', '42.5']])
  })
})
