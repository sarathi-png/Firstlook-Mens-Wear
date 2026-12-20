/**
 * Small client-side export helpers used by the admin inventory and sales
 * reports. CSV files include a UTF-8 BOM so Excel opens ₹ / Unicode text
 * correctly, and values containing commas, quotes or newlines are escaped.
 */

export type CsvCell = string | number | boolean | null | undefined

export function csvEscape(value: CsvCell): string {
  if (value == null) return ''
  const text = String(value)
  if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function toCsv(rows: CsvCell[][], options: { bom?: boolean } = {}): string {
  const body = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')
  const bom = options.bom === false ? '' : '\uFEFF'
  return `${bom}${body}\r\n`
}

/** Local (not UTC) YYYY-MM-DD stamp, safe for filenames and report headers. */
export function localDateStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function safeFilenamePart(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'export'
  )
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  downloadFile(filename, toCsv(rows), 'text/csv;charset=utf-8')
}

export function downloadJson(filename: string, data: unknown): void {
  downloadFile(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8')
}
