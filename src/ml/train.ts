import { yieldToUi } from '../device'
import type { AugmentMultiplier, ModelKind, SkeletonSample, TrainMetrics } from '../types'
import { expandDatasetAsync, createSeededRng, knnAugmentSeed } from './augment'
import { samplesToFeaturesAsync, uniqueLabels } from './dataset'
import { evaluateKnnAsync, trainKnn, type KnnModel } from './knn'
import { loadTensorflow, trainMlp, type NeuralModel } from './neural'

export type TrainedBundle = {
  knn: KnnModel
  mlp: NeuralModel | null
  metrics: TrainMetrics
}

export async function trainPipeline(options: {
  samples: SkeletonSample[]
  labels: string[]
  multiplier: AugmentMultiplier
  modelKind: ModelKind
  onEpoch?: (entry: TrainMetrics['history'][number]) => void
}): Promise<TrainedBundle> {
  const labels = uniqueLabels(options.samples, options.labels).filter((label) =>
    options.samples.some((sample) => sample.label === label),
  )

  if (labels.length < 2) {
    throw new Error('Eğitim için en az iki farklı işaret etiketi ve örnek gerekir.')
  }

  await yieldToUi()
  const expanded = await expandDatasetAsync(
    options.samples,
    options.multiplier,
    createSeededRng(knnAugmentSeed(options.samples, options.multiplier)),
  )
  const items = await samplesToFeaturesAsync(expanded)
  await yieldToUi()
  const knn = trainKnn(items, labels)
  const knnAccuracy = await evaluateKnnAsync(knn, await samplesToFeaturesAsync(options.samples))
  await yieldToUi()

  if (options.modelKind === 'mlp') {
    await loadTensorflow()
    await yieldToUi()
  }

  if (options.modelKind === 'knn') {
    return {
      knn,
      mlp: null,
      metrics: {
        kind: 'knn',
        epochs: 1,
        trainAccuracy: knnAccuracy,
        valAccuracy: knnAccuracy,
        finalLoss: 1 - knnAccuracy,
        sampleCount: options.samples.length,
        augmentedCount: expanded.length,
        labels,
        history: [{ epoch: 1, loss: 1 - knnAccuracy, accuracy: knnAccuracy, valAccuracy: knnAccuracy }],
        trainedAt: new Date().toISOString(),
      },
    }
  }

  const trained = await trainMlp(items, labels, options.onEpoch)
  return {
    knn,
    mlp: trained.model,
    metrics: {
      ...trained.metrics,
      sampleCount: options.samples.length,
      augmentedCount: expanded.length,
      trainedAt: new Date().toISOString(),
    },
  }
}
