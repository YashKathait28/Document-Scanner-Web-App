let cvReadyPromise
let scriptLoaded = false

const OPENCV_URLS = [
  'https://docs.opencv.org/4.x/opencv.js',
  'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.7.0/opencv.js',
  'https://unpkg.com/@techstark/opencv-js@4.7.0/opencv.js',
]

function loadOpenCvScript() {
  if (scriptLoaded || self.cv) return

  let lastError
  for (const url of OPENCV_URLS) {
    try {
      self.importScripts(url)
      scriptLoaded = true
      return
    } catch (err) {
      lastError = err
    }
  }

  throw lastError || new Error('OpenCV script failed to load')
}

function ensureCv() {
  if (cvReadyPromise) return cvReadyPromise

  cvReadyPromise = new Promise((resolve, reject) => {
    try {
      loadOpenCvScript()
    } catch (err) {
      reject(new Error(`OpenCV failed to load. ${err?.message || ''}`.trim()))
      return
    }

    if (!self.cv) {
      reject(new Error('OpenCV failed to load'))
      return
    }

    if (self.cv.Mat && typeof self.cv.getBuildInformation === 'function') {
      resolve(self.cv)
      return
    }

    const timeoutId = setTimeout(() => reject(new Error('OpenCV init timeout')), 12000)
    self.cv.onRuntimeInitialized = () => {
      clearTimeout(timeoutId)
      resolve(self.cv)
    }
  })

  return cvReadyPromise
}

function orderPoints(pts) {
  const sum = pts.map((p) => p.x + p.y)
  const diff = pts.map((p) => p.y - p.x)

  const tl = pts[sum.indexOf(Math.min(...sum))]
  const br = pts[sum.indexOf(Math.max(...sum))]
  const tr = pts[diff.indexOf(Math.min(...diff))]
  const bl = pts[diff.indexOf(Math.max(...diff))]

  return [tl, tr, br, bl]
}

function distance(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

self.onmessage = async (event) => {
  const { type, imageData, imageBitmap } = event.data || {}

  try {
    const cv = await ensureCv()

    if (type === 'warmup') {
      self.postMessage({ type: 'ready' })
      return
    }

    let data = imageData
    let bitmap = imageBitmap

    if (!data && bitmap) {
      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error('OffscreenCanvas is not supported in this browser')
      }
      const offscreen = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = offscreen.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      data = ctx.getImageData(0, 0, offscreen.width, offscreen.height)
      if (bitmap.close) bitmap.close()
    }

    if (!data) {
      throw new Error('No image data provided to worker')
    }

    const src = cv.matFromImageData(data)
    const gray = new cv.Mat()
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)

    const blurred = new cv.Mat()
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0)

    const edged = new cv.Mat()
    cv.Canny(blurred, edged, 75, 200)

    const contours = new cv.MatVector()
    const hierarchy = new cv.Mat()
    cv.findContours(edged, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)

    let best = null
    let bestArea = 0
    const imageArea = src.cols * src.rows
    const minArea = imageArea * 0.2
    const goodEnoughArea = imageArea * 0.6

    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i)
      const area = cv.contourArea(cnt)
      if (area >= minArea) {
        const peri = cv.arcLength(cnt, true)
        const approx = new cv.Mat()
        cv.approxPolyDP(cnt, approx, 0.02 * peri, true)

        if (approx.rows === 4 && area > bestArea) {
          bestArea = area
          if (best) best.delete()
          best = approx
        } else {
          approx.delete()
        }
      }
      cnt.delete()

      if (bestArea >= goodEnoughArea) break
    }

    let outputMat = src
    let warning = ''

    if (!best || bestArea < minArea) {
      warning = 'Could not confidently detect the document. Showing the original image.'
    } else {
      const pts = []
      for (let i = 0; i < 4; i++) {
        const x = best.data32S[i * 2]
        const y = best.data32S[i * 2 + 1]
        pts.push({ x, y })
      }

      const [tl, tr, br, bl] = orderPoints(pts)

      const widthA = distance(br, bl)
      const widthB = distance(tr, tl)
      const maxWidth = Math.max(widthA, widthB)

      const heightA = distance(tr, br)
      const heightB = distance(tl, bl)
      const maxHeight = Math.max(heightA, heightB)

      const dsize = new cv.Size(Math.floor(maxWidth), Math.floor(maxHeight))

      const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
        tl.x,
        tl.y,
        tr.x,
        tr.y,
        br.x,
        br.y,
        bl.x,
        bl.y,
      ])
      const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
        0,
        0,
        dsize.width - 1,
        0,
        dsize.width - 1,
        dsize.height - 1,
        0,
        dsize.height - 1,
      ])

      const M = cv.getPerspectiveTransform(srcTri, dstTri)
      const dst = new cv.Mat()
      cv.warpPerspective(src, dst, M, dsize, cv.INTER_LINEAR, cv.BORDER_REPLICATE)

      outputMat = dst

      srcTri.delete()
      dstTri.delete()
      M.delete()
    }

    const outBuffer = new Uint8ClampedArray(outputMat.data)
    const outImage = new ImageData(outBuffer, outputMat.cols, outputMat.rows)

    src.delete()
    gray.delete()
    blurred.delete()
    edged.delete()
    contours.delete()
    hierarchy.delete()
    if (best) best.delete()
    if (outputMat !== src) outputMat.delete()

    self.postMessage({ type: 'result', imageData: outImage, warning }, [outImage.data.buffer])
  } catch (err) {
    self.postMessage({ type: 'error', error: err?.message || 'Auto-crop failed' })
  }
}
