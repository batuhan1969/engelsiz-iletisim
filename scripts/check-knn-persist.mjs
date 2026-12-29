import { createServer } from 'vite'

const memory = new Map()
globalThis.localStorage = {
  getItem(key) {
    return memory.has(key) ? memory.get(key) : null
  },
  setItem(key, value) {
    memory.set(String(key), String(value))
  },
  removeItem(key) {
    memory.delete(key)
  },
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

const { buildHand } = await server.ssrLoadModule('/src/data/synthetic.ts')
const { samplesToFeatures } = await server.ssrLoadModule('/src/ml/dataset.ts')
const { trainKnn, predictKnn } = await server.ssrLoadModule('/src/ml/knn.ts')
const { expandDatasetDeterministic } = await server.ssrLoadModule('/src/ml/augment.ts')
const { trainPipeline } = await server.ssrLoadModule('/src/ml/train.ts')
const { extractSequenceFeatures } = await server.ssrLoadModule('/src/ml/features.ts')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const OPEN = [0.08, 0.05, 0.05, 0.06, 0.08]
const FIST = [0.72, 0.92, 0.94, 0.93, 0.9]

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

function rebuildKnn(samples, labels, multiplier) {
  const expanded = expandDatasetDeterministic(samples, multiplier)
  const usedLabels = labels.filter((label) => samples.some((item) => item.label === label))
  return trainKnn(samplesToFeatures(expanded), usedLabels)
}

function fingerprint(model) {
  return model.items.map((item) => `${item.sampleId}:${item.label}:${Array.from(item.features).join(',')}`).join('|')
}

const samples = [
  sample('hello-1', 'Merhaba', rightHandFrame(0.34, 0.56, OPEN, 0.8)),
  sample('hello-2', 'Merhaba', rightHandFrame(0.35, 0.55, OPEN, 0.78)),
  sample('yes-1', 'Evet', rightHandFrame(0.38, 0.5, FIST, 0.05)),
  sample('yes-2', 'Evet', rightHandFrame(0.37, 0.51, FIST, 0.08)),
]
const labels = ['Merhaba', 'Evet']
const multiplier = 5

const trained = await trainPipeline({
  samples,
  labels,
  multiplier,
  modelKind: 'knn',
})

assert(trained.mlp === null, 'k-NN training should not produce an MLP')
assert(trained.knn.items.length === samples.length * multiplier * 2, 'trained k-NN should include augmentation and mirrors')

const storedMeta = {
  ...trained.metrics,
  labelCount: trained.metrics.labels.length,
  augmentMultiplier: multiplier,
}
localStorage.setItem('engelsiz.modelMeta', JSON.stringify(storedMeta))

const restoredRaw = localStorage.getItem('engelsiz.modelMeta')
assert(restoredRaw, 'engelsiz.modelMeta should be saved for k-NN training')
const restoredMeta = JSON.parse(restoredRaw)
assert(restoredMeta.kind === 'knn', 'saved modelMeta should record knn mode')
assert(restoredMeta.sampleCount === samples.length, 'saved modelMeta should record sample count')
assert(restoredMeta.labelCount === labels.length, 'saved modelMeta should record label count')
assert(typeof restoredMeta.trainedAt === 'string' && restoredMeta.trainedAt.length > 0, 'saved modelMeta should record trainedAt')

const reloaded = rebuildKnn(samples, labels, restoredMeta.augmentMultiplier)
assert(fingerprint(reloaded) === fingerprint(trained.knn), 'reloaded k-NN items should match the trained model')

const rawReload = trainKnn(samplesToFeatures(samples), labels)
assert(rawReload.items.length !== trained.knn.items.length, 'raw reload without augmentation should not match training')

const helloFeatures = extractSequenceFeatures(samples[0].frames)
const yesFeatures = extractSequenceFeatures(samples[2].frames)
const trainedHello = predictKnn(trained.knn, helloFeatures)
const reloadedHello = predictKnn(reloaded, helloFeatures)
const trainedYes = predictKnn(trained.knn, yesFeatures)
const reloadedYes = predictKnn(reloaded, yesFeatures)

assert(trainedHello.label === 'Merhaba', `trained model should recognize Merhaba, got ${trainedHello.label}`)
assert(reloadedHello.label === trainedHello.label, 'reloaded model should keep the Merhaba prediction')
assert(trainedYes.label === 'Evet', `trained model should recognize Evet, got ${trainedYes.label}`)
assert(reloadedYes.label === trainedYes.label, 'reloaded model should keep the Evet prediction')
assert(
  Math.abs(reloadedHello.confidence - trainedHello.confidence) < 1e-9,
  'reloaded Merhaba confidence should match training',
)

await server.close()
console.log(
  JSON.stringify(
    {
      meta: {
        kind: restoredMeta.kind,
        sampleCount: restoredMeta.sampleCount,
        labelCount: restoredMeta.labelCount,
        trainedAt: restoredMeta.trainedAt,
        augmentMultiplier: restoredMeta.augmentMultiplier,
      },
      trainedItems: trained.knn.items.length,
      reloadedItems: reloaded.items.length,
      hello: { label: reloadedHello.label, confidence: Number(reloadedHello.confidence.toFixed(3)) },
      yes: { label: reloadedYes.label, confidence: Number(reloadedYes.confidence.toFixed(3)) },
    },
    null,
    2,
  ),
)
