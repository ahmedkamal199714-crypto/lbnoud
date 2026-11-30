// download — save a generated file (blob ref) to the device.
export const download = {
  async saveFile(file, filename) {
    const name = filename || file.filename || 'download'
    if (file && file.blob instanceof Blob) {
      const url = URL.createObjectURL(file.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      return true
    }
    if (file && file.url) {
      const a = document.createElement('a')
      a.href = file.url
      a.download = name
      a.target = '_blank'
      document.body.appendChild(a)
      a.click()
      a.remove()
      return true
    }
    throw new Error('الملف مش جاهز للتنزيل')
  },
}
