// docs — document generation, same API the app was built against.
// xlsx: real Excel file built in the browser (SheetJS).
// pdf: renders the spec to a clean print document and opens the print dialog
//      (Save as PDF) — the browser shapes Arabic correctly, unlike client PDF libs.
import { loadXlsx } from './_xlsx'

function sheetToAoa(s) {
  const cols = s.columns || []
  const header = cols.map((c) => c.header)
  const rows = (s.rows || []).map((r) => cols.map((c) => (r[c.key] ?? '')))
  return [header, ...rows]
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function sectionHtml(sec) {
  switch (sec.type) {
    case 'heading':
      return `<h2 style="font-size:18px;font-weight:800;margin:18px 0 8px;">${esc(sec.text)}</h2>`
    case 'paragraph':
      return `<p style="margin:6px 0;line-height:1.8;">${esc(sec.text)}</p>`
    case 'keyValue':
      return `<table style="width:100%;border-collapse:collapse;margin:8px 0;">${(sec.items || []).map((it) =>
        `<tr><td style="padding:6px 10px;border:1px solid #ccc;font-weight:700;width:40%;">${esc(it.label)}</td><td style="padding:6px 10px;border:1px solid #ccc;">${esc(it.value)}</td></tr>`).join('')}</table>`
    case 'table': {
      const cols = sec.columns || []
      return `<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:12px;">
        <thead><tr>${cols.map((c) => `<th style="padding:6px 8px;border:1px solid #999;background:#eee;font-weight:800;">${esc(c.header)}</th>`).join('')}</tr></thead>
        <tbody>${(sec.rows || []).map((r) => `<tr>${cols.map((c) => `<td style="padding:5px 8px;border:1px solid #ccc;">${esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`
    }
    case 'pageBreak':
      return '<div style="page-break-after:always;"></div>'
    default:
      return ''
  }
}

function printHtml(html, title) {
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)
  const doc = iframe.contentWindow.document
  doc.open()
  doc.write(html)
  doc.close()
  const done = () => { setTimeout(() => iframe.remove(), 1000) }
  iframe.contentWindow.onafterprint = done
  setTimeout(() => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    done()
  }, 250)
}

export const docs = {
  // spec: { sheets: [{ name, columns: [{header, key}], rows }] } → { blob, filename, sizeBytes }
  async xlsx(spec) {
    const XLSX = await loadXlsx()
    const wb = XLSX.utils.book_new()
    for (const s of spec.sheets || []) {
      const ws = XLSX.utils.aoa_to_sheet(sheetToAoa(s))
      XLSX.utils.book_append_sheet(wb, ws, String(s.name || 'Sheet').slice(0, 31))
    }
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    return { blob, filename: 'document.xlsx', sizeBytes: blob.size }
  },

  // spec: { title, dir, footer, pages: [{ orientation, sections }] }
  // Opens the print dialog with the rendered document (choose "Save as PDF").
  async pdf(spec) {
    const dir = spec.dir || 'rtl'
    const body = (spec.pages || []).map((p) =>
      `<section style="${p.orientation === 'landscape' ? '' : ''}">${(p.sections || []).map(sectionHtml).join('')}</section>`).join('')
    const html = `<!DOCTYPE html><html dir="${dir}" lang="ar"><head><meta charset="utf-8"><title>${esc(spec.title || 'document')}</title>
      <style>
        body { font-family: 'Tajawal', 'Cairo', system-ui, sans-serif; color: #111; padding: 12mm; }
        h1 { font-size: 22px; font-weight: 900; margin: 0 0 12px; }
        @page { margin: 0; }
      </style></head>
      <body><h1>${esc(spec.title || '')}</h1>${body}</body></html>`
    printHtml(html, spec.title)
    // Resolve a file-like ref so callers can still "download" something: a tiny
    // HTML copy of what was printed.
    const blob = new Blob([html], { type: 'text/html' })
    return { blob, filename: 'document.html', sizeBytes: blob.size }
  },
}
