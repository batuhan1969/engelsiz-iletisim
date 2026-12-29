# ATLAS 0-1 · Engelsiz İletişim Platformu

Bu depo, **ATLAS CONNECT** markasıyla **ENGELSİZ İLETİŞİM, SINIRSIZ DÜNYA.** vizyonunu taşıyan işaret dili tanıma uygulamasının ilk aşamasıdır. Arayüz ATLAS 0-1 kimliğini kullanır; canlı tanıma, veri toplama ve tarayıcı içi eğitim akışları aynı kalır. Canlı çeviri bu aşamada Türkçe (TİD metni) → İngilizce odaklıdır; hedef dil TR veya EN seçilebilir.

Faz 1 kapsamı:

1. Tarayıcıda canlı kamera ve el / üst gövde iskelet algılama
2. Türk İşaret Dili (TİD) için iskelet veri toplama stüdyosu; 3 sn geri sayımlı eller serbest kayıt, peş peşe otomatik kayıt ve Boşluk/Esc kısayolları
3. Tarayıcı içinde eğitilebilen ilk model iskeleti ve canlı çeviri
4. Faz 2: konuşma ve metinden TİD gloss üretimi ve etkileşimli işaret avatarı

Stüdyo ve Modelleme, 50 kelimelik TİD başlangıç şablonunu kategori süzgeçleriyle açar. Ekip bir kelimeye dokunup kameradan kaydedebilir veya video yükleyebilir. Özel etiketler **Yeni Etiket Ekle** ile eklenmeye devam eder.

## Çalıştırma

```bash
npm install
npm run dev
```

Üretim derlemesi:

```bash
npm run build
npm run preview
```

Kamera izni yoksa veya MediaPipe modelleri yüklenemezse uygulama **demo iskelet akışına** düşer. Böylece arayüz kamera olmadan da denenebilir.

## Mimari

```
src/
  vision/          MediaPipe HandLandmarker + PoseLandmarker, canvas overlay
  ml/
    features.ts    21x2 el noktalarını bilek-göreli, ölçek-normalize vektöre çevirir
    augment.ts     ölçek, döndürme, öteleme, Gauss gürültüsü
    dataset.ts     örnek → özellik, JSON içe/dışa aktarma
    knn.ts         ağırlıklı k-NN
    neural.ts      TensorFlow.js MLP
    train.ts       çoğaltma + eğitim boru hattı
    inference.ts   tahmin, yumuşatma, cümle birleştirme
  storage/         IndexedDB örnekleri, localStorage etiket/ayarlar
  data/            sentetik başlangıç ve demo iskelet üretici
  sign/            TİD gloss, avatar hareketleri ve Stüdyo kayıt köprüsü
  speech/          seslendirme ve tarayıcı konuşma tanıma
  components/      ATLAS 0-1 Türkçe arayüz, geçmiş ve favoriler
  i18n/            TR → EN ifade çevirileri
```

Kamera görüntüsü aynalanır. İskelet katmanı aynı canvas üzerinde çizilir. El iskeleti HandLandmarker ile 21 noktadır; PoseLandmarker yalnızca pembe, işaret ve başparmak uçlarını verir. HandLandmarker görünürlük skoru üretmediği için el noktaları her zaman çizilir. Özellikler ham (aynalanmamış) normalize koordinatlardan üretilir; eğitim ve çıkarım aynı sözleşmeyi kullanır.

## Özellik vektörü

Her el için 21 nokta alınır:

- bilek orijine taşınır
- bilek–orta parmak MCP uzaklığına bölünür
- yalnızca `x, y` kullanılır (`21 x 2`)
- sol ve sağ el ayrı yuvalara yazılır; eksik el sıfır + varlık bayrağı ile doldurulur

Tek kare vektörü, 21x2 normalize el noktalarına ek olarak el varlık bayrakları ve bilek konumlarını içerir. Bilek yörüngesi, tüm elin yer değiştirdiği kısa dinamik işaretlerin ayırt edilmesine yardım eder. Son 16 kare yeniden örneklenir; son kare, ortalama, standart sapma ve ortalama hız birleştirilerek sabit uzunlukta dizi vektörü elde edilir. Aynı vektör hem statik poz hem kısa dinamik işaret için kullanılır.

## Veri seti JSON biçimi

```json
{
  "version": 1,
  "language": "tr",
  "name": "tid-iskelet-veriseti",
  "exportedAt": "2026-12-21T00:00:00.000Z",
  "labels": ["Merhaba", "Teşekkürler", "Evet", "Hayır", "Yardım"],
  "samples": [
    {
      "id": "ornek-1",
      "label": "Merhaba",
      "kind": "sequence",
      "createdAt": "2026-12-21T00:00:00.000Z",
      "source": "camera",
      "frames": [
        {
          "timestamp": 0,
          "hands": [
            {
              "handedness": "Right",
              "score": 0.98,
              "landmarks": [{ "x": 0.51, "y": 0.62, "z": 0.01 }]
            }
          ],
          "pose": { "landmarks": [{ "x": 0.5, "y": 0.2, "z": 0, "visibility": 0.99 }] }
        }
      ]
    }
  ]
}
```

`kind` değeri `static` veya `sequence` olabilir. `source` alanı `camera`, `demo`, `import`, `feedback` veya `synthetic-seed` olur. El noktaları MediaPipe sırasındadır; her elde 21 nokta beklenir.

Örnekler IndexedDB’de, etiketler ve ayarlar `localStorage` içinde tutulur.

## Yinelemeli eğitim döngüsü

Satranç motorlarındaki kendi kendine iyileşen döngüden esinlenen iki hafif özellik vardır:

### Sentetik veri çoğaltma

Eğitim sırasında her gerçek örneğe ölçek, döndürme, öteleme ve Gauss eklem gürültüsü uygulanır. Çarpan **5x** veya **10x** seçilebilir. Çoğaltılmış kareler yalnızca eğitime girer; kullanıcının kayıtlı veri setini değiştirmez.

### Geri bildirimle yeniden eğitim

Canlı tanımada **Doğru** / **Yanlış** işaretlenebilir. Yanlış tahminde doğru etiket seçilir, o andaki iskelet penceresi veri setine yazılır ve model tek tıkla yeniden eğitilir. Doğru tahminler de onaylı örnek olarak saklanır.

## Modeli genişletme

`src/ml/` altındaki boru hattı bilinçli olarak ayrıdır:

- özellik çıkarımını değiştirmeden yeni bir sınıflandırıcı eklenebilir
- `trainPipeline` çıktısı k-NN + isteğe bağlı MLP’dir
- ileride aynı `extractSequenceFeatures` çıktısı bir 1D-CNN, LSTM, ONNX veya sunucu tarafı dizi modeline verilebilir
- JSON veri seti daha büyük çevrimdışı eğitim için kullanılabilir

MediaPipe modelleri CDN üzerinden yüklenir. Üretimde WASM ve `.task` dosyaları uygulamayla birlikte de barındırılabilir.

## Faz 2

İşaret üretimi Anasayfa’daki 3D avatar ve konuşma modelinde çalışır. Alt menüdeki **Acil** bölümü Ambulans, Polis ve İtfaiye için 112 onaylı çağrı, sesli metin ve isteğe bağlı konum ekleme sunar. **Modelleme** içinde **Videodan Öğret**, MP4/WebM/MOV kayıtlardan tarayıcıda el iskeleti çıkarır ve veri setine ekler. Dosya adları şablon kelimelerine Türkçe karakterlerden bağımsız eşlenir (`tesekkurler.mp4` → `Teşekkürler`, `gecmis_olsun.mp4` → `Geçmiş olsun`). Stüdyo ve Modelleme, 50 kelimelik başlangıç şablonunu, kameradan manuel kaydı ve JSON içe/dışa aktarmayı korur.

**İşaret üretimi** şu zinciri çalıştırır:

**Konuşma / Metin → TİD Gloss → Etkileşimli Avatar**

Türkçe veya İngilizce cümle `src/sign/tidGloss.ts` ile gloss dizisine çevrilir. Zaman işaretleri başa, olumsuzluk ve `SORU` sona alınır. Bilinmeyen sözcükler Türk parmak alfabesiyle harf harf gösterilir. Stüdyo’da aynı etiketle kayıtlı örnek varsa avatar o 21 noktalı el ve poz karelerini oynatır; diğer işaretler yerleşik hareketlerle gösterilir. Mikrofon `tr-TR` veya `en-US` konuşma tanımayı kullanır.

## Not

Uygulama ilk açılışta arayüzü denemek için sentetik örnekler yükler. Bunlar gerçek TİD kayıtları değildir. Gerçek kullanım için Stüdyo’da kendi örneklerinizi kaydedin. Tanınan cümleler Geçmiş’e yazılır; yıldızlanan ifadeler Favoriler’de saklanır.
