# BTC Sentinel – Angular Prototip

SAP hatalarını müşteri sahasında **BTC Sentinel Agent** toplar, **BTC Sentinel Core** merkezde tekilleştirir ve AI ile analiz eder, müşteri de **BTC Sentinel Portal** üzerinden izler. Bu proje bu akışın tıklanabilir arayüz prototipidir (mock veri).

## Çalıştırma

```bash
npm install
npx ng serve --port 4300
```

Tarayıcı: http://localhost:4300

## Giriş ve roller

`/giris` dört giriş ekranına açılır. Her rolün kendi adresi vardır; e-posta ve şifre önceden doludur, altındaki listeden başka bir demo hesabı seçilebilir.

| Giriş | Adres | Gördüğü veri |
|---|---|---|
| Müşteri | `/giris/musteri` | Yalnızca kendi şirketi |
| Danışman | `/giris/danisman` | Ekibinin müşterileri + kişiye özel yetkileri. Nöbetteyken yalnızca o nöbette kendisine verilen müşteriler |
| Takım lideri | `/giris/takim-lideri` | Danışman ekranları + Ekibim (yük, nöbet, çağrı listesi eksikleri) |
| Backoffice | `/giris/backoffice` | Bütün yönetim ekranları; Özet'teki kayıtlardan ilgili operasyon ekranı açılır |

Sağ üstteki profil menüsünden tek tıkla başka role geçilir ve **Demo verisini sıfırla** ile başlangıç durumuna dönülür. Yetkisi olmayan adrese giren kişi kendi ana sayfasına yönlendirilir.

## Ekranlar

| Alan | Rota | İçerik |
|---|---|---|
| Müşteri portalı | `/portal/izleme` | SAP sistemleri, bileşen sağlığı, 24 saatlik erişilebilirlik, kayıtlar ve mesajlar |
| | `/portal/kritik` | Kritik hatalar ve müşteriye açık geçmiş. Çağrı adımları, telefonlar ve ekip içi notlar gösterilmez |
| | `/portal/kaynak` | CPU, RAM, HANA belleği, disk doluluğu |
| | `/portal/performans` | Yanıt süreleri, iş süreçleri, SM37, ST22, aktif kullanıcı |
| Operasyon | `/` | Genel Bakış |
| | `/merkez/kritik` | Kritik hatalar: çağrı sırası, üzerine alma, işlem girme, müşteri e-postaları |
| | `/merkez/izleme`, `/merkez/alarmlar`, `/merkez/triage` | Canlı izleme, sistem alarmları, triage kuyruğu |
| | `/merkez/ekibim` | Takım liderinin ekranı |
| Backoffice | `/backoffice` | Tamamlanması gerekenler ve işlem kaydı |
| | `/backoffice/ekipler` | Ekipler ve danışmanlar, pasife alma ve devir |
| | `/backoffice/musteriler` | Müşteriler, SAP sistemleri, sorumlu ekipler, bildirim alıcıları, kişiye özel yetkiler |
| | `/backoffice/nobet` | Aylık hafta sonu nöbet planı; müşteriler nöbetçilere tek tek paylaştırılır |
| | `/backoffice/kurallar` | Kritik hata kuralları ve örnek alarmla deneme |
| | `/backoffice/cagri-listesi` | Şirket başına Danışman 1 ve Danışman 2 |
| | `/backoffice/ayarlar` | Uyarı kuralları, bilgi bankası, tekilleştirme (eski Yönetim) |

## Örnek veri

- Telefon araması ve e-posta gönderimi yapılmaz; sonuçları ekrandan seçilir ve kayda yazılır.
- Organizasyon (`data/org.service.ts`) ve kritik kayıtlar (`data/critical.service.ts`) tarayıcıda saklanır, açık sekmeler arasında eşitlenir.
- Portal grafikleri `data/metrics.ts` ile üretilir.
- Yetki kontrolü yalnızca arayüzdedir. Gerçek sistemde aynı süzme sunucuda yapılmalıdır.

## Teknik

- Angular 21 (standalone, signals), lazy-loaded sayfalar
- Kendi tasarım sistemi: `src/styles.scss` (oval kartlar, pill buton/etiket, ikon daireleri)
- İkonlar: `lucide-angular` (ISC lisansı, ücretsiz) – `shared/icon.component.ts` (`<ui-icon name="...">`)
- Grafikler: `chart.js` (MIT, ücretsiz) – `shared/chart.component.ts` (`<ui-chart>`)
- Font: Inter (`@fontsource-variable/inter`)
- Mock veri ve iş mantığı: `src/app/data/` (`SentinelDataService`, tenant izolasyonu simülasyonu)
- UI kiti: Tailwind CSS v4 + [spartan-ng](https://spartan.ng) (shadcn/ui'nin Angular sürümü)

## UI kiti (Tailwind + spartan-ng)

- Tema: `src/tailwind.css`. spartan renkleri BTC Sentinel tokenlarına bağlıdır (`--primary` = lacivert `#0b1f4b`, Inter, 14px köşe).
- Bileşenler projenin içine kopyalanmıştır: `src/app/ui/<bileşen>`. İçe aktarma: `@spartan-ng/helm/<bileşen>`.
  Kurulu olanlar: avatar, badge, button, card, dialog, dropdown-menu, input, label, select, separator, sheet, skeleton, table, tabs, tooltip.
- Yeni bileşen eklemek: `npx ng g @spartan-ng/cli:ui <ad>` (liste: https://spartan.ng/components)

```html
<button hlmBtn variant="outline">İptal</button>
<span hlmBadge variant="destructive">P1</span>
```

Mevcut tasarım sistemiyle bir arada çalışması için:

- Tailwind'in CSS sıfırlaması (preflight) **kapalıdır**; spartan'ın ihtiyaç duyduğu sıfırlamalar yalnızca `data-slot` taşıyan bileşenlere uygulanır.
- `styles.scss`'teki sınıf kuralları katmansızdır ve her zaman Tailwind'in önüne geçer. Etiket düzeyindeki temel kurallar (`button`, `a`, `h1`…) `@layer base` içindedir.
- `outline` sınıf adı uygulamada (`.tag.outline`) kullanıldığı için Tailwind'de üretilmez; Tailwind ile çerçeve gerekirse `outline-solid` / `outline-1` kullanın.
- spartan'ın değişken adlarını (`--muted`, `--primary`, `--border`, `--accent`…) uygulama stillerinde başka anlamla kullanmayın.
