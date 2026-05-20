# agent-arena — Proje Planı

Otonom, izlenebilir çok-ajanlı bir geliştirme ekibi: GitHub erişimi olan, insan onayı
beklemeden kendi kararıyla değersiz bir test repo'su üzerinde çalışan ajanlar. Kullanıcı
yalnızca izler. Bir portfolyo parçası.

**Durum:** Tüm aşamalar (0-5) tamam · **Oluşturma:** 2026-05-20

---

## 1. Vizyon

Bir ajan ekibi (Öneren / Eleştiren / Hakem rolleri) bir hedefe karar verir, tartışır, bir
test repo'sunda kontrollü değişiklik yapar, sonucu değerlendirir ve kendine yeni hedef
üretir. Süreç canlı bir dashboard'dan izlenir.

Sistemin değeri otonomluğunda değil — **otonom ve potansiyel tehlikeli bir sistemi güvenli
bir kafeste çalıştırabilmekte.** Gösterilecek olgunluk budur.

## 2. Portfolyo Açısı

Anlatı: "Çok-ajanlı bir yönetişim anayasası tanımladım, sonra onu insan olmadan çalıştıran
bir sistem inşa ettim." Roller, tartışma disiplini, karar hiyerarşisi ve güvenlik
seviyeleri enterprise takım promptunda zaten tanımlı — bu sistem o disiplinin çalışan bir
runtime'ı. Dashboard'da canlı akan ekip tartışmaları, jenerik bir "ajanlar konuşuyor"
demosundan çok daha güçlü.

## 3. Substrate & Operasyon Modeli

**Substrate:** Claude Agent SDK, Claude Max aboneliği auth'u ile. Claude Code CLI hesaba
login olur, SDK bu credential'ı devralır — `ANTHROPIC_API_KEY` gerekmez. Abonelik
limitleri içinde token başına ek ücret yoktur; sistem bu limiti aşmayacak şekilde sıkı
sınırlanır.

**Operasyon modeli — seans-bazlı burst:**

- Sistem 7/24 koşmaz. Kullanıcı başlatır, bir "demo seansı" boyunca çalışır, durur.
- Her seans sıkı tur limiti + kota sayacı ile sınırlı.
- Gerekçe: (1) otonom döngü Max kotasını tüketir, kota kullanıcının gerçek işine
  (InstaClone, PL/SQL) gerekli; (2) 7/24 otonom kullanım aboneliğin ruhunda gri bölge;
  (3) izlenebilir bir portfolyo parçası zaten seans-bazlı izlenir — kısıt ile amaç örtüşüyor.

**Açık nokta:** Max'in Agent SDK kotası mekaniği net değil — Haziran 2026 için bir billing
değişikliği (aylık kredi havuzu) raporlandı ama kaynaklar zayıf ve tarih ileride. Gerçek
limit hesap/plan sayfasından teyit edilmeli. Tasarımı değiştirmiyor: döngü her halükârda
sıkı sınırlı.

## 4. Değişmez Güvenlik İlkeleri

Sıralama: **önce kafes, sonra zeka, en son zincir.**

- Ajan yalnızca tek bir test repo'suna erişir, başka hiçbir şeye. Erişim, o repo'ya
  scope'lu fine-grained PAT ile sağlanır (izinler: Contents read/write + Metadata;
  Administration YOK). Repo kullanıcının ana hesabında olabilir — kafes, token'ın
  kapsamını başlangıçta doğrular: tam olarak 1 repo görmeli, fazlasını görürse çalışmayı
  reddeder.
- Secret'lar (GitHub PAT, Claude OAuth token) ajanın **okuyabildiği dizinin DIŞINDA**
  yaşar — env var / Docker secret. Ajan repo dosyalarını okur; secret bir dosyadaysa onu
  commit'leyebilir.
- Tüm çalışma Docker container içinde izole. Erken aşamalarda lokal Docker yeterli.
- Yıkıcı işlem koruması **allowlist** mantığıyla: ajan ham `git` / shell çalıştırmaz,
  yalnızca yazılmış izinli fonksiyonları çağırır (`read_files`, `create_branch`,
  `commit_to_branch` gibi). force-push, repo/branch silme bu katmanda imkânsız olmalı.
  Varsayım: "engellemediğin her şey serbesttir."
- **Kill switch:** tek komutla tüm sistemi durdurur.
- **Kota/tur sayacı:** sıfırlanınca sistem kendiliğinden durur ve kullanıcıyı bekler.

## 5. Yol Haritası

Aşamalar sıralıdır; ilerleme takvimle değil, "bitti kriteri" ile ölçülür. Şimdilik kapsam
Aşama 0+1'e kilitli.

**Aşama 0 — Güvenli kafes.** Test repo (ana hesapta) + tek-repo scope'lu fine-grained PAT. Docker iskeleti.
Allowlist'li güvenli komut katmanı. Kill switch + sayaçlar.
*Bitti:* ajan kodu olmadan kafes tek başına test edilebiliyor; yıkıcı komutları reddediyor.

**Aşama 1 — Tek agent, tek tur.** Bir Agent SDK ajanı repo durumunu okur, bir değişiklik
önerir, güvenli komut katmanından uygular.
*Bitti:* bir ajan test repo'sunda kontrollü tek bir branch + commit yapabiliyor.

**Aşama 2 — Tartışan ekip.** Üç rol: Öneren / Eleştiren / Hakem. En fazla N tur tartışır,
Hakem karar verir, aksiyon ondan sonra uygulanır. Her mesaj ve karar log'lanır.
*Bitti:* roller bir hedef üzerinde müzakere edip kararı uygulayabiliyor; loglar tam.

**Aşama 3 — Sürekli döngü + charter.** Aşama 2 döngüye sarılır: görev biter → kaydedilir →
ekip yeni hedef üretir. Hedefler bir charter'a bağlı — ekip misyonu ilk seansta kendi
belirler, sonra ona sadık kalır. Kota sayacı bitince
sistem durur.
*Bitti:* ekip, charter sınırları içinde girdi beklemeden ardışık görev üretip
tamamlıyor; seans kota limitinde temiz duruyor.

**Aşama 4 — Canlı dashboard.** Loglar canlı web arayüzünde: ajanlar ne konuşuyor, hangi
karar verildi, repo'da ne değişti, kota/tur durumu.
*Bitti:* bir izleyici dashboard'a bakıp sistemin o an ne yaptığını anlayabiliyor.

**Aşama 5 — Evrim katmanı (opsiyonel).** Ekip, başarısız görev sonrası kendi rol-prompt'unu
değiştirip tekrar dener; iyi versiyonu tutar. En riskli kısım — yalnızca Aşama 1-4 sağlam
oturunca.
*Bitti:* prompt değişikliği izole denenir, bir skorla ölçülür, eskisinden iyiyse kabul edilir.

## 6. Açık Sorular

- **Charter:** Ajanlar test repo'sunda ne inşa edecek? (küçük bir uygulama mı, test
  coverage iyileştirme mi?) Aşama 3'ten önce netleşmeli — demonun tutarlılığı buna bağlı.
- **Model seçimi:** Kota tasarrufu için rutin turlarda ucuz/hızlı model, kritik kararlarda
  güçlü model? Aşama 2'de netleşir.
- **VPS:** Dashboard'ın sürekli erişilebilir olması isteniyorsa Aşama 4'te VPS; erken
  aşamalar lokal.

## 7. Karar Kaydı

| # | Karar | Gerekçe |
|---|---|---|
| D1 | Substrate = Claude Agent SDK + Max aboneliği | API bütçesi yok; SDK abonelik auth'unu destekliyor (doğrulandı) |
| D2 | Konum = `D:\Projeler\agent-arena`, InstaClone'dan ayrı | Bağımsız proje, temiz git geçmişi |
| D3 | Önce plan dokümanı, sonra kod | Çok haftalık iş için takip edilebilir omurga |
| D4 | Aşama sıralaması: kafes → zeka → zincir | Tersi kontrol kaybı |
| D5 | Operasyon = seans-bazlı burst, 7/24 değil | Max kotası korunmalı; gri bölgeden kaçın |
| D6 | Yıkıcı işlem koruması allowlist, denylist değil | Engellenemeyenin serbest olduğu varsayımı |
| D7 | Secret'lar ajanın okuyabildiği dizinin dışında | Ajan dosya okur; secret dosyadaysa commit'ler |
| D8 | Sandbox repo ana hesapta; ayrı hesap değil | Fine-grained PAT tek repo'ya hapsediyor + kafes token kapsamını başlangıçta doğruluyor; ayrı hesap savunma katmanıydı, zorunlu değil |
| D9 | Charter = meta-misyon; ne inşa edileceğine (proje, dil, kapsam) ekip kendi karar verir | Kafes blast-radius'u zaten sınırlı; otonomiyi misyon seçimine genişletmek demoyu güçlendirir. İlk seans vizyonu README'ye yazar, sonrakiler ona sadık kalır |
| D10 | Döngüde varsayılan tur/süre limiti yok; yalnızca kill switch (Durdur) durdurur | İzlerken sınırsız çalışsın istendi; kafes patlama yarıçapını sınırlıyor, risk güvenlik değil kota. Maliyet panoda iterasyon başına canlı gösterilir ki kullanıcı ne zaman duracağına bilerek karar versin |
