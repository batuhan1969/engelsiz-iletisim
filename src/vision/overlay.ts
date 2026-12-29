import { HAND_CONNECTIONS, POSE_BODY_CONNECTIONS, POSE_HAND_STUB_CONNECTIONS } from '../constants'
import type { FrameObservation, HandObservation, Landmark } from '../types'

const FINGERTIPS = new Set([4, 8, 12, 16, 20])

function isPosePointVisible(point: Landmark | undefined): boolean {
  if (!point) return false
  // PoseLandmarker supplies real visibility scores. Missing values stay drawable.
  return (point.visibility ?? 1) >= 0.3
}

function drawConnections(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[],
  connections: Array<[number, number]>,
  width: number,
  height: number,
  color: string,
  lineWidth: number,
  useVisibility: boolean,
): void {
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [start, end] of connections) {
    const a = landmarks[start]
    const b = landmarks[end]
    if (!a || !b) continue
    if (useVisibility && (!isPosePointVisible(a) || !isPosePointVisible(b))) continue
    ctx.beginPath()
    ctx.moveTo(a.x * width, a.y * height)
    ctx.lineTo(b.x * width, b.y * height)
    ctx.stroke()
  }
}

function drawPoints(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[],
  width: number,
  height: number,
  fill: string,
  radius: number,
  useVisibility: boolean,
): void {
  ctx.fillStyle = fill
  for (const point of landmarks) {
    if (useVisibility && !isPosePointVisible(point)) continue
    ctx.beginPath()
    ctx.arc(point.x * width, point.y * height, radius, 0, Math.PI * 2)
    ctx.fill()
  }
}

function handStyle(hand: HandObservation) {
  if (hand.handedness === 'Left') {
    return {
      stroke: '#22F0FF',
      fill: '#E7FEFF',
      glow: '#22F0FF',
      badge: 'Sol El',
      badgeFill: 'rgba(8, 47, 73, 0.88)',
    }
  }
  return {
    stroke: '#FFB020',
    fill: '#FFF6DE',
    glow: '#FF7A45',
    badge: 'Sağ El',
    badgeFill: 'rgba(67, 32, 8, 0.88)',
  }
}

function drawHandBadge(
  ctx: CanvasRenderingContext2D,
  hand: HandObservation,
  width: number,
  height: number,
  label: string,
  color: string,
  badgeFill: string,
) {
  const wrist = hand.landmarks[0]
  if (!wrist) return
  const x = wrist.x * width
  const y = wrist.y * height - 18
  ctx.save()
  // The camera canvas is CSS-mirrored. Counter-flip the badge so the words stay readable.
  ctx.translate(x, y)
  ctx.scale(-1, 1)
  ctx.font = '700 13px "Segoe UI", sans-serif'
  const textWidth = ctx.measureText(label).width
  const padX = 7
  const boxW = textWidth + padX * 2
  const boxH = 20
  ctx.fillStyle = badgeFill
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 1)
  ctx.restore()
}

function drawHand(ctx: CanvasRenderingContext2D, hand: HandObservation, width: number, height: number) {
  const style = handStyle(hand)
  ctx.save()
  ctx.shadowColor = style.glow
  ctx.shadowBlur = 10
  drawConnections(ctx, hand.landmarks, HAND_CONNECTIONS, width, height, style.stroke, 5.5, false)
  ctx.restore()

  drawPoints(ctx, hand.landmarks, width, height, style.fill, 4.2, false)

  ctx.save()
  ctx.shadowColor = style.glow
  ctx.shadowBlur = 16
  hand.landmarks.forEach((point, index) => {
    if (!FINGERTIPS.has(index)) return
    ctx.beginPath()
    ctx.fillStyle = '#ffffff'
    ctx.arc(point.x * width, point.y * height, 5.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.fillStyle = style.stroke
    ctx.arc(point.x * width, point.y * height, 3.2, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.restore()

  drawHandBadge(ctx, hand, width, height, style.badge, style.stroke, style.badgeFill)
}

export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  frame: FrameObservation | null,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height)
  if (!frame) return

  if (frame.pose?.landmarks.length) {
    drawConnections(
      ctx,
      frame.pose.landmarks,
      POSE_BODY_CONNECTIONS,
      width,
      height,
      'rgba(125, 211, 252, 0.9)',
      3.5,
      true,
    )
    const upper = [11, 12, 13, 14, 15, 16, 23, 24]
      .map((index) => frame.pose?.landmarks[index])
      .filter((point): point is Landmark => Boolean(point))
    drawPoints(ctx, upper, width, height, '#e0f2fe', 3.5, true)

    // PoseLandmarker only has pinky/index/thumb. Use those stubs only when
    // HandLandmarker has not produced a full 21-point hand.
    if (frame.hands.length === 0) {
      drawConnections(
        ctx,
        frame.pose.landmarks,
        POSE_HAND_STUB_CONNECTIONS,
        width,
        height,
        'rgba(56, 189, 248, 0.55)',
        2,
        true,
      )
    }
  }

  for (const hand of frame.hands) {
    // HandLandmarker does not output visibility; the Tasks API reports 0.
    // Always draw the full 21-point skeleton.
    drawHand(ctx, hand, width, height)
  }
}

export function drawDemoBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#040B1A')
  gradient.addColorStop(1, '#071326')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)'
  ctx.lineWidth = 1
  for (let x = 0; x < width; x += 32) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }
  for (let y = 0; y < height; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }
}
