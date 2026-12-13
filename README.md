# BTC Sentinel – Angular Prototip

SAP hatalarını müşteri sahasında **BTC Sentinel Agent** toplar, **BTC Sentinel Core** merkezde tekilleştirir ve AI ile analiz eder, müşteri de **BTC Sentinel Portal** üzerinden izler. Bu proje bu akışın tıklanabilir arayüz prototipidir (mock veri).

## Çalıştırma

```bash
npm install
npx ng serve --port 4300
```

Tarayıcı: http://localhost:4300

## Giriş ve roller

Uygulama `/giris` ekranıyla açılır. Rol seçilip giriş yapılır (e-posta ve şifre önceden doldurulmuştur):

| Rol | Gördüğü ekranlar | Müşteri seçimi |
|---|---|---|
| Müşteri kullanıcısı | Müşteri Portalı | Girişte şirket seçilir, sonra sabittir |
| BTC Operasyon | Genel Bakış, Canlı İzleme, Sistem Alarmları, Triage, Yönetim | Müşteri portalına Canlı İzleme panelindeki **Müşteri gözüyle bak** ile geçilir |
| Müşteri IT / Basis | Agent Konsolu, Müşteri Portalı | Girişte şirket seçilir, sonra sabittir |

Yetkisi olmayan sayfaya girilirse rolün ana sayfasına yönlendirilir. Rol değiştirmek için sağ üstteki kullanıcı menüsünden **Çıkış yap / rol değiştir**.

## Ekranlar

| Alan | Rota | İçerik |
|---|---|---|
| Genel Bakış | `/` | BTC ekibinin tek özet ekranı: özet kutuları, sunucu yükü, süresi yaklaşan kayıtlar, müşteri sağlığı, genel ticketlar, ekip yükü |
| Müşteri Portalı | `/portal/genel-bakis` | Sistem durumu, KPI'lar, 7 günlük hata eğilimi, modül dağılımı, en çok hata veren T-kodlar |
| | `/portal/olaylar` | Olay listesi + sağdan açılan detay (Özet / Mesajlar / Geçmiş / Teknik) |
| | `/portal/asistan` | AI asistan (canlı veri sorgusu + çözüm rehberi, grafik/tablo cevapları) |
| Operasyon Merkezi | `/merkez/izleme` | Her SAP sistemi (PRD/QAS/DEV) bir satır: agent, SAP, CPU, bellek, disk, bekleyen kayıt. Müşteri/ortam gruplama, kart görünümü, sağ panel |
| | `/merkez/alarmlar` | Sistem alarmları tablosu: müşteri ve kayıt adına göre gruplama, satırdan atama, sağ panel |
| | `/merkez/triage` | Olay tablosu: aynı gruplama ve filtreler; sağ panelde AI analizi, benzer vakalar, atama, kapatma |
| | `/merkez/yonetim` | Müşteriler ve ekipler, uyarı kuralları, bilgi bankası (RAG), tekilleştirme kuralları |
| Müşteri Sunucusu | `/agent` | Agent yerel konsolu: topoloji, yerel kuyruk gönderimi, bağlantı testleri, canlı log |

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
