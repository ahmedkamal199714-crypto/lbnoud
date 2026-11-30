// SheetJS loader (shared by docs.xlsx and readSpreadsheet).
let ready = null
export function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX)
  if (!ready) {
    ready = new Promise((res, rej) => {
      const s = document.createElement('script')
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'
      s.onload = () => res(window.XLSX)
      s.onerror = () => { ready = null; rej(new Error('ماقدرناش نحمّل مكتبة Excel')) }
      document.head.appendChild(s)
    })
  }
  return ready
}
