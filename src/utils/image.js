export async function fileToCanvas(file, maxSide = 2400) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')

    const maxCurrent = Math.max(img.naturalWidth, img.naturalHeight)
    const scale = maxCurrent > maxSide ? maxSide / maxCurrent : 1

    canvas.width = Math.floor(img.naturalWidth * scale)
    canvas.height = Math.floor(img.naturalHeight * scale)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function resizeCanvasIfNeeded(canvas, maxSide = 1600) {
  const w = canvas.width
  const h = canvas.height

  const maxCurrent = Math.max(w, h)
  if (maxCurrent <= maxSide) return canvas

  const scale = maxSide / maxCurrent
  const out = document.createElement('canvas')
  out.width = Math.floor(w * scale)
  out.height = Math.floor(h * scale)

  const ctx = out.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, out.width, out.height)
  return out
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), type, quality)
  })
}

export async function canvasToObjectUrl(canvas, type = 'image/jpeg', quality = 0.9) {
  const blob = await canvasToBlob(canvas, type, quality)
  return URL.createObjectURL(blob)
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = src
  })
}
