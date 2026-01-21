function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

export async function waitForOpenCv() {
  for (let i = 0; i < 300; i++) {
    if (window.cv && window.cv.Mat && typeof window.cv.getBuildInformation === 'function') {
      return window.cv
    }
    await sleep(50)
  }
  throw new Error('OpenCV failed to initialize. Refresh the page and try again.')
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

export async function autoCropDocument(inputCanvas, fullResCanvas) {
  const cv = await waitForOpenCv()

  const detSrc = cv.imread(inputCanvas)
  const gray = new cv.Mat()
  cv.cvtColor(detSrc, gray, cv.COLOR_RGBA2GRAY)

  const blurred = new cv.Mat()
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0)

  const edged = new cv.Mat()
  cv.Canny(blurred, edged, 75, 200)

  const contours = new cv.MatVector()
  const hierarchy = new cv.Mat()
  cv.findContours(edged, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)

  let best = null
  let bestArea = 0
  const imageArea = detSrc.cols * detSrc.rows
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

  let resultCanvas = inputCanvas
  let warning = ''

  const baseCanvas = fullResCanvas || inputCanvas
  const scaleX = baseCanvas.width / inputCanvas.width
  const scaleY = baseCanvas.height / inputCanvas.height

  if (!best || bestArea < minArea) {
    warning = 'Could not confidently detect the document. Showing the original image.'
  } else {
    const pts = []
    for (let i = 0; i < 4; i++) {
      const x = best.data32S[i * 2] * scaleX
      const y = best.data32S[i * 2 + 1] * scaleY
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

    const warpSrc = baseCanvas === inputCanvas ? detSrc : cv.imread(baseCanvas)
    const M = cv.getPerspectiveTransform(srcTri, dstTri)
    const dst = new cv.Mat()
    cv.warpPerspective(warpSrc, dst, M, dsize, cv.INTER_LINEAR, cv.BORDER_REPLICATE)

    resultCanvas = document.createElement('canvas')
    cv.imshow(resultCanvas, dst)

    srcTri.delete()
    dstTri.delete()
    M.delete()
    dst.delete()
    if (warpSrc !== detSrc) warpSrc.delete()
  }

  detSrc.delete()
  gray.delete()
  blurred.delete()
  edged.delete()
  contours.delete()
  hierarchy.delete()
  if (best) best.delete()

  return { outputCanvas: resultCanvas, warning }
}
