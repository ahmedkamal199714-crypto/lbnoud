import { docs } from './lib/docs'
import { download } from './lib/download'
import { TYPES, BEARERS, DIST } from './ledger'

// sheets: [{ name, columns, rows }] ; summary: [{ label, value }] (PDF key-value block)
export async function exportDoc(kind, { title, filename, sheets, summary }) {
  if (kind === 'xlsx') {
    const allSheets = summary && summary.length
      ? [{ name: 'ملخص', columns: [{ header: 'البند', key: 'label' }, { header: 'القيمة', key: 'value' }], rows: summary }, ...sheets]
      : sheets
    const file = await docs.xlsx({ sheets: allSheets.map((s) => ({ ...s, name: String(s.name).slice(0, 31) })) })
    await download.saveFile(file, `${filename}.xlsx`)
    return
  }
  const sections = [{ type: 'heading', text: title }]
  if (summary && summary.length) sections.push({ type: 'keyValue', items: summary.map((s) => ({ label: s.label, value: String(s.value) })) })
  for (const s of sheets) {
    if (sheets.length > 1) sections.push({ type: 'heading', text: s.name })
    sections.push({ type: 'table', columns: s.columns, rows: s.rows })
  }
  const file = await docs.pdf({
    title,
    dir: 'rtl',
    footer: { pageNumbers: true },
    pages: [{ orientation: 'landscape', sections }],
  })
  await download.saveFile(file, `${filename}.pdf`)
}

export const MOVEMENT_COLUMNS = [
  { header: 'التاريخ', key: 'date' },
  { header: 'نوع الحركة', key: 'type' },
  { header: 'المبلغ', key: 'amount' },
  ...DIST.map((d) => ({ header: d.label, key: d.key })),
  { header: 'يتحمله', key: 'bearer' },
  { header: 'الوصف / الملاحظات', key: 'notes' },
  { header: 'الرقم المرجعي', key: 'ref' },
]

export function movementExportRow(r) {
  const out = {
    date: r.date,
    type: (TYPES[r.type]?.label || r.type) + (r.legacy ? ' (قديم)' : ''),
    amount: r.amount,
    bearer: r.type === 'expense' ? BEARERS[r.bearer] || '' : '',
    notes: r.notes || '',
    ref: r.ref || '',
  }
  for (const d of DIST) out[d.key] = r.type === 'transfer' ? r[d.key] : ''
  return out
}
