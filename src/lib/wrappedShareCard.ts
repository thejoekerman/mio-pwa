import type { Game } from '../types'

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

export interface WrappedCardStats {
  year: string
  count: number
  totalPlayHours: number | null
  avgRating: number | null
  topPlatform: string | null
  gotyTitles: string[]
}

// Fetch image via fetch() → objectURL so canvas never gets tainted,
// regardless of whether the image host sends CORS headers.
async function fetchImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => { URL.revokeObjectURL(objectUrl); resolve(img) }
      img.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(null) }
      img.src = objectUrl
    })
  } catch {
    return null
  }
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawCoverContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number, y: number, w: number, h: number,
) {
  const scale = Math.min(w / img.width, h / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

// Ellipsise a title so it stays on one line within maxWidth
function fitTitle(ctx: CanvasRenderingContext2D, title: string, maxWidth: number) {
  if (ctx.measureText(title).width <= maxWidth) {
    return title
  }

  let text = title
  while (text.length > 3 && ctx.measureText(`${text}…`).width > maxWidth) {
    text = text.slice(0, -1)
  }

  return `${text}…`
}

function drawGotyStar(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  const badgeR = 16
  const outerR = 10.5
  const innerR = 4.2

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, badgeR, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(11, 31, 46, 0.55)'
  ctx.fill()

  // 5-point star, computed around the badge centre so it stays centred
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outerR : innerR
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const px = cx + radius * Math.cos(angle)
    const py = cy + radius * Math.sin(angle)
    if (i === 0) {
      ctx.moveTo(px, py)
    } else {
      ctx.lineTo(px, py)
    }
  }
  ctx.closePath()
  ctx.fillStyle = '#ffd75e'
  ctx.fill()
  ctx.restore()
}

export async function generateWrappedShareCard(
  games: Game[],
  stats: WrappedCardStats,
  options: { layout?: 'covers' | 'text' } = {},
): Promise<Blob> {
  const CARD_W = 1080
  const CARD_H = 1920
  const H_PAD = 52
  const GAP = 10
  const COVER_RADIUS = 14
  const layout = options.layout ?? 'covers'

  const covers = games
  const cols = covers.length === 1 ? 1
    : covers.length <= 4 ? 2
    : covers.length <= 12 ? 3
    : covers.length <= 20 ? 4
    : 5
  const covW = cols === 1
    ? 560
    : Math.floor((CARD_W - H_PAD * 2 - GAP * (cols - 1)) / cols)
  const rows = Math.ceil(covers.length / cols)

  const statItems = buildStatItems(stats)
  const hasStats = statItems.length > 0

  // Fixed layout heights
  const kickerH = 30
  const kickerGap = 8
  const yearH = 88
  const yearGap = 10
  const subtitleH = 44
  const subtitleGap = 44
  const gotyH = stats.gotyTitles.length > 0 ? 40 : 0
  const sectionGap = 44
  const statsH = hasStats ? 108 : 0
  const statsGap = hasStats ? 8 : 0
  const brandingH = 40
  const minPad = 52

  const fixedOverhead = kickerH + kickerGap + yearH + yearGap + subtitleH + subtitleGap + gotyH + sectionGap + statsH + statsGap + brandingH + minPad * 2

  // Covers layout scales the grid into the remaining height; the text
  // layout lets the centred name list fill all of it.
  let gridH: number
  let covH = 0
  if (layout === 'covers') {
    const covH_fromWidth = Math.round(covW * 1.36)
    const covH_fromHeight = Math.floor((CARD_H - fixedOverhead - GAP * (rows - 1)) / rows)
    covH = Math.min(covH_fromWidth, covH_fromHeight)
    gridH = rows * covH + (rows - 1) * GAP
  } else {
    gridH = CARD_H - fixedOverhead
  }

  // Centre content vertically within the fixed canvas
  const contentH = kickerH + kickerGap + yearH + yearGap + subtitleH + subtitleGap + gotyH + gridH + sectionGap + statsH + statsGap + brandingH
  const topPad = Math.max(minPad, Math.floor((CARD_H - contentH) / 2))
  const bottomPad = CARD_H - contentH - topPad

  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')!

  // ── Background (reads live CSS vars — theme-aware) ───────────────────
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_H)
  bgGrad.addColorStop(0, cssVar('--bg-top'))
  bgGrad.addColorStop(1, cssVar('--bg-bottom'))
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // Subtle accent wash top-left — uses the pre-mixed rgba var so canvas can consume it directly
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, CARD_W * 0.9)
  wash.addColorStop(0, cssVar('--panel-accent-soft'))
  wash.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // ── Header text ─────────────────────────────────────────────────────
  ctx.textAlign = 'center'

  // Kicker
  let y = topPad + kickerH
  ctx.font = `600 26px system-ui, -apple-system, sans-serif`
  ctx.fillStyle = cssVar('--accent-strong')
  ctx.fillText('YEAR IN REVIEW', CARD_W / 2, y)

  // Year
  y += kickerGap + yearH
  ctx.font = `bold 80px system-ui, -apple-system, sans-serif`
  ctx.fillStyle = cssVar('--text')
  ctx.fillText(stats.year, CARD_W / 2, y)

  // Subtitle
  y += yearGap + subtitleH
  ctx.font = `500 30px system-ui, -apple-system, sans-serif`
  ctx.fillStyle = cssVar('--muted')
  ctx.fillText(
    stats.count === 1 ? '1 game finished' : `${stats.count} games finished`,
    CARD_W / 2,
    y,
  )

  // Game of the Year names (fits inside the fixed subtitle gap)
  if (stats.gotyTitles.length > 0) {
    const shown = stats.gotyTitles.slice(0, 3)
    const extra = stats.gotyTitles.length - shown.length
    ctx.font = `600 22px system-ui, -apple-system, sans-serif`
    ctx.fillStyle = cssVar('--accent-strong')
    ctx.fillText(`★ ${shown.join(' · ')}${extra > 0 ? ` +${extra}` : ''}`, CARD_W / 2, y + 36)
  }

  // ── Cover grid / typography-only name list ───────────────────────────
  const gridTop = y + subtitleGap + gotyH

  if (layout === 'covers') {
    const gridLeft = cols === 1
      ? (CARD_W - covW) / 2
      : H_PAD

    const coverImages = await Promise.all(
      covers.map((g) => (g.coverUrl ? fetchImage(g.coverUrl) : Promise.resolve(null))),
    )

    for (let i = 0; i < covers.length; i++) {
      const col = i % cols
      const row = Math.floor(i / cols)
      const cx = gridLeft + col * (covW + GAP)
      const cy = gridTop + row * (covH + GAP)

      const img = coverImages[i]
      if (img) {
        ctx.save()
        roundedRect(ctx, cx, cy, covW, covH, COVER_RADIUS)
        ctx.clip()
        drawCoverContain(ctx, img, cx, cy, covW, covH)
        ctx.restore()
      } else {
        roundedRect(ctx, cx, cy, covW, covH, COVER_RADIUS)
        ctx.fillStyle = cssVar('--panel-strong')
        ctx.fill()
      }

      if (covers[i].gotyYear?.toString() === stats.year) {
        drawGotyStar(ctx, cx + covW - 24, cy + 20)
      }
    }
  } else {
    // Typography-only: centred name list, GOTY starred. Line height and font
    // scale with the entry count; long titles are ellipsised to one line.
    const maxWidth = CARD_W - H_PAD * 2
    const lineH = Math.max(40, Math.min(64, Math.floor((gridH - 8) / Math.max(covers.length, 1))))
    const fontSize = Math.max(26, Math.min(40, Math.round(lineH * 0.62)))
    const maxLines = Math.max(1, Math.floor((gridH - 8) / lineH))
    const shown = covers.slice(0, maxLines)
    const extra = covers.length - shown.length

    ctx.textAlign = 'center'
    let lineY = gridTop + Math.round(lineH * 0.78)
    for (let i = 0; i < shown.length; i++) {
      const isGoty = covers[i].gotyYear?.toString() === stats.year
      const label = `${isGoty ? '★ ' : ''}${covers[i].title}`
      ctx.font = `${isGoty ? '700' : '500'} ${fontSize}px system-ui, -apple-system, sans-serif`
      ctx.fillStyle = isGoty ? cssVar('--accent-strong') : cssVar('--text')
      ctx.fillText(fitTitle(ctx, label, maxWidth), CARD_W / 2, lineY)
      lineY += lineH
    }
    if (extra > 0) {
      ctx.font = `500 24px system-ui, -apple-system, sans-serif`
      ctx.fillStyle = cssVar('--muted-soft')
      ctx.fillText(`+${extra} more`, CARD_W / 2, lineY)
    }
  }

  // ── Stats row ────────────────────────────────────────────────────────
  if (hasStats) {
    const statsTop = gridTop + gridH + sectionGap

    // Divider
    ctx.strokeStyle = cssVar('--line')
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(H_PAD, statsTop)
    ctx.lineTo(CARD_W - H_PAD, statsTop)
    ctx.stroke()

    const statW = (CARD_W - H_PAD * 2) / statItems.length
    const valueY = statsTop + 56
    const labelY = statsTop + 86

    for (let i = 0; i < statItems.length; i++) {
      const sx = H_PAD + statW * i + statW / 2
      ctx.textAlign = 'center'

      ctx.font = `bold 36px system-ui, -apple-system, sans-serif`
      ctx.fillStyle = cssVar('--text')
      ctx.fillText(statItems[i].value, sx, valueY)

      ctx.font = `500 20px system-ui, -apple-system, sans-serif`
      ctx.fillStyle = cssVar('--muted-soft')
      ctx.fillText(statItems[i].label, sx, labelY)
    }
  }

  // ── Branding ─────────────────────────────────────────────────────────
  const brandingY = CARD_H - bottomPad + brandingH - 10

  // Try to load the logo mark
  const logo = await fetchImage('/miolog-head.svg')
  if (logo) {
    const logoSize = 24
    const logoX = CARD_W / 2 - logoSize / 2 - 52
    ctx.save()
    ctx.globalAlpha = 0.3
    ctx.drawImage(logo, logoX, brandingY - logoSize + 2, logoSize, logoSize)
    ctx.restore()
  }

  ctx.textAlign = 'center'
  ctx.font = `500 22px system-ui, -apple-system, sans-serif`
  ctx.fillStyle = cssVar('--muted-soft')
  ctx.globalAlpha = 0.45
  ctx.fillText('MioLog', CARD_W / 2 + (logo ? 14 : 0), brandingY)
  ctx.globalAlpha = 1

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob failed'))),
      'image/png',
    )
  })
}

function buildStatItems(stats: WrappedCardStats) {
  const items: { value: string; label: string }[] = []
  if (stats.totalPlayHours !== null) {
    items.push({ value: `~${stats.totalPlayHours}h`, label: 'play time' })
  }
  if (stats.avgRating !== null) {
    items.push({ value: `${stats.avgRating}/10`, label: 'avg rating' })
  }
  if (stats.topPlatform) {
    items.push({ value: stats.topPlatform, label: 'top platform' })
  }
  return items
}
