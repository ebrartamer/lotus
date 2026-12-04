# Lotus · Web sitesi

Tasarım belgesindeki ("Lotus · Web Sitesi Tasarım Belgesi") 5 sayfalık statik site. Derleme adımı yok.

| Sayfa | Dosya |
|---|---|
| Ana sayfa | `index.html` |
| Pro | `pro.html` |
| Gizlilik | `gizlilik.html` |
| SSS ve destek | `destek.html` |
| KVKK ve kullanım koşulları | `yasal.html` |

- Her sayfa, tasarımdan birebir alınan şablonu (`<template data-dc="Page">`) ve bileşen kodunu içerir; `assets/lotus-dc.js` bunları tarayıcıda çizer.
- Üst menü (`SiteNav`) ve alt bilgi (`SiteFooter`) her sayfada aynı şablondur.
- Ana sayfada seçilen rehber `localStorage`'a yazılır, diğer sayfalar da o rengi kullanır.

## Yerelde aç
```bash
cd docs && python3 -m http.server 8080   # http://localhost:8080
```

## GitHub Pages
Repo → Settings → Pages → Deploy from a branch → `main` / `/docs`.

## Yayından önce doldurulacaklar
`[YILLIK FİYAT]`, `[AYLIK FİYAT]`, `[AYLIK KARŞILIĞI]`, `[ŞİRKET UNVANI]`, `[ADRES]`, `[MERSİS NO]`, `[E-POSTA]` / `[DESTEK E-POSTASI]`, `destek@[ALAN ADI]`, `[TARİH]`, `[SAĞLAYICI LİSTESİ]`, `[SÜRE]`, `[YANIT SÜRESİ]`, desteklenen iOS/Android sürümü, yaş sınırı. Metinleri bir hukukçuya kontrol ettir.
