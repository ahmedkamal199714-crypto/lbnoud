// spreadsheet — parse an uploaded .xlsx/.csv into rows keyed by the header row.
// Same API the app was built against: readSpreadsheet(file, { sheet }) → { sheet, rows }.
import { loadXlsx } from './_xlsx'

export async function readSpreadsheet(file, options = {}) {
  const XLSX = await loadXlsx()
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const wanted = options.sheet
  const name = wanted && wb.SheetNames.includes(wanted) ? wanted : wb.SheetNames[0]
  if (!name) throw new Error('الملف مفيهوش شيتات')
  const ws = wb.Sheets[name]
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })
  return { sheet: name, rows }
}
