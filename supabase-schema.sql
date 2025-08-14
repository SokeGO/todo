-- TaskFlow Supabase Database Schema
-- Bu dosyayı Supabase SQL Editor'da çalıştırın

-- Tasks tablosunu oluştur
CREATE TABLE IF NOT EXISTS tasks (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
    status TEXT CHECK (status IN ('pending', 'completed')) DEFAULT 'pending',
    due_date TIMESTAMPTZ,
    category TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Updated_at otomatik güncelleme için trigger fonksiyonu
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Updated_at trigger'ını oluştur
CREATE TRIGGER update_tasks_updated_at 
    BEFORE UPDATE ON tasks 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) etkinleştir
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

-- Herkese okuma ve yazma izni ver (demo için)
-- Gerçek uygulamada kullanıcı bazlı politikalar kullanın
CREATE POLICY "Enable all operations for all users" ON tasks
    FOR ALL USING (true);

-- İndeksler oluştur (performans için)
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at);
CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category);

-- Demo veriler ekle (isteğe bağlı)
INSERT INTO tasks (title, description, priority, status, due_date, category) VALUES
('Proje sunumunu hazırla', 'Yeni ürün lansmanı için sunum materyallerini hazırla', 'high', 'pending', NOW() + INTERVAL '2 days', 'İş'),
('Alışveriş listesi', 'Haftalık market alışverişi için liste hazırla', 'medium', 'completed', NOW(), 'Kişisel'),
('Spor salonuna git', 'Haftalık fitness rutini', 'low', 'pending', NOW() + INTERVAL '1 day', 'Sağlık'),
('Doktor randevusu', 'Yıllık kontrol randevusu al', 'medium', 'pending', NOW() + INTERVAL '1 week', 'Sağlık'),
('Kitap oku', 'Bu ay 2 kitap okuma hedefi', 'low', 'pending', NOW() + INTERVAL '3 weeks', 'Kişisel');

-- Completed_at otomatik güncelleme için trigger fonksiyonu
CREATE OR REPLACE FUNCTION update_completed_at()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        NEW.completed_at = NOW();
    ELSIF NEW.status != 'completed' THEN
        NEW.completed_at = NULL;
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Completed_at trigger'ını oluştur
CREATE TRIGGER update_tasks_completed_at 
    BEFORE UPDATE ON tasks 
    FOR EACH ROW 
    EXECUTE FUNCTION update_completed_at();