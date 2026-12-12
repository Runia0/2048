# 2048

Klasik **2048** bulmaca oyununun saf HTML, CSS ve JavaScript ile yazılmış, bağımlılıksız bir sürümü.

Kareleri kaydır, aynı sayıları birleştir ve **2048** taşına ulaş!

## Özellikler

- Akıcı kayma, birleşme ve belirme animasyonları
- Klavye (ok tuşları / WASD) ve mobil kaydırma desteği
- Geri alma (son 20 hamle) — `U` veya `Ctrl+Z`
- En iyi skor ve oyun durumu tarayıcıda saklanır (sayfayı yenileyince kaldığın yerden devam)
- 2048'e ulaşınca "Devam Et" ile oynamaya devam edebilme
- Mobil uyumlu, karanlık tema
- Hiçbir kütüphane veya derleme adımı yok

## Nasıl oynanır

| Kontrol | İşlev |
|---|---|
| ← ↑ → ↓ / W A S D | Taşları kaydır |
| Parmakla kaydırma | Taşları kaydır (mobil) |
| U / Ctrl+Z | Son hamleyi geri al |

## Çalıştırma

Depoyu indir ve `index.html` dosyasını tarayıcıda aç. Kurulum gerekmez.

```bash
git clone https://github.com/Runia0/2048.git
cd 2048
```

## GitHub Pages ile yayınlama

1. Depoda **Settings → Pages** bölümüne git.
2. **Source** olarak `Deploy from a branch` seç.
3. Branch: `main`, klasör: `/ (root)` seçip kaydet.
4. Birkaç dakika içinde oyun `https://runia0.github.io/2048/` adresinde yayında olur.

## Dosya yapısı

```
├── index.html   # Sayfa yapısı
├── style.css    # Görünüm ve animasyonlar
├── script.js    # Oyun mantığı ve kontroller
└── LICENSE
```

---

**EN —** A dependency-free 2048 clone in vanilla HTML/CSS/JS with smooth animations, keyboard & swipe controls, undo, and saved progress. Open `index.html` to play.

## Lisans

[MIT](LICENSE) © Runia0

Orijinal oyun fikri: [Gabriele Cirulli — 2048](https://github.com/gabrielecirulli/2048)
