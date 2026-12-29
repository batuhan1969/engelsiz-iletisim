import { HAND_CONNECTIONS } from '../constants'
import type { FrameObservation, Landmark } from '../types'
import type { FaceCue } from './motions'

function px(point: Landmark, width: number, height: number) {
  return { x: point.x * width, y: point.y * height }
}

function limb(
  ctx: CanvasRenderingContext2D,
  a: Landmark,
  b: Landmark,
  width: number,
  height: number,
  color: string,
  thickness: number,
) {
  const start = px(a, width, height)
  const end = px(b, width, height)
  ctx.strokeStyle = color
  ctx.lineWidth = thickness
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  ctx.lineTo(end.x, end.y)
  ctx.stroke()
}

export function drawHumanFallback(
  ctx: CanvasRenderingContext2D,
  frame: FrameObservation,
  width: number,
  height: number,
  face: FaceCue,
  time: number,
) {
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.28, 20, width * 0.5, height * 0.5, width * 0.7)
  bg.addColorStop(0, '#12203a')
  bg.addColorStop(1, '#040b1a')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const pose = frame.pose?.landmarks
  const breath = Math.sin(time * 1.6) * 3
  const leftShoulder = pose?.[11] ?? { x: 0.38, y: 0.34, z: 0 }
  const rightShoulder = pose?.[12] ?? { x: 0.62, y: 0.34, z: 0 }
  const leftElbow = pose?.[13] ?? { x: 0.3, y: 0.5, z: 0 }
  const rightElbow = pose?.[14] ?? { x: 0.7, y: 0.5, z: 0 }
  const leftWrist = pose?.[15] ?? { x: 0.32, y: 0.64, z: 0 }
  const rightWrist = pose?.[16] ?? { x: 0.68, y: 0.64, z: 0 }
  const nose = pose?.[0] ?? { x: 0.5, y: 0.18, z: 0 }

  const ls = px(leftShoulder, width, height)
  const rs = px(rightShoulder, width, height)
  ctx.fillStyle = '#121a2b'
  ctx.beginPath()
  ctx.moveTo(ls.x - 8, ls.y + 8)
  ctx.quadraticCurveTo(width * 0.5, ls.y + 18 + breath, rs.x + 8, rs.y + 8)
  ctx.lineTo(width * 0.62, height * 0.78)
  ctx.quadraticCurveTo(width * 0.5, height * 0.84, width * 0.38, height * 0.78)
  ctx.closePath()
  ctx.fill()

  limb(ctx, leftShoulder, leftElbow, width, height, '#152033', 22)
  limb(ctx, leftElbow, leftWrist, width, height, '#1a2740', 18)
  limb(ctx, rightShoulder, rightElbow, width, height, '#152033', 22)
  limb(ctx, rightElbow, rightWrist, width, height, '#1a2740', 18)

  const nod = face === 'nod' ? Math.sin(time * 8) * 6 : 0
  const shake = face === 'shake' ? Math.sin(time * 10) * 8 : 0
  const hx = nose.x * width + shake
  const hy = nose.y * height + nod
  const headR = Math.min(width, height) * 0.11

  ctx.fillStyle = '#c99572'
  ctx.beginPath()
  ctx.ellipse(hx, hy + headR * 0.95, headR * 0.28, headR * 0.34, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#e0b08a'
  ctx.beginPath()
  ctx.ellipse(hx, hy, headR * 0.86, headR, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#1b1410'
  ctx.beginPath()
  ctx.ellipse(hx, hy - headR * 0.42, headR * 0.9, headR * 0.62, 0, Math.PI, Math.PI * 2)
  ctx.fill()

  const blink = time % 3.6 > 3.45
  const brow = face === 'question' ? -7 : 0
  ctx.strokeStyle = '#3b2a22'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(hx - headR * 0.42, hy - headR * 0.18 + brow)
  ctx.quadraticCurveTo(hx - headR * 0.22, hy - headR * 0.28 + brow, hx - headR * 0.06, hy - headR * 0.16 + brow)
  ctx.moveTo(hx + headR * 0.06, hy - headR * 0.16 + brow)
  ctx.quadraticCurveTo(hx + headR * 0.22, hy - headR * 0.28 + brow, hx + headR * 0.42, hy - headR * 0.18 + brow)
  ctx.stroke()

  for (const side of [-1, 1]) {
    const ex = hx + side * headR * 0.28
    const ey = hy - headR * 0.02
    ctx.fillStyle = '#f7f1ea'
    ctx.beginPath()
    ctx.ellipse(ex, ey, 7, blink ? 1.4 : 5.2, 0, 0, Math.PI * 2)
    ctx.fill()
    if (!blink) {
      ctx.fillStyle = '#4a3428'
      ctx.beginPath()
      ctx.arc(ex, ey, 3.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#120e0c'
      ctx.beginPath()
      ctx.arc(ex, ey, 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.fillStyle = '#d39a78'
  ctx.beginPath()
  ctx.ellipse(hx, hy + headR * 0.16, 4, 6, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#a45d56'
  ctx.lineWidth = 2.4
  ctx.beginPath()
  const smile = face === 'smile' ? 7 : 3
  ctx.moveTo(hx - 12, hy + headR * 0.38)
  ctx.quadraticCurveTo(hx, hy + headR * 0.38 + smile, hx + 12, hy + headR * 0.38)
  ctx.stroke()

  for (const hand of frame.hands) {
    ctx.fillStyle = '#e4b894'
    const wrist = hand.landmarks[0]
    if (wrist) {
      const p = px(wrist, width, height)
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, 16, 13, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const [start, end] of HAND_CONNECTIONS) {
      const a = hand.landmarks[start]
      const b = hand.landmarks[end]
      if (!a || !b) continue
      limb(ctx, a, b, width, height, '#e8c0a0', start === 0 ? 8 : 6)
    }
  }
}
