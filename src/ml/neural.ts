import type { LayersModel } from '@tensorflow/tfjs'
import type { Prediction, TrainMetrics } from '../types'
import { shuffleInPlace, type LabeledFeatures } from './dataset'

export type NeuralModel = {
  kind: 'mlp'
  labels: string[]
  model: LayersModel
}

type TfModule = typeof import('@tensorflow/tfjs')

let tfPromise: Promise<TfModule> | null = null

export async function loadTensorflow(): Promise<TfModule> {
  if (!tfPromise) {
    tfPromise = import('@tensorflow/tfjs')
  }
  return tfPromise
}

function encodeLabels(items: LabeledFeatures[], labels: string[]): { xs: number[][]; ys: number[][] } {
  const index = new Map(labels.map((label, i) => [label, i]))
  const xs: number[][] = []
  const ys: number[][] = []

  for (const item of items) {
    const labelIndex = index.get(item.label)
    if (labelIndex === undefined) continue
    xs.push(Array.from(item.features))
    const row = Array.from({ length: labels.length }, () => 0)
    row[labelIndex] = 1
    ys.push(row)
  }

  return { xs, ys }
}

export async function trainMlp(
  items: LabeledFeatures[],
  labels: string[],
  onEpoch?: (entry: TrainMetrics['history'][number]) => void,
): Promise<{ model: NeuralModel; metrics: Omit<TrainMetrics, 'sampleCount' | 'augmentedCount' | 'trainedAt'> }> {
  if (labels.length < 2) {
    throw new Error('Sinir ağı için en az iki etiket gerekir.')
  }
  if (items.length < 4) {
    throw new Error('Sinir ağı için en az dört örnek gerekir.')
  }

  const tf = await loadTensorflow()
  const shuffled = shuffleInPlace([...items])
  const split = Math.max(1, Math.floor(shuffled.length * 0.2))
  const valItems = shuffled.slice(0, split)
  const trainItems = shuffled.slice(split)
  const train = encodeLabels(trainItems.length > 0 ? trainItems : shuffled, labels)
  const validation = encodeLabels(valItems.length > 0 ? valItems : shuffled, labels)

  const xs = tf.tensor2d(train.xs)
  const ys = tf.tensor2d(train.ys)
  const valXs = tf.tensor2d(validation.xs)
  const valYs = tf.tensor2d(validation.ys)

  const model = tf.sequential()
  model.add(
    tf.layers.dense({
      inputShape: [items[0].features.length],
      units: 128,
      activation: 'relu',
    }),
  )
  model.add(tf.layers.dropout({ rate: 0.25 }))
  model.add(tf.layers.dense({ units: 64, activation: 'relu' }))
  model.add(tf.layers.dense({ units: labels.length, activation: 'softmax' }))
  model.compile({
    optimizer: tf.train.adam(0.001),
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
  })

  const history: TrainMetrics['history'] = []
  const epochs = items.length < 20 ? 28 : 42

  try {
    await model.fit(xs, ys, {
      epochs,
      batchSize: Math.min(16, train.xs.length),
      validationData: [valXs, valYs],
      shuffle: true,
      callbacks: {
        onEpochEnd: async (epoch, logs) => {
          const entry = {
            epoch: epoch + 1,
            loss: logs?.loss ?? 0,
            accuracy: logs?.acc ?? logs?.accuracy ?? 0,
            valAccuracy: logs?.val_acc ?? logs?.val_accuracy ?? 0,
          }
          history.push(entry)
          onEpoch?.(entry)
          await tf.nextFrame()
        },
      },
    })
  } finally {
    xs.dispose()
    ys.dispose()
    valXs.dispose()
    valYs.dispose()
  }

  const last = history[history.length - 1]
  return {
    model: { kind: 'mlp', labels, model },
    metrics: {
      kind: 'mlp',
      epochs,
      trainAccuracy: last?.accuracy ?? 0,
      valAccuracy: last?.valAccuracy ?? 0,
      finalLoss: last?.loss ?? 0,
      labels,
      history,
    },
  }
}

export async function predictMlp(neural: NeuralModel, features: Float32Array): Promise<Prediction> {
  const tf = await loadTensorflow()
  const input = tf.tensor2d([Array.from(features)])
  const output = neural.model.predict(input)
  const tensor = Array.isArray(output) ? output[0] : output
  const values = Array.from(await tensor.data())
  input.dispose()
  tensor.dispose()

  const scores = neural.labels
    .map((label, index) => ({ label, score: values[index] ?? 0 }))
    .sort((a, b) => b.score - a.score)

  return {
    label: scores[0]?.label ?? '',
    confidence: scores[0]?.score ?? 0,
    scores,
  }
}

export async function saveMlp(neural: NeuralModel): Promise<void> {
  await neural.model.save('indexeddb://engelsiz-tid-mlp')
}

export async function loadMlp(labels: string[]): Promise<NeuralModel | null> {
  try {
    const tf = await loadTensorflow()
    const model = await tf.loadLayersModel('indexeddb://engelsiz-tid-mlp')
    return { kind: 'mlp', labels, model }
  } catch {
    return null
  }
}

export function disposeMlp(neural: NeuralModel | null): void {
  neural?.model.dispose()
}
