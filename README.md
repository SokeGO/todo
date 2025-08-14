# TaskFlow - Modern To-Do Web Uygulaması

TaskFlow, Supabase veritabanı ile entegre edilmiş modern ve responsive bir to-do web uygulamasıdır. Sadece HTML, CSS ve JavaScript kullanılarak geliştirilmiştir.

## 🚀 Özellikler

### ✨ Temel Özellikler
- **Modern ve Estetik Tasarım**: Inter font ailesi ve modern UI bileşenleri
- **Tam Responsive**: Mobil, tablet ve masaüstü uyumlu
- **Karanlık/Açık Tema**: Otomatik sistem teması desteği
- **Supabase Entegrasyonu**: Gerçek zamanlı veri senkronizasyonu
- **Demo Modu**: Supabase bağlantısı olmadan çalışabilir

### 📱 Kullanıcı Arayüzü
- **Dashboard**: Görev istatistikleri ve son görevler
- **Görev Yönetimi**: Ekleme, düzenleme, silme, tamamlama
- **Filtreleme**: Tümü, bekleyen, tamamlanan, geciken
- **Sıralama**: Tarih, öncelik, başlık
- **Arama**: Başlık, açıklama ve kategoride arama

### 📊 Raporlama
- **Grafik Analizi**: Chart.js ile görsel raporlar
- **Tarih Grupları**: Aynı tarihteki görevleri grupla
- **Tarih Aralığı**: Özelleştirilebilir rapor dönemi
- **İstatistikler**: Tamamlanma oranları ve trendler

### ⚙️ Gelişmiş Özellikler
- **Öncelik Seviyeleri**: Düşük, orta, yüksek
- **Kategori Sistemi**: Görevleri kategorilere ayır
- **Bitiş Tarihi**: Tarih ve saat desteği
- **Geciken Görevler**: Otomatik tespit ve uyarı
- **Klavye Kısayolları**: Hızlı erişim (Ctrl+N, Ctrl+/, Esc)

### 🎨 Tema ve Kişiselleştirme
- **3 Tema Seçeneği**: Açık, karanlık, otomatik
- **Bildirim Ayarları**: Toast bildirimleri
- **Responsive Sidebar**: Mobilde gizlenebilir menü
- **Smooth Animasyonlar**: Geçiş efektleri

## 🛠️ Kurulum

### 1. Dosyaları İndirin
```bash
git clone [repository-url]
cd taskflow
```

### 2. Supabase Kurulumu

#### Supabase Projesi Oluşturun
1. [Supabase](https://supabase.com) hesabı oluşturun
2. Yeni proje oluşturun
3. Project URL ve Anon Key'i kopyalayın

#### Veritabanı Şemasını Kurun
1. Supabase Dashboard > SQL Editor'a gidin
2. `supabase-schema.sql` dosyasının içeriğini kopyalayın
3. SQL Editor'da çalıştırın

### 3. Uygulamayı Yapılandırın
1. `index.html` dosyasını bir web sunucusunda açın
2. Ayarlar sekmesine gidin
3. Supabase URL ve Anon Key'i girin
4. "Ayarları Kaydet" butonuna tıklayın

### 4. Demo Modu (İsteğe Bağlı)
Supabase olmadan test etmek için:
- Uygulamayı açın
- Otomatik olarak demo veriler yüklenecek
- Tüm özellikler yerel olarak çalışacak

## 📱 Kullanım

### Görev Ekleme
1. "Yeni Görev" butonuna tıklayın
2. Başlık (zorunlu) ve diğer bilgileri girin
3. "Kaydet" butonuna tıklayın

### Görev Yönetimi
- **Tamamla**: ✓ butonuna tıklayın
- **Düzenle**: ✏️ butonuna tıklayın
- **Sil**: 🗑️ butonuna tıklayın

### Filtreleme ve Arama
- Üst menüden filtre seçin (Tümü, Bekleyen, Tamamlanan, Geciken)
- Arama kutusuna yazın
- Sıralama seçeneğini değiştirin

### Raporlar
1. Raporlar sekmesine gidin
2. Tarih aralığını seçin
3. "Rapor Oluştur" butonuna tıklayın

## 🎯 Klavye Kısayolları

- `Ctrl + N`: Yeni görev ekle
- `Ctrl + /`: Arama kutusuna odaklan
- `Esc`: Modal'ı kapat

## 🔧 Teknik Detaylar

### Kullanılan Teknolojiler
- **HTML5**: Semantic markup
- **CSS3**: Modern CSS özellikleri, CSS Grid, Flexbox
- **Vanilla JavaScript**: ES6+ özellikleri
- **Supabase**: PostgreSQL veritabanı
- **Chart.js**: Grafik görselleştirme
- **Font Awesome**: İkonlar
- **Google Fonts**: Inter font ailesi

### Dosya Yapısı
```
taskflow/
├── index.html          # Ana HTML dosyası
├── styles.css          # CSS stilleri
├── script.js           # JavaScript kodu
├── supabase-schema.sql # Veritabanı şeması
└── README.md           # Dokümantasyon
```

### CSS Özellikleri
- **CSS Custom Properties**: Tema desteği için değişkenler
- **CSS Grid & Flexbox**: Modern layout sistemi
- **Media Queries**: Responsive tasarım
- **CSS Animations**: Smooth geçişler
- **CSS Variables**: Tema değişkenleri

### JavaScript Özellikleri
- **ES6+ Syntax**: Modern JavaScript
- **Async/Await**: Asenkron işlemler
- **Local Storage**: Ayar kaydetme
- **Event Delegation**: Performanslı event handling
- **Module Pattern**: Kod organizasyonu

## 🎨 Tema Sistemi

### CSS Değişkenleri
```css
:root {
    --primary-color: #6366f1;
    --bg-primary: #ffffff;
    --text-primary: #1e293b;
    /* ... diğer değişkenler */
}

[data-theme="dark"] {
    --bg-primary: #0f172a;
    --text-primary: #f1f5f9;
    /* ... karanlık tema değişkenleri */
}
```

### Tema Değiştirme
- Otomatik: Sistem temasını takip eder
- Manuel: Kullanıcı seçimi
- Kalıcı: Local Storage'da saklanır

## 📊 Veritabanı Şeması

### Tasks Tablosu
```sql
CREATE TABLE tasks (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
    status TEXT CHECK (status IN ('pending', 'completed')),
    due_date TIMESTAMPTZ,
    category TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
```

### Özellikler
- **Auto-increment ID**: Benzersiz tanımlayıcı
- **Constraints**: Veri bütünlüğü
- **Indexes**: Performans optimizasyonu
- **Triggers**: Otomatik tarih güncellemeleri
- **RLS**: Row Level Security

## 🚀 Performans Optimizasyonları

### Frontend
- **Lazy Loading**: Görünmeyen içerik yüklenmez
- **Event Delegation**: Tek event listener
- **Debounced Search**: Arama optimizasyonu
- **CSS Animations**: GPU hızlandırması
- **Minimal DOM Manipulation**: Performanslı rendering

### Backend
- **Database Indexes**: Hızlı sorgular
- **Prepared Statements**: SQL injection koruması
- **Connection Pooling**: Supabase otomatik
- **Caching**: Browser cache desteği

## 🔒 Güvenlik

### Frontend Güvenlik
- **XSS Protection**: HTML escape
- **Input Validation**: Form doğrulama
- **HTTPS Only**: Güvenli bağlantı
- **CSP Headers**: Content Security Policy

### Backend Güvenlik
- **Row Level Security**: Supabase RLS
- **API Key Protection**: Environment variables
- **SQL Injection**: Parameterized queries
- **CORS**: Cross-origin resource sharing

## 🌐 Browser Desteği

### Desteklenen Tarayıcılar
- **Chrome**: 90+
- **Firefox**: 88+
- **Safari**: 14+
- **Edge**: 90+

### Özellik Desteği
- **CSS Grid**: ✅
- **CSS Custom Properties**: ✅
- **ES6+ JavaScript**: ✅
- **Fetch API**: ✅
- **Local Storage**: ✅

## 📱 Responsive Tasarım

### Breakpoints
- **Mobile**: < 768px
- **Tablet**: 768px - 1024px
- **Desktop**: > 1024px

### Mobile Optimizasyonlar
- **Touch-friendly**: Büyük dokunma alanları
- **Swipe Gestures**: Mobil etkileşimler
- **Viewport Meta**: Doğru ölçeklendirme
- **Hamburger Menu**: Mobil navigasyon

## 🎯 Gelecek Özellikler

### Planlanan Özellikler
- [ ] **Drag & Drop**: Görev sıralama
- [ ] **Alt Görevler**: Hierarchical tasks
- [ ] **Etiketler**: Tag sistemi
- [ ] **Dosya Ekleme**: Attachment desteği
- [ ] **Bildirimler**: Push notifications
- [ ] **Takım Çalışması**: Collaboration
- [ ] **API**: RESTful API
- [ ] **PWA**: Progressive Web App

### Teknik İyileştirmeler
- [ ] **Service Worker**: Offline support
- [ ] **IndexedDB**: Local database
- [ ] **WebSocket**: Real-time updates
- [ ] **TypeScript**: Type safety
- [ ] **Testing**: Unit & integration tests

## 🤝 Katkıda Bulunma

1. Fork yapın
2. Feature branch oluşturun (`git checkout -b feature/amazing-feature`)
3. Commit yapın (`git commit -m 'Add amazing feature'`)
4. Push yapın (`git push origin feature/amazing-feature`)
5. Pull Request oluşturun

## 📄 Lisans

Bu proje MIT lisansı altında lisanslanmıştır. Detaylar için `LICENSE` dosyasına bakın.

## 🙏 Teşekkürler

- **Supabase**: Backend-as-a-Service
- **Chart.js**: Grafik kütüphanesi
- **Font Awesome**: İkon kütüphanesi
- **Google Fonts**: Web fontları
- **Inter Font**: Modern tipografi

## 📞 İletişim

Sorularınız için:
- GitHub Issues
- Email: [email]
- Website: [website]

---

**TaskFlow** ile görevlerinizi modern ve etkili bir şekilde yönetin! 🚀