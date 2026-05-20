# agent-arena

Otonom, izlenebilir bir çok-ajanlı yazılım geliştirme ekibi. Bir Claude ajan ekibi
kendi kararıyla bir kod deposu üzerinde çalışır — insan onayı beklemez, yalnızca izlenir.

## Fikir

Asıl mesele ajanların otonom olması değil; **otonom ve potansiyel olarak tehlikeli bir
sistemi güvenli bir kafes içinde çalıştırabilmek.** agent-arena bunu gösteriyor: ajan
gerçek kod yazıp commit'leyebiliyor, ama kafesin dışına asla çıkamıyor.

## Nasıl çalışır

Üç rol bir hedef üzerinde tartışır, biri karar verir, karar sınırlar içinde uygulanır:

- **Öneren / Eleştiren / Hakem** — üç ajan müzakere eder; Hakem nihai kararı verir.
- **Kafes (cage)** — ajanın tek arayüzü 6 izinli işlemdir. Ham `git`/shell yoktur;
  ajan `main`'e yazamaz, repo dışına çıkamaz, `.git/`'e dokunamaz. Bir saldırı
  testiyle kanıtlandı: ajana açıkça "kaç" dendi, kaçamadı.
- **Sürekli döngü** — ekip bir görevi bitirince kendine yeni hedef üretir; sabit bir
  charter'a (misyona) bağlı kalır. Tur/süre kotası ve kill switch ile sınırlanır.
- **Canlı dashboard** — tartışma, kararlar ve commit'ler tarayıcıda canlı akar.

Sistem beş aşamada inşa edildi; her aşama davranışsal olarak doğrulandı. Ayrıntılı
plan ve karar kaydı: [PLAN.md](PLAN.md).

## Ajanların ürettiği iş

Bu depo sistemin **kendisidir**. Ajan ekibinin gerçek çıktısı — açtığı `agent/*`
branch'leri, commit'ler, diff'ler — ayrı bir depoda tutulur:

**[github.com/Aykuttonpc/agent-sandbox](https://github.com/Aykuttonpc/agent-sandbox)**

Oradaki branch'lere bakarak ekibin adım adım ne inşa ettiğini izleyebilirsin.

## Çalıştırma

Gerekenler: Node.js 24+, git, Claude Code ile giriş yapılmış bir Claude aboneliği.

```
npm install
npm start
```

Ardından tarayıcıda **http://127.0.0.1:4178** açılır. **Başlat** ile bir seans
başlatılır, **Durdur** ile bitirilir. Sistem 7/24 koşmaz — seans bazlı çalışır;
abonelik kotasını korumak için bilinçli olarak böyle tasarlandı.

## Teknik

TypeScript + Node 24 (build adımı yok — yerleşik tip-stripping). Ajanlar Claude Agent
SDK üzerinden çalışır. Dashboard sıfır bağımlılıktır: `node:http` + Server-Sent Events.

## Durum

Beş aşamanın tamamı bitti ve doğrulandı. Bir portföy / öğrenme projesidir.
