import { HAND_CONNECTIONS, POSE_BODY_CONNECTIONS } from '../constants'
import type { FrameObservation, Landmark } from '../types'
import type { FaceCue } from './motions'

function drawLine(
  ctx: CanvasRenderingContext2D,
  a: Landmark,
  b: Landmark,
  width: number,
  height: number,
  color: string,
  lineWidth: number,
) {
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.beginPath()
  ctx.moveTo(a.x * width, a.y * height)
  ctx.lineTo(b.x * width, b.y * height)
  ctx.stroke()
}

export function drawSkeletonAvatar(
  ctx: CanvasRenderingContext2D,
  frame: FrameObservation,
  width: number,
  height: number,
  face: FaceCue,
  time: number,
) {
  ctx.clearRect(0, 0, width, height)
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#040b1a')
  bg.addColorStop(1, '#071326')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)'
  ctx.lineWidth = 1
  for (let x = 0; x < width; x += 28) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }

  const pose = frame.pose?.landmarks
  if (pose) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.55)'
    ctx.shadowBlur = 12
    for (const [start, end] of POSE_BODY_CONNECTIONS) {
      const a = pose[start]
      const b = pose[end]
      if (!a || !b || (a.visibility ?? 1) < 0.3 || (b.visibility ?? 1) < 0.3) continue
      drawLine(ctx, a, b, width, height, 'rgba(125, 211, 252, 0.95)', 3)
    }
    ctx.shadowBlur = 0

    const head = pose[0]
    if (head) {
      const nod = face === 'nod' ? Math.sin(time * 8) * 0.012 : 0
      const shake = face === 'shake' ? Math.sin(time * 10) * 0.016 : 0
      const cx = (head.x + shake) * width
      const cy = (head.y + nod) * height
      const radius = Math.min(width, height) * 0.07
      ctx.strokeStyle = '#e0f2fe'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.stroke()

      const browLift = face === 'question' ? -radius * 0.18 : 0
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(cx - radius * 0.45, cy - radius * 0.15 + browLift)
      ctx.lineTo(cx - radius * 0.12, cy - radius * 0.22 + browLift)
      ctx.moveTo(cx + radius * 0.12, cy - radius * 0.22 + browLift)
      ctx.lineTo(cx + radius * 0.45, cy - radius * 0.15 + browLift)
      ctx.stroke()

      ctx.fillStyle = '#f8fbff'
      ctx.beginPath()
      ctx.arc(cx - radius * 0.28, cy - radius * 0.02, 2.4, 0, Math.PI * 2)
      ctx.arc(cx + radius * 0.28, cy - radius * 0.02, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  for (const hand of frame.hands) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.7)'
    ctx.shadowBlur = 10
    for (const [start, end] of HAND_CONNECTIONS) {
      const a = hand.landmarks[start]
      const b = hand.landmarks[end]
      if (!a || !b) continue
      drawLine(ctx, a, b, width, height, '#7dd3fc', 2.4)
    }
    ctx.fillStyle = '#f8fbff'
    for (const point of hand.landmarks) {
      ctx.beginPath()
      ctx.arc(point.x * width, point.y * height, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.shadowBlur = 0
  }
}
