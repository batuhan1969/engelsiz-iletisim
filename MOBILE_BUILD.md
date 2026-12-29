# Atlas Connect — mobil ve PWA

Bu proje aynı web uygulamasını üç yoldan çalıştırır: tarayıcı, ana ekrana eklenen PWA ve Capacitor ile Android / iOS.

Paket kimliği: `com.atlasconnect.engelsiziletisim`  
Görünen ad: `Atlas Connect`

## Ortak hazırlık

```bash
npm install
npm run build
npx cap sync
```

`npm run mobile:sync` aynı işi tek komutta yapar: web derlemesi ve native projelere kopyalama.

## Android — APK / AAB

Gerekenler: Android Studio, Android SDK, JDK 21.

1. `npm run mobile:android` ile projeyi senkronize edip Android Studio’da açın. Studio yoksa `android/` klasörünü Android Studio ile açın.
2. Gradle senkronunun bitmesini bekleyin.
3. Debug APK için: **Build > Build Bundle(s) / APK(s) > Build APK(s)**. Çıktı `android/app/build/outputs/apk/debug/` altındadır.
4. Play Store için imzalı paket: **Build > Generate Signed Bundle / APK**, sonra **Android App Bundle**. Çıktı `android/app/build/outputs/bundle/release/` altındadır.
5. Komut satırı:

```bash
cd android
./gradlew assembleDebug
./gradlew bundleRelease
```

Kamera, mikrofon ve konum izinleri ilk kullanımda sorulur. WebView içindeki `getUserMedia` çağrılarını Capacitor’ın `BridgeWebChromeClient` köprüsü karşılar.

## iOS — TestFlight / App Store

Gerekenler: Mac, Xcode, Apple Developer hesabı. iOS derlemesi Windows veya Linux üzerinde yapılamaz.

1. Mac’te `npm run mobile:ios` çalıştırın veya `ios/App/App.xcodeproj` dosyasını Xcode ile açın.
2. Signing & Capabilities bölümünde Team seçin. Bundle ID `com.atlasconnect.engelsiziletisim` olmalı.
3. Gerçek cihazda veya simülatörde çalıştırın. Kamera için gerçek cihaz gerekir.
4. TestFlight: **Product > Archive**, ardından Organizer’dan **Distribute App > App Store Connect**.
5. App Store Connect’te derlemeyi TestFlight’a veya App Store incelemesine gönderin.

`Info.plist` içinde kamera, mikrofon, konuşma tanıma ve konum için Türkçe izin açıklamaları vardır.

## Tarayıcıdan PWA — Ana Ekrana Ekle

Uygulama HTTPS veya localhost üzerinden açılmalıdır.

- Android Chrome: menüden **Ana ekrana ekle** veya **Uygulamayı yükle**.
- iPhone Safari: Paylaş > **Ana Ekrana Ekle**.
- Masaüstü Chrome / Edge: adres çubuğundaki yükle simgesi.

Kurulumdan sonra uygulama `Atlas Connect` adıyla, kısa ad `Atlas Connect` olarak, tam ekran (`standalone`) açılır.

## Notlar

- `avatar.glb` ve diğer `public/` dosyaları göreli yol ile yüklenir; kök adres, alt dizin ve Capacitor WebView (`https://localhost`, `capacitor://localhost`) aynı derlemeyi kullanır.
- Native projeler repodadır. `npx cap sync` web çıktısını native klasörlere kopyalar; bu kopyalar ve derleme önbellekleri git’e eklenmez.
