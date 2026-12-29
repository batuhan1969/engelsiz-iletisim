import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

const { buildHand } = await server.ssrLoadModule('/src/data/synthetic.ts')
const { mirrorSigningFrame } = await server.ssrLoadModule('/src/vision/handedness.ts')
const { extractSequenceFeatures } = await server.ssrLoadModule('/src/ml/features.ts')
const { samplesToFeatures } = await server.ssrLoadModule('/src/ml/dataset.ts')
const { trainKnn, predictKnn } = await server.ssrLoadModule('/src/ml/knn.ts')
const { predictFrames } = await server.ssrLoadModule('/src/ml/inference.ts')
const { expandDataset } = await server.ssrLoadModule('/src/ml/augment.ts')

const OPEN = [0.08, 0.05, 0.05, 0.06, 0.08]
const FIST = [0.72, 0.92, 0.94, 0.93, 0.9]

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function rightHandFrame(wristX, wristY, curls, spread) {
  return {
    timestamp: 0,
    hands: [
      buildHand(
        { wristX, wristY, scale: 0.18, rotation: 0.05, curls, spread },
        'Right',
      ),
    ],
    pose: null,
  }
}

function sample(id, label, frame) {
  return {
    id,
    label,
    kind: 'static',
    createdAt: '2026-12-21T00:00:00.000Z',
    source: 'camera',
    frames: [frame],
    handednessSpace: 'subject',
  }
}

const helloRight = rightHandFrame(0.34, 0.56, OPEN, 0.8)
const yesRight = rightHandFrame(0.38, 0.5, FIST, 0.05)
const helloLeft = mirrorSigningFrame(helloRight)

assert(helloRight.hands[0].handedness === 'Right', 'training frame is a right hand')
assert(helloLeft.hands[0].handedness === 'Left', 'mirrored frame is a left hand')
assert(helloLeft.hands[0].landmarks[0].x > 0.5, 'mirrored left wrist sits on the image right')

const trained = [
  sample('hello-right', 'Merhaba', helloRight),
  sample('yes-right', 'Evet', yesRight),
]
const knn = trainKnn(samplesToFeatures(trained), ['Merhaba', 'Evet'])
const classifier = { knn, mlp: null, preferred: 'knn' }

const direct = predictKnn(knn, extractSequenceFeatures([helloLeft]))
const invariant = await predictFrames(classifier, [helloLeft])
const original = await predictFrames(classifier, [helloRight])

assert(original.label === 'Merhaba', `right-hand input should stay Merhaba, got ${original.label}`)
assert(original.confidence >= 0.9, `right-hand confidence too low: ${original.confidence}`)
assert(
  direct.label !== 'Merhaba' || direct.confidence < 0.9,
  `unmirrored left-hand scoring should not already be a confident Merhaba match (${direct.label} ${direct.confidence})`,
)
assert(invariant.label === 'Merhaba', `mirrored left-hand input should be Merhaba, got ${invariant.label}`)
assert(invariant.confidence >= 0.9, `mirrored left-hand confidence too low: ${invariant.confidence}`)

const expanded = expandDataset(trained, 1, () => 0.5)
assert(expanded.length === trained.length * 2, 'training expansion should add one mirror copy per sample')
assert(
  expanded.some((item) => item.id === 'hello-right-mirror' && item.frames[0].hands[0].handedness === 'Left'),
  'mirror copy should swap the right hand to the left hand',
)

const mirroredModel = trainKnn(samplesToFeatures(expanded), ['Merhaba', 'Evet'])
const trainedMirror = predictKnn(mirroredModel, extractSequenceFeatures([helloLeft]))
assert(trainedMirror.label === 'Merhaba', 'mirror-augmented model should recognize the left-hand sign')
assert(trainedMirror.confidence >= 0.9, `mirror-augmented confidence too low: ${trainedMirror.confidence}`)

await server.close()
console.log(
  JSON.stringify(
    {
      directLeft: { label: direct.label, confidence: Number(direct.confidence.toFixed(3)) },
      invariantLeft: { label: invariant.label, confidence: Number(invariant.confidence.toFixed(3)) },
      rightHand: { label: original.label, confidence: Number(original.confidence.toFixed(3)) },
      augmentedLeft: { label: trainedMirror.label, confidence: Number(trainedMirror.confidence.toFixed(3)) },
      expandedCount: expanded.length,
    },
    null,
    2,
  ),
)
