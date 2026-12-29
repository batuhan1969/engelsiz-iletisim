import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { cappedPixelRatio, isMobileClient } from '../device'
import { publicAsset } from '../publicAsset'
import type { FrameObservation, HandObservation, Landmark } from '../types'
import type { FaceCue } from './motions'
import { OneEuro, type SignPhase } from './signTiming'

export type AvatarFraming = 'hands' | 'portrait'

export type AvatarMotion = {
  phase: SignPhase
  playing: boolean
}

export type HumanAvatarHandle = {
  render: (frame: FrameObservation, face: FaceCue, time: number, gloss?: string, motion?: AvatarMotion) => void
}

type HumanAvatar3DProps = {
  onFail: () => void
  framing?: AvatarFraming
}

type FingerChain = {
  bones: [THREE.Bone, THREE.Bone, THREE.Bone]
  tips: [number, number, number, number]
}

type ArmRig = {
  side: 'Left' | 'Right'
  modelSide: 'L' | 'R'
  clavicle: THREE.Bone
  upper: THREE.Bone
  forearm: THREE.Bone
  hand: THREE.Bone
  fingers: FingerChain[]
  upperLen: number
  lowerLen: number
  outward: number
  palmSign: number
}

type MorphMesh = THREE.Mesh & {
  morphTargetDictionary: Record<string, number>
  morphTargetInfluences: number[]
}

type SmoothPoint = { x: number; y: number; z: number; vx: number; vy: number; vz: number }

const FINGER_TIPS: Array<[number, number, number, number]> = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]

const CURL_AXIS = new THREE.Vector3(0, 0, 1)
const SPREAD_AXIS = new THREE.Vector3(0, 1, 0)
const BODY_SCALE = 1.42
const IDLE_JOINTS = [
  0.08, 0.12, 0.08, 0.04, 0.06, 0.04, 0.06, 0.1, 0.06, 0.1, 0.14, 0.08, 0.14, 0.18, 0.1,
]
const JOINT_LIMITS: Array<[number, number, number]> = [
  [0.72, 0.95, 0.82],
  [1.15, 1.55, 1.15],
  [1.2, 1.62, 1.2],
  [1.18, 1.58, 1.18],
  [1.12, 1.5, 1.12],
]

function bone(root: THREE.Object3D, name: string): THREE.Bone {
  const found = root.getObjectByName(name)
  if (!found) throw new Error(`Avatar bone missing: ${name}`)
  return found as THREE.Bone
}

function worldPos(object: THREE.Object3D, target = new THREE.Vector3()) {
  return object.getWorldPosition(target)
}

function visible(point: Landmark | undefined): point is Landmark {
  return Boolean(point) && (point?.visibility ?? 1) >= 0.2
}

function handBySide(hands: HandObservation[], side: 'Left' | 'Right') {
  return hands.find((hand) => hand.handedness === side && hand.landmarks.length >= 21) ?? null
}

function toBody(point: Landmark) {
  return new THREE.Vector3(
    (point.x - 0.5) * BODY_SCALE,
    1.38 + (0.34 - point.y) * BODY_SCALE,
    0.22 + -point.z * 0.45,
  )
}

function localFromWorld(object: THREE.Object3D, world: THREE.Quaternion) {
  const parent = object.parent
  if (!parent) return world.clone()
  const parentWorld = parent.getWorldQuaternion(new THREE.Quaternion())
  return parentWorld.invert().multiply(world)
}

function applyWorldRotation(joint: THREE.Bone, delta: THREE.Quaternion) {
  const world = joint.getWorldQuaternion(new THREE.Quaternion())
  joint.quaternion.copy(localFromWorld(joint, delta.multiply(world)))
  joint.updateWorldMatrix(false, true)
}

function aimBone(joint: THREE.Bone, child: THREE.Object3D, target: THREE.Vector3) {
  const jointPos = worldPos(joint)
  const childPos = worldPos(child)
  const current = childPos.sub(jointPos)
  const desired = target.clone().sub(jointPos)
  if (current.lengthSq() < 1e-8 || desired.lengthSq() < 1e-8) return
  current.normalize()
  desired.normalize()
  const delta = new THREE.Quaternion().setFromUnitVectors(current, desired)
  const world = joint.getWorldQuaternion(new THREE.Quaternion())
  joint.quaternion.copy(localFromWorld(joint, delta.multiply(world)))
  joint.updateWorldMatrix(false, true)
}

function jointCurl(previous: THREE.Vector3, joint: THREE.Vector3, next: THREE.Vector3) {
  const incoming = previous.clone().sub(joint)
  const outgoing = next.clone().sub(joint)
  if (incoming.lengthSq() < 1e-8 || outgoing.lengthSq() < 1e-8) return 0
  const angle = Math.acos(THREE.MathUtils.clamp(incoming.normalize().dot(outgoing.normalize()), -1, 1))
  return THREE.MathUtils.clamp(Math.PI - angle, 0, 1.45)
}

function clampWrist(target: THREE.Vector3, shoulder: THREE.Vector3, reach: number) {
  target.x = THREE.MathUtils.clamp(target.x, -0.34, 0.34)
  target.y = THREE.MathUtils.clamp(target.y, 0.98, 1.5)
  target.z = THREE.MathUtils.clamp(target.z, 0.18, 0.36)
  const offset = target.clone().sub(shoulder)
  const distance = offset.length()
  const maxReach = reach - 0.035
  const minReach = 0.2
  if (distance > maxReach) target.copy(shoulder).add(offset.multiplyScalar(maxReach / distance))
  else if (distance < minReach && distance > 1e-5) target.copy(shoulder).add(offset.multiplyScalar(minReach / distance))
  target.z = Math.max(target.z, target.y > 1.4 ? 0.22 : 0.18)
  return target
}

function solveElbow(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  pole: THREE.Vector3,
) {
  const toWrist = wrist.clone().sub(shoulder)
  let distance = toWrist.length()
  const maxReach = upperLen + lowerLen - 0.02
  const minReach = Math.abs(upperLen - lowerLen) + 0.05
  distance = THREE.MathUtils.clamp(distance, minReach, maxReach)
  const direction = toWrist.lengthSq() > 1e-8 ? toWrist.normalize() : new THREE.Vector3(0, -1, 0)
  const along = (upperLen * upperLen - lowerLen * lowerLen + distance * distance) / (2 * distance)
  const height = Math.sqrt(Math.max(0, upperLen * upperLen - along * along))
  const poleDir = pole.clone().sub(shoulder)
  poleDir.addScaledVector(direction, -poleDir.dot(direction))
  if (poleDir.lengthSq() < 1e-6) poleDir.set(0, -1, -0.2)
  poleDir.normalize()
  const elbow = shoulder.clone().addScaledVector(direction, along).addScaledVector(poleDir, height)
  elbow.x = THREE.MathUtils.clamp(elbow.x, -0.46, 0.46)
  elbow.z = THREE.MathUtils.clamp(elbow.z, -0.06, 0.14)
  if (Math.abs(elbow.x) < 0.12) elbow.x = Math.sign(elbow.x || shoulder.x || 1) * 0.12
  return elbow
}

function setMorph(meshes: MorphMesh[], name: string, value: number) {
  for (const mesh of meshes) {
    const index = mesh.morphTargetDictionary[name]
    if (index !== undefined) mesh.morphTargetInfluences[index] = value
  }
}

function makeArm(root: THREE.Object3D, modelSide: 'L' | 'R', screenSide: 'Left' | 'Right'): ArmRig {
  const prefix = `Bip01_${modelSide}`
  const clavicle = bone(root, `${prefix}_Clavicle`)
  const upper = bone(root, `${prefix}_UpperArm`)
  const forearm = bone(root, `${prefix}_Forearm`)
  const hand = bone(root, `${prefix}_Hand`)
  const fingers: FingerChain[] = [0, 1, 2, 3, 4].map((finger) => ({
    bones: [
      bone(root, `${prefix}_Finger${finger}`),
      bone(root, `${prefix}_Finger${finger}1`),
      bone(root, `${prefix}_Finger${finger}2`),
    ],
    tips: FINGER_TIPS[finger],
  }))
  const upperPos = worldPos(upper)
  const forearmPos = worldPos(forearm)
  const handPos = worldPos(hand)
  return {
    side: screenSide,
    modelSide,
    clavicle,
    upper,
    forearm,
    hand,
    fingers,
    upperLen: upperPos.distanceTo(forearmPos),
    lowerLen: forearmPos.distanceTo(handPos),
    outward: modelSide === 'L' ? 1 : -1,
    // Rest-pose renders: model L palm is forward×across; model R palm is the opposite winding.
    palmSign: modelSide === 'L' ? 1 : -1,
  }
}

function handForward(arm: ArmRig) {
  return worldPos(arm.fingers[2].bones[0]).sub(worldPos(arm.hand)).normalize()
}

function palmNormal(arm: ArmRig) {
  const forward = handForward(arm)
  const across = worldPos(arm.fingers[1].bones[0]).sub(worldPos(arm.fingers[4].bones[0]))
  if (across.lengthSq() < 1e-8) across.set(arm.outward, 0, 0)
  across.normalize()
  const palm = new THREE.Vector3().crossVectors(forward, across).multiplyScalar(arm.palmSign)
  if (palm.lengthSq() < 1e-8) palm.set(0, 0, 1)
  return palm.normalize()
}

function forearmAxis(arm: ArmRig) {
  return worldPos(arm.hand).sub(worldPos(arm.forearm)).normalize()
}

function projectOnPlane(vector: THREE.Vector3, axis: THREE.Vector3) {
  return vector.clone().addScaledVector(axis, -vector.dot(axis))
}

function signedAngle(from: THREE.Vector3, to: THREE.Vector3, axis: THREE.Vector3) {
  const cross = new THREE.Vector3().crossVectors(from, to)
  return Math.atan2(cross.dot(axis), THREE.MathUtils.clamp(from.dot(to), -1, 1))
}

function limitForward(forearm: THREE.Vector3, desired: THREE.Vector3) {
  const forward = desired.clone()
  if (forward.lengthSq() < 1e-8) return forearm.clone()
  forward.normalize()
  const bend = forearm.angleTo(forward)
  const maxBend = 1.42
  if (bend > maxBend) forward.copy(forearm).lerp(forward, maxBend / bend).normalize()
  return forward
}

function twistForearm(arm: ArmRig, desiredPalm: THREE.Vector3) {
  const axis = forearmAxis(arm)
  if (axis.lengthSq() < 1e-8) return
  const current = projectOnPlane(palmNormal(arm), axis)
  const target = projectOnPlane(desiredPalm, axis)
  if (current.lengthSq() < 1e-6 || target.lengthSq() < 1e-6) return
  current.normalize()
  target.normalize()
  const twist = THREE.MathUtils.clamp(signedAngle(current, target, axis), -1.25, 1.25)
  applyWorldRotation(arm.forearm, new THREE.Quaternion().setFromAxisAngle(axis, twist))
}

function orientWrist(arm: ArmRig, desiredForward: THREE.Vector3, desiredPalm: THREE.Vector3) {
  const forearm = forearmAxis(arm)
  const forward = limitForward(forearm, desiredForward)
  applyWorldRotation(arm.hand, new THREE.Quaternion().setFromUnitVectors(handForward(arm), forward))

  const palm = projectOnPlane(desiredPalm, forward)
  if (palm.lengthSq() < 1e-4) {
    palm.copy(projectOnPlane(new THREE.Vector3(0, 0.15, 1), forward))
  }
  const current = projectOnPlane(palmNormal(arm), forward)
  if (palm.lengthSq() < 1e-6 || current.lengthSq() < 1e-6) return
  palm.normalize()
  current.normalize()
  const roll = THREE.MathUtils.clamp(signedAngle(current, palm, forward), -0.85, 0.85)
  applyWorldRotation(arm.hand, new THREE.Quaternion().setFromAxisAngle(forward, roll))

  const settled = limitForward(forearmAxis(arm), handForward(arm))
  if (settled.angleTo(handForward(arm)) > 0.02) {
    applyWorldRotation(arm.hand, new THREE.Quaternion().setFromUnitVectors(handForward(arm), settled))
  }
}

function landmarkVector(point: Landmark) {
  return new THREE.Vector3(point.x, point.y, point.z)
}

function shapedJoint(raw: number, openAt: number, closedAt: number, limit: number) {
  const amount = THREE.MathUtils.clamp((raw - openAt) / Math.max(0.05, closedAt - openAt), 0, 1)
  return THREE.MathUtils.clamp(0.03 + amount * (limit - 0.03), 0.02, limit)
}

function proximalFlex(hand: HandObservation, mcpIndex: number, pipIndex: number) {
  const wrist = hand.landmarks[0]
  const middle = hand.landmarks[9]
  const mcp = hand.landmarks[mcpIndex]
  const pip = hand.landmarks[pipIndex]
  const forward = new THREE.Vector3(middle.x - wrist.x, middle.y - wrist.y, middle.z - wrist.z)
  const proximal = new THREE.Vector3(pip.x - mcp.x, pip.y - mcp.y, pip.z - mcp.z)
  if (forward.lengthSq() < 1e-8 || proximal.lengthSq() < 1e-8) return 0
  return forward.normalize().angleTo(proximal.normalize())
}

function fingerSpread(hand: HandObservation, fingerIndex: number) {
  if (fingerIndex === 0) return 0
  const wrist = hand.landmarks[0]
  const middle = hand.landmarks[9]
  const mcp = hand.landmarks[FINGER_TIPS[fingerIndex][0]]
  const base = new THREE.Vector3(middle.x - wrist.x, middle.y - wrist.y, 0)
  const ray = new THREE.Vector3(mcp.x - wrist.x, mcp.y - wrist.y, 0)
  if (base.lengthSq() < 1e-8 || ray.lengthSq() < 1e-8) return 0
  const cross = base.x * ray.y - base.y * ray.x
  const angle = Math.atan2(cross, base.dot(ray))
  const sign = hand.handedness === 'Right' ? 1 : -1
  return THREE.MathUtils.clamp(angle * sign, -0.32, 0.32)
}

function anatomicalJoints(hand: HandObservation) {
  const joints: number[] = []
  const spreads: number[] = []
  FINGER_TIPS.forEach((tips, fingerIndex) => {
    const limits = JOINT_LIMITS[fingerIndex]
    if (fingerIndex === 0) {
      const cmc = jointCurl(
        landmarkVector(hand.landmarks[0]),
        landmarkVector(hand.landmarks[1]),
        landmarkVector(hand.landmarks[2]),
      )
      const mcp = jointCurl(
        landmarkVector(hand.landmarks[1]),
        landmarkVector(hand.landmarks[2]),
        landmarkVector(hand.landmarks[3]),
      )
      const ip = jointCurl(
        landmarkVector(hand.landmarks[2]),
        landmarkVector(hand.landmarks[3]),
        landmarkVector(hand.landmarks[4]),
      )
      joints.push(
        shapedJoint(cmc, 0.35, 1.05, limits[0]),
        shapedJoint(mcp, 0.12, 0.7, limits[1]),
        shapedJoint(ip, 0.08, 0.7, limits[2]),
      )
    } else {
      const mcp = proximalFlex(hand, tips[0], tips[1])
      const pip = jointCurl(
        landmarkVector(hand.landmarks[tips[0]]),
        landmarkVector(hand.landmarks[tips[1]]),
        landmarkVector(hand.landmarks[tips[2]]),
      )
      const dip = jointCurl(
        landmarkVector(hand.landmarks[tips[1]]),
        landmarkVector(hand.landmarks[tips[2]]),
        landmarkVector(hand.landmarks[tips[3]]),
      )
      joints.push(
        shapedJoint(mcp, 0.34, 1.05, limits[0]),
        shapedJoint(pip, 0.12, 1.15, limits[1]),
        shapedJoint(dip, 0.1, 0.85, limits[2]),
      )
    }
    spreads.push(fingerSpread(hand, fingerIndex))
  })

  const fingerMean = (joints[4] + joints[7] + joints[10] + joints[13]) / 4
  if (fingerMean > 0.95) {
    joints[0] = Math.max(joints[0], 0.42)
    joints[1] = Math.max(joints[1], 0.55)
    joints[2] = Math.max(joints[2], 0.4)
  }
  return { joints, spreads }
}

function smoothValues(previous: number[] | undefined, next: number[], alpha: number) {
  if (!previous || previous.length !== next.length) return next.slice()
  return next.map((value, index) => previous[index] + (value - previous[index]) * alpha)
}

function applyFingerJoints(arm: ArmRig, joints: number[], spreads: number[]) {
  arm.fingers.forEach((finger, fingerIndex) => {
    finger.bones.forEach((joint, jointIndex) => {
      const curl = joints[fingerIndex * 3 + jointIndex] ?? 0.06
      joint.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(CURL_AXIS, curl))
      if (jointIndex === 0 && fingerIndex > 0) {
        const spread = THREE.MathUtils.clamp(spreads[fingerIndex] ?? 0, -0.22, 0.22)
        joint.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(SPREAD_AXIS, spread * 0.55 * arm.palmSign))
      }
      joint.updateWorldMatrix(false, true)
    })
  })
}

function landmarkForward(hand: HandObservation) {
  const wrist = hand.landmarks[0]
  const middle = hand.landmarks[9]
  const forward = new THREE.Vector3(middle.x - wrist.x, wrist.y - middle.y, (wrist.z - middle.z) * 0.85)
  if (forward.lengthSq() < 1e-6) forward.set(0, 1, 0.15)
  return forward.normalize()
}

function landmarkPalm(hand: HandObservation) {
  const wrist = hand.landmarks[0]
  const index = hand.landmarks[5]
  const middle = hand.landmarks[9]
  const pinky = hand.landmarks[17]
  const forward = new THREE.Vector3(middle.x - wrist.x, wrist.y - middle.y, wrist.z - middle.z)
  const across = new THREE.Vector3(index.x - pinky.x, pinky.y - index.y, pinky.z - index.z)
  if (forward.lengthSq() < 1e-8 || across.lengthSq() < 1e-8) return new THREE.Vector3(0, 0.15, 1)
  forward.normalize()
  across.normalize()
  const sign = hand.handedness === 'Right' ? 1 : -1
  const palm = new THREE.Vector3().crossVectors(forward, across).multiplyScalar(sign)
  if (palm.lengthSq() < 1e-6) return new THREE.Vector3(0, 0.1, 1)
  palm.normalize()
  return palm
}

function palmFromLandmarks(hand: HandObservation, gloss: string) {
  const palm = landmarkPalm(hand)
  if (palm.lengthSq() > 0.2) return palm
  if (gloss === 'YARDIM' && hand.handedness === 'Left') return new THREE.Vector3(0.05, 0.92, 0.28)
  if (gloss === 'TEŞEKKÜRLER' || gloss === 'MERHABA' || gloss === 'HOŞÇAKAL') {
    return new THREE.Vector3(hand.handedness === 'Right' ? -0.08 : 0.08, 0.06, 1)
  }
  return palm
}

function studioBackground() {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (!context) return new THREE.Color(0x0b1424)
  const gradient = context.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#3a5278')
  gradient.addColorStop(0.38, '#1a2c4a')
  gradient.addColorStop(1, '#070d18')
  context.fillStyle = gradient
  context.fillRect(0, 0, 32, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function tuneMaterial(material: THREE.Material) {
  if (!(material instanceof THREE.MeshStandardMaterial)) return
  const skin = /head|body|skin|face/i.test(material.name)
  material.metalness = 0.01
  material.roughness = skin ? 0.62 : Math.min(0.74, Math.max(0.5, material.roughness || 0.6))
  material.envMapIntensity = skin ? 0.38 : 0.34
  material.needsUpdate = true
}

function emergencyGloss(gloss: string) {
  return gloss === 'YARDIM' || gloss === 'ACİL' || gloss === 'TEHLİKE' || gloss === 'KAZA' || gloss === 'POLİS'
}

function dampPoint(state: SmoothPoint, target: THREE.Vector3, dt: number, omega: number) {
  const step = Math.min(dt, 0.033)
  const ax = (target.x - state.x) * omega * omega - 2 * omega * state.vx
  const ay = (target.y - state.y) * omega * omega - 2 * omega * state.vy
  const az = (target.z - state.z) * omega * omega - 2 * omega * state.vz
  state.vx += ax * step
  state.vy += ay * step
  state.vz += az * step
  state.x += state.vx * step
  state.y += state.vy * step
  state.z += state.vz * step
  return new THREE.Vector3(state.x, state.y, state.z)
}

export const HumanAvatar3D = forwardRef<HumanAvatarHandle, HumanAvatar3DProps>(function HumanAvatar3D(
  { onFail, framing = 'hands' },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const apiRef = useRef<HumanAvatarHandle | null>(null)
  const framingRef = useRef(framing)
  useEffect(() => {
    framingRef.current = framing
  }, [framing])

  useImperativeHandle(ref, () => ({
    render: (frame, face, time, gloss, motion) => apiRef.current?.render(frame, face, time, gloss, motion),
  }))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const mobile = isMobileClient()
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !mobile,
        alpha: false,
        powerPreference: mobile ? 'low-power' : 'high-performance',
      })
    } catch {
      onFail()
      return
    }
    if (!renderer.getContext()) {
      renderer.dispose()
      onFail()
      return
    }

    renderer.setPixelRatio(cappedPixelRatio())
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap

    const scene = new THREE.Scene()
    const background = studioBackground()
    scene.background = background
    const pmrem = new THREE.PMREMGenerator(renderer)
    const environment = pmrem.fromScene(new RoomEnvironment(), mobile ? 0.08 : 0.04).texture
    scene.environment = environment
    scene.environmentIntensity = 0.58

    const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.05, 20)
    camera.position.set(0, 1.42, 1.72)
    camera.lookAt(0, 1.38, 0)

    scene.add(new THREE.AmbientLight(0xffe8d6, 0.28))
    scene.add(new THREE.HemisphereLight(0xffe4cc, 0x1a2740, 0.46))
    const key = new THREE.DirectionalLight(0xffe2c4, 1.55)
    key.position.set(1.05, 2.2, 2.15)
    key.castShadow = true
    key.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xd7e6ff, 0.62)
    fill.position.set(-1.65, 1.4, 1.55)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xb9e7ff, 1.35)
    rim.position.set(-0.45, 1.85, -1.45)
    scene.add(rim)
    const rimWarm = new THREE.DirectionalLight(0xffd0a4, 0.92)
    rimWarm.position.set(1.25, 1.55, -1.05)
    scene.add(rimWarm)
    const handFill = new THREE.SpotLight(0xfff1e4, 2.4, 4.2, Math.PI / 4.4, 0.48, 1.1)
    handFill.position.set(0.02, 1.46, 1.48)
    handFill.target.position.set(0, 1.22, 0.26)
    scene.add(handFill)
    scene.add(handFill.target)
    const handKey = new THREE.PointLight(0xffe6d4, 1.15, 2.1, 1.5)
    handKey.position.set(0, 1.28, 0.88)
    scene.add(handKey)

    const resize = () => {
      const width = canvas.clientWidth || 480
      const height = canvas.clientHeight || 360
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let disposed = false
    let frameId = 0
    const rest = new Map<THREE.Bone, THREE.Quaternion>()
    const driven: THREE.Bone[] = []
    let morphMeshes: MorphMesh[] = []
    let leftArm: ArmRig | null = null
    let rightArm: ArmRig | null = null
    let spine: THREE.Bone | null = null
    let chest: THREE.Bone | null = null
    let neck: THREE.Bone | null = null
    let head: THREE.Bone | null = null
    let lastTime = 0
    const solved = new Map<THREE.Bone, THREE.Quaternion>()
    const smoothedJoints = new Map<'Left' | 'Right', number[]>()
    const smoothedSpreads = new Map<'Left' | 'Right', number[]>()
    const wristState = new Map<'Left' | 'Right', SmoothPoint>()
    const landmarkEuro = new OneEuro(1.05, 0.02, 1)
    const poseEuro = new OneEuro(1.2, 0.012, 1)
    const cameraLook = new THREE.Vector3(0, 1.3, 0.08)
    let cameraReady = false
    let holdStarted = 0
    const portraitCam = {
      position: new THREE.Vector3(0, 1.42, 1.72),
      lookAt: new THREE.Vector3(0, 1.38, 0.04),
      fov: 30,
    }
    const handsCam = {
      position: new THREE.Vector3(0, 1.3, 1.18),
      lookAt: new THREE.Vector3(0, 1.26, 0.08),
      fov: 28,
    }

    const applyFraming = (dt: number, handLift = 0) => {
      const shot = framingRef.current === 'portrait' ? portraitCam : handsCam
      const pull = framingRef.current === 'hands' ? THREE.MathUtils.clamp(handLift, 0, 0.28) : 0
      const targetPosition = shot.position.clone()
      targetPosition.z += pull
      targetPosition.y += pull * 0.15
      const follow = cameraReady ? 1 - Math.exp(-5.2 * dt) : 1
      camera.position.lerp(targetPosition, follow)
      cameraLook.lerp(shot.lookAt, follow)
      camera.fov += (shot.fov - camera.fov) * follow
      camera.lookAt(cameraLook)
      camera.updateProjectionMatrix()
      cameraReady = true
    }

    const remember = (joint: THREE.Bone) => {
      rest.set(joint, joint.quaternion.clone())
      driven.push(joint)
    }

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    loader.load(
      publicAsset('avatar.glb'),
      (gltf) => {
        if (disposed) return
        const root = gltf.scene
        root.updateMatrixWorld(true)
        root.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.castShadow = true
            object.receiveShadow = true
            object.frustumCulled = false
            const mesh = object as MorphMesh
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) morphMeshes.push(mesh)
            const materials = Array.isArray(object.material) ? object.material : [object.material]
            materials.forEach(tuneMaterial)
          }
          if ((object as THREE.Bone).isBone) remember(object as THREE.Bone)
        })

        try {
          leftArm = makeArm(root, 'R', 'Left')
          rightArm = makeArm(root, 'L', 'Right')
          spine = bone(root, 'Bip01_Spine2')
          chest = (root.getObjectByName('Bip01_Spine1') as THREE.Bone | null) ?? spine
          neck = bone(root, 'Bip01_Neck')
          head = bone(root, 'Bip01_Head')
        } catch {
          onFail()
          return
        }

        const box = new THREE.Box3().setFromObject(root)
        const top = box.max.y + 0.14
        const bottom = 0.74
        const mid = (top + bottom) / 2
        const half = (top - bottom) / 2
        const distance = half / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
        portraitCam.position.set(0, mid + 0.01, distance + 0.08)
        portraitCam.lookAt.set(0, mid - 0.02, 0.04)
        const handsTop = box.max.y + 0.04
        const leftHandY = worldPos(leftArm.hand).y
        const rightHandY = worldPos(rightArm.hand).y
        const handsBottom = Math.min(leftHandY, rightHandY) - 0.42
        const handsMid = (handsTop + handsBottom) / 2
        const handsHalf = (handsTop - handsBottom) / 2
        const handsDistance = handsHalf / Math.tan(THREE.MathUtils.degToRad(28) / 2)
        handsCam.fov = 28
        handsCam.position.set(0, handsMid, handsDistance * 1.06)
        handsCam.lookAt.set(0, handsMid - 0.03, 0.1)
        applyFraming(1 / 60)
        scene.add(root)

        const applyWorldEuler = (joint: THREE.Bone, x: number, y: number, z: number) => {
          applyWorldRotation(joint, new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')))
        }

        const posePoint = (pose: Landmark[] | undefined, index: number) => {
          const point = pose?.[index]
          if (!visible(point)) return null
          return {
            x: poseEuro.filter(`p${index}x`, point.x, performance.now() / 1000),
            y: poseEuro.filter(`p${index}y`, point.y, performance.now() / 1000),
            z: poseEuro.filter(`p${index}z`, point.z, performance.now() / 1000),
            visibility: point.visibility,
          }
        }

        const driveArm = (
          arm: ArmRig,
          frame: FrameObservation,
          poseIndex: { elbow: number; wrist: number },
          gloss: string,
          dt: number,
        ) => {
          const rawHand = handBySide(frame.hands, arm.side)
          const relaxed = !rawHand
          let hand: HandObservation | null = null
          if (rawHand) {
            const now = performance.now() / 1000
            const landmarks = rawHand.landmarks.map((point, index) => ({
              x: landmarkEuro.filter(`${arm.side}${index}x`, point.x, now),
              y: landmarkEuro.filter(`${arm.side}${index}y`, point.y, now),
              z: landmarkEuro.filter(`${arm.side}${index}z`, point.z, now),
              visibility: point.visibility,
            }))
            hand = { ...rawHand, landmarks }
          } else {
            smoothedJoints.delete(arm.side)
            smoothedSpreads.delete(arm.side)
            landmarkEuro.forget(arm.side)
          }

          const shoulder = worldPos(arm.upper)
          const idleWrist = new THREE.Vector3(arm.outward * 0.15, 1.06, 0.22)
          const wristSource = hand?.landmarks[0] ?? null
          const rawTarget = relaxed || !wristSource ? idleWrist : toBody(wristSource)
          const clamped = clampWrist(rawTarget.clone(), shoulder, arm.upperLen + arm.lowerLen)
          const state = wristState.get(arm.side) ?? {
            x: clamped.x,
            y: clamped.y,
            z: clamped.z,
            vx: 0,
            vy: 0,
            vz: 0,
          }
          const wristTarget = clampWrist(dampPoint(state, clamped, dt, 8.4), shoulder, arm.upperLen + arm.lowerLen)
          wristState.set(arm.side, state)

          const elbowHint = posePoint(frame.pose?.landmarks, poseIndex.elbow)
          const pole = shoulder.clone().add(new THREE.Vector3(arm.outward * 0.24, -0.5, -0.04))
          if (elbowHint && !relaxed) {
            const hint = toBody(elbowHint)
            hint.z = Math.max(hint.z, 0)
            pole.lerp(hint, 0.18)
          }
          const elbow = solveElbow(shoulder, wristTarget, arm.upperLen, arm.lowerLen, pole)
          const lift = THREE.MathUtils.clamp((wristTarget.y - 1.16) * 0.28, 0, 0.1)
          applyWorldEuler(arm.clavicle, -lift * 0.35, 0, arm.outward * lift)
          aimBone(arm.upper, arm.forearm, elbow)
          aimBone(arm.forearm, arm.hand, wristTarget)

          if (relaxed || !hand) {
            const palm = new THREE.Vector3(-arm.outward * 0.82, -0.12, 0.42)
            const forward = new THREE.Vector3(arm.outward * 0.05, -0.94, 0.28)
            twistForearm(arm, palm)
            orientWrist(arm, forward, palm)
            applyFingerJoints(arm, IDLE_JOINTS, [0, 0, 0, 0, 0])
            return
          }

          const forward = landmarkForward(hand)
          const palm = palmFromLandmarks(hand, gloss)
          twistForearm(arm, palm)
          orientWrist(arm, forward, palm)
          const measured = anatomicalJoints(hand)
          const joints = smoothValues(smoothedJoints.get(arm.side), measured.joints, 0.46)
          const spreads = smoothValues(smoothedSpreads.get(arm.side), measured.spreads, 0.4)
          smoothedJoints.set(arm.side, joints)
          smoothedSpreads.set(arm.side, spreads)
          applyFingerJoints(arm, joints, spreads)
        }

        apiRef.current = {
          render: (frame, face, time, gloss = '', motion) => {
            if (!leftArm || !rightArm || !spine || !neck || !head) return
            const dt = lastTime === 0 ? 1 / 60 : THREE.MathUtils.clamp(time - lastTime, 0.001, 0.05)
            lastTime = time
            const follow = 1 - Math.exp(-9 * dt)
            const displayed = driven.map((joint) => joint.quaternion.clone())
            const urgent = emergencyGloss(gloss)
            const holding = motion?.phase === 'hold'

            for (const joint of driven) joint.quaternion.copy(rest.get(joint)!)
            scene.updateMatrixWorld(true)

            const breath = Math.sin(time * 1.15)
            const sway = Math.sin(time * 0.55) * (urgent ? 0.005 : 0.012)
            if (holding && holdStarted === 0) holdStarted = time
            if (!holding) holdStarted = 0
            const leftLift = wristState.get('Left')?.y ?? 1.06
            const rightLift = wristState.get('Right')?.y ?? 1.06
            const activeLift = Math.max(leftLift, rightLift)
            const shoulderFollow = THREE.MathUtils.clamp((activeLift - 1.12) * 0.22, 0, 0.08)
            const sideFollow = THREE.MathUtils.clamp((rightLift - leftLift) * 0.18, -0.05, 0.05)
            const questionLean = face === 'question' ? 0.045 : 0
            const lean = urgent ? 0.02 : gloss === 'YARDIM' ? 0.04 : 0
            applyWorldEuler(spine, breath * (urgent ? 0.008 : 0.018) + lean + questionLean, sway + sideFollow, shoulderFollow * 0.15)
            if (chest && chest !== spine) {
              applyWorldEuler(chest, breath * 0.012 + shoulderFollow * 0.35, sideFollow * 0.6, 0)
            }
            applyWorldEuler(neck, breath * 0.007, sway * 0.3, 0)

            driveArm(leftArm, frame, { elbow: 13, wrist: 15 }, gloss, dt)
            driveArm(rightArm, frame, { elbow: 14, wrist: 16 }, gloss, dt)

            const poseHead = posePoint(frame.pose?.landmarks, 0)
            const look = poseHead ? THREE.MathUtils.clamp((poseHead.x - 0.5) * 0.18, -0.04, 0.04) : 0
            const gaze = Math.sin(time * 0.37) * 0.012
            const nodWave = holding && holdStarted > 0 ? Math.sin(Math.min(1, (time - holdStarted) / 0.48) * Math.PI) : 0
            const nod =
              face === 'nod' || gloss === 'EVET' || gloss === 'TEŞEKKÜRLER' || gloss === 'MERHABA' || gloss === 'HOŞÇAKAL'
                ? nodWave * 0.07
                : face === 'question'
                  ? 0.035
                  : 0
            const shake = face === 'shake' || gloss === 'HAYIR' ? Math.sin(time * 4.2) * (holding ? 0.07 : 0.035) : 0
            const tilt = gloss === 'MERHABA' || gloss === 'HOŞÇAKAL' ? 0.04 : 0
            applyWorldEuler(head, nod + breath * 0.006 + (face === 'question' ? 0.028 : 0), shake + look + gaze, tilt)

            for (const joint of driven) solved.set(joint, joint.quaternion.clone())
            driven.forEach((joint, index) => {
              joint.quaternion.copy(displayed[index])
              const target = solved.get(joint)
              if (target) joint.quaternion.slerp(target, follow)
            })

            const lowestHand = Math.min(leftLift, rightLift)
            const handLift = Math.max(0, activeLift - 1.36) + Math.max(0, 1.02 - lowestHand)
            applyFraming(dt, handLift)

            const blinkPhase = time % 4.2
            const blink = blinkPhase > 3.96 ? Math.sin(((blinkPhase - 3.96) / 0.2) * Math.PI) : 0
            const smile = face === 'smile' || gloss === 'MERHABA' || gloss === 'HOŞÇAKAL' || gloss === 'TEŞEKKÜRLER' ? 0.72 : 0.12
            const brow = face === 'question' ? 0.9 : urgent ? 0.18 : 0
            setMorph(morphMeshes, 'AK_09_EyeBlinkLeft', blink)
            setMorph(morphMeshes, 'AK_10_EyeBlinkRight', blink)
            setMorph(morphMeshes, 'AK_44_MouthSmileLeft', smile)
            setMorph(morphMeshes, 'AK_45_MouthSmileRight', smile)
            setMorph(morphMeshes, 'AK_07_CheekSquintLeft', smile * 0.34)
            setMorph(morphMeshes, 'AK_08_CheekSquintRight', smile * 0.34)
            setMorph(morphMeshes, 'AU_06_CheekRaiser', smile * 0.38)
            setMorph(morphMeshes, 'AK_03_BrowInnerUp', brow)
            setMorph(morphMeshes, 'AK_04_BrowOuterUpLeft', brow)
            setMorph(morphMeshes, 'AK_05_BrowOuterUpRight', brow)
            setMorph(morphMeshes, 'AU_01_InnerBrowRaiser', brow * 0.75)
            setMorph(morphMeshes, 'AU_02_OuterBrowRaiser', brow * 0.6)
            setMorph(morphMeshes, 'AK_21_EyeWideLeft', face === 'question' ? 0.18 : 0)
            setMorph(morphMeshes, 'AK_22_EyeWideRight', face === 'question' ? 0.18 : 0)
            setMorph(morphMeshes, 'AK_01_BrowDownLeft', urgent ? 0.22 : 0)
            setMorph(morphMeshes, 'AK_02_BrowDownRight', urgent ? 0.22 : 0)

            if (!document.hidden) renderer.render(scene, camera)
          },
        }
      },
      undefined,
      () => {
        if (!disposed) onFail()
      },
    )

    const drawIdle = () => {
      if (document.hidden) {
        frameId = 0
        return
      }
      if (!apiRef.current) {
        applyFraming(1 / 60)
        renderer.render(scene, camera)
      }
      frameId = window.requestAnimationFrame(drawIdle)
    }
    const onVisibility = () => {
      if (document.hidden) {
        if (frameId) window.cancelAnimationFrame(frameId)
        frameId = 0
        return
      }
      if (!frameId && !disposed) frameId = window.requestAnimationFrame(drawIdle)
    }
    document.addEventListener('visibilitychange', onVisibility)
    frameId = window.requestAnimationFrame(drawIdle)

    return () => {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      window.cancelAnimationFrame(frameId)
      apiRef.current = null
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const material = object.material
          if (Array.isArray(material)) material.forEach((item) => item.dispose())
          else material.dispose()
        }
      })
      environment.dispose()
      pmrem.dispose()
      if (background instanceof THREE.Texture) background.dispose()
      renderer.dispose()
    }
  }, [onFail])


  return <canvas ref={canvasRef} className="avatar-canvas" aria-label="3D işaret dili sunucusu" />
})
