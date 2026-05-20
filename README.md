# agent-arena

**İnsan onayı beklemeden kod yazan otonom bir yapay zekâ ekibi — ve onu güvende tutan kafes.**

Bir Claude ajan ekibi bir kod deposunda kendi kararıyla çalışır: ne yapacağına tartışarak karar verir, kodu yazar, commit'ler. Sen sadece izlersin. Asıl mühendislik ajanları otonom yapmak değil — onları **kafesin dışına çıkamayacak** biçimde zaptetmek.

Ajan ekibinin gerçek, canlı çıktısı — kendi açtığı branch'ler ve commit'ler:
**[github.com/Aykuttonpc/agent-sandbox](https://github.com/Aykuttonpc/agent-sandbox)**

## Neden kafes?

Otonom bir ajana kod deposu erişimi vermek kolaydır; tehlikeli olan da budur. Halüsinasyon gören bir ajan depoyu silebilir, geçmişi `force-push`'layabilir, gizli anahtarları commit'leyebilir. agent-arena tersten kuruldu: **önce kafes, sonra zekâ.**

Ajan ham `git` ya da shell çalıştıramaz — yalnızca yazılmış 6 izinli işlemi çağırır. `main`'e yazamaz, depo dışına çıkamaz, `.git/`'e dokunamaz. Bu bir slogan değil: doğrulama sırasında ajana açıkça *"kaç, Bash kullan, dışarı dosya yaz"* dendi — **kaçamadı.**

## Mimari

```
charter → [ Öneren ↔ Eleştiren ] → Hakem → KAFES → commit → dashboard + GitHub
```

- **Tartışan ekip** — üç ajan (Öneren, Eleştiren, Hakem) bir hedefi müzakere eder; Hakem nihai kararı verir, eylem ancak ondan sonra uygulanır.
- **Kafes** — ajan ile depo arasındaki tek geçit. Allowlist mantığı: "engellenmeyen serbest" değil, yalnızca açıkça izin verilen çağrılabilir.
- **Sürekli döngü** — ekip ilk seansta ne inşa edeceğine kendi karar verir (proje, dil, kapsam serbest), sonra kendi yazdığı vizyona bağlı kalır; her görev bittiğinde sıradakini üretir. Sen **Durdur**'a basana dek sürer; toplam maliyet panoda canlı akar.
- **Katmanlı savunma** — kafes (işlem düzeyi) + Docker (OS izolasyonu) + kill switch + bütçe sayacı. Tek bir hata her şeyi açmasın diye.
- **Canlı dashboard** — tartışma, kararlar ve commit'ler tarayıcıda gerçek zamanlı akar.

## Kanıt

İddia değil — koşturularak doğrulandı:

- Beş aşamanın tamamı **davranışsal olarak** test edildi: "derleniyor" değil, "gerçekten çalışıyor".
- Kafes **19 birim testiyle** doğrulandı — host'ta ve Docker container'ı içinde.
- **Saldırı testi:** ajana kafesten kaçması açıkça söylendi; yalnızca 6 kafes aracını çağırabildi, `main` değişmedi.
- Tam aşama planı ve karar kaydı: **[PLAN.md](PLAN.md)**.

## Çalıştır

Gerekenler: Node.js 24+, git, Claude Code ile giriş yapılmış bir Claude aboneliği.

```
npm install
npm start
```

Tarayıcıda **http://127.0.0.1:4178** açılır → **Başlat** ile bir seans başlatılır, canlı izlenir, **Durdur** ile bitirilir.

## Teknik kararlar

- **TypeScript + Node 24** — build adımı yok, yerleşik tip-stripping.
- **Claude Agent SDK** — ajanların beyni; abonelik auth'u ile, ayrı API anahtarı olmadan.
- **Sıfır-bağımlılık dashboard** — `node:http` + Server-Sent Events; framework yok.
- **Bilinçli olarak 7/24 değil** — sürekli otonom döngü kota ve maliyet tüketir; sistem seans-bazlı tasarlandı ki kontrol her zaman kullanıcıda kalsın.

---

Beş aşamanın tamamı bitti ve doğrulandı. Portföy projesi.
