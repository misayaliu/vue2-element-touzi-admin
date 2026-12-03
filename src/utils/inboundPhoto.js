export const MAX_INBOUND_PHOTO_LENGTH = 800000
const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_JPEG_LENGTH = 159000
const MAX_EDGE = 640

export function prepareInboundPhoto(file) {
  return preparePhoto(file, MAX_EDGE, MAX_JPEG_LENGTH)
}

export function prepareWarehouseFinancePhoto(file) {
  return preparePhoto(file, 1400, 660000)
}

function preparePhoto(file, maxEdge, maxJpegLength) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_FILE_BYTES) {
    return Promise.reject(new Error('请选择 5 MB 以内的 JPG、PNG 或 WebP 图片'))
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      try {
        const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d')
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        let result
        for (const quality of [.9, .78, .63, .48]) {
          const candidate = canvas.toDataURL('image/jpeg', quality)
          if (candidate.startsWith('data:image/jpeg;base64,') && candidate.length <= maxJpegLength) {
            result = candidate
            break
          }
        }
        if (result) resolve(result)
        else reject(new Error('图片压缩后仍过大，请换一张图片'))
      } catch (_) { reject(new Error('图片处理失败，请换一张图片')) }
      finally { URL.revokeObjectURL(url) }
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('无法读取图片，请换一张图片'))
    }
    image.src = url
  })
}
