-- =========================================================
-- Seyrekte ne yenir? - Veritabani Semasi (PostgreSQL / Supabase)
-- =========================================================

-- 1) Kullanici Profilleri
-- Not: Gercek ortamda sifreler Supabase auth.users icinde hashli tutulur;
-- bu tabloda kesinlikle duz metin sifre saklanmaz.
CREATE TABLE IF NOT EXISTS public.profiller (
  id uuid PRIMARY KEY, -- Supabase'de: REFERENCES auth.users(id) ON DELETE CASCADE
  email text NOT NULL,
  kullanici_adi text NOT NULL CHECK (char_length(trim(kullanici_adi)) BETWEEN 2 AND 40),
  rol text NOT NULL DEFAULT 'user' CHECK (rol IN ('user', 'admin')),
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now()
);

-- Kural 5: Ayni e-posta (buyuk/kucuk harf ve bosluk duyarsiz) ile yalnizca 1 hesap
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiller_email_unique
  ON public.profiller (lower(trim(email)));

-- Admin kontrolu (SECURITY DEFINER sayesinde RLS icinde sonsuz dongu olmaz)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiller
    WHERE id = auth.uid() AND rol = 'admin'
  );
$$;

-- 2) Mekanlar (Kural 3: yalnizca yemek ve kahve_tatli; Kural 4: oneriler 'yakinda')
CREATE TABLE IF NOT EXISTS public.mekanlar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad text NOT NULL CHECK (char_length(trim(ad)) BETWEEN 2 AND 80),
  kategori text NOT NULL CHECK (kategori IN ('yemek', 'kahve_tatli')),
  fiyat_bandi smallint NOT NULL CHECK (fiyat_bandi BETWEEN 1 AND 3),
  konum_notu text NOT NULL DEFAULT '',
  durum text NOT NULL DEFAULT 'yakinda' CHECK (durum IN ('yakinda', 'yayinda', 'gizli')),
  ekleyen_id uuid NOT NULL REFERENCES public.profiller(id),
  editor_lezzet smallint CHECK (editor_lezzet BETWEEN 1 AND 5),
  editor_ortam smallint CHECK (editor_ortam BETWEEN 1 AND 5),
  editor_ders smallint CHECK (editor_ders BETWEEN 1 AND 5),
  editor_notu text,
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now()
);

-- Ayni mekanin tekrar onerilmesini azaltmak icin (Turkce collation varsa daha isabetli calisir)
CREATE UNIQUE INDEX IF NOT EXISTS idx_mekanlar_ad_unique
  ON public.mekanlar (lower(trim(ad)));

-- 3) Etiketler ve Mekan-Etiket Ara Tablosu (Kural 2)
CREATE TABLE IF NOT EXISTS public.etiketler (
  id smallserial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  ad text NOT NULL UNIQUE
);

INSERT INTO public.etiketler (slug, ad) VALUES
  ('wifi', 'Wi-Fi'),
  ('priz', 'Priz erişimi'),
  ('sessiz', 'Sessiz ortam'),
  ('ferah', 'Ferah'),
  ('sigarasiz', 'Sigarasız kapalı alan'),
  ('grup', 'Grup çalışmasına uygun'),
  ('dis_mekan', 'Dış mekan')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.mekan_etiketleri (
  mekan_id uuid NOT NULL REFERENCES public.mekanlar(id) ON DELETE CASCADE,
  etiket_id smallint NOT NULL REFERENCES public.etiketler(id) ON DELETE CASCADE,
  PRIMARY KEY (mekan_id, etiket_id)
);

-- 4) Yorumlar ve Puanlar (Kural 6: 1 kullanici 1 mekana 1 yorum)
CREATE TABLE IF NOT EXISTS public.yorumlar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mekan_id uuid NOT NULL REFERENCES public.mekanlar(id) ON DELETE CASCADE,
  kullanici_id uuid NOT NULL REFERENCES public.profiller(id) ON DELETE CASCADE,
  lezzet smallint NOT NULL CHECK (lezzet BETWEEN 1 AND 5),
  ortam smallint NOT NULL CHECK (ortam BETWEEN 1 AND 5),
  ders_calisma smallint NOT NULL CHECK (ders_calisma BETWEEN 1 AND 5),
  metin text, -- Oneri sirasinda yalnizca puan verilip not bos birakilabilir
  onay_durumu text NOT NULL DEFAULT 'beklemede'
    CHECK (onay_durumu IN ('beklemede', 'onayli', 'reddedildi')),
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now(),
  guncellenme_tarihi timestamptz,
  CONSTRAINT uq_yorum_mekan_kullanici UNIQUE (mekan_id, kullanici_id)
);

-- 5) Yorum Oylari: Like (1) / Dislike (-1) (Kural 7)
CREATE TABLE IF NOT EXISTS public.yorum_oylari (
  yorum_id uuid NOT NULL REFERENCES public.yorumlar(id) ON DELETE CASCADE,
  kullanici_id uuid NOT NULL REFERENCES public.profiller(id) ON DELETE CASCADE,
  oy smallint NOT NULL CHECK (oy IN (1, -1)),
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (yorum_id, kullanici_id)
);

-- 6) Favoriler (Kural 8)
CREATE TABLE IF NOT EXISTS public.favoriler (
  kullanici_id uuid NOT NULL REFERENCES public.profiller(id) ON DELETE CASCADE,
  mekan_id uuid NOT NULL REFERENCES public.mekanlar(id) ON DELETE CASCADE,
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kullanici_id, mekan_id)
);

-- 7) Sikayetler (Moderasyon)
CREATE TABLE IF NOT EXISTS public.sikayetler (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  yorum_id uuid NOT NULL REFERENCES public.yorumlar(id) ON DELETE CASCADE,
  sikayet_eden_id uuid NOT NULL REFERENCES public.profiller(id) ON DELETE CASCADE,
  neden text NOT NULL CHECK (char_length(trim(neden)) BETWEEN 5 AND 300),
  durum text NOT NULL DEFAULT 'beklemede' CHECK (durum IN ('beklemede', 'incelendi', 'reddedildi')),
  olusturulma_tarihi timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sikayet_yorum_kullanici UNIQUE (yorum_id, sikayet_eden_id)
);

-- Yorum oy sayilarini canli hesaplayan view (PG 15+ security_invoker)
CREATE OR REPLACE VIEW public.yorum_ozetleri
WITH (security_invoker = true) AS
SELECT
  y.*,
  COUNT(o.oy) FILTER (WHERE o.oy = 1) AS like_sayisi,
  COUNT(o.oy) FILTER (WHERE o.oy = -1) AS dislike_sayisi
FROM public.yorumlar y
LEFT JOIN public.yorum_oylari o ON o.yorum_id = y.id
GROUP BY y.id;

-- Kural 6 icin atomik "Ilk yorumu sil ve yeni ekle" RPC fonksiyonu
CREATE OR REPLACE FUNCTION public.yorum_degistir(
  p_mekan_id uuid,
  p_lezzet smallint,
  p_ortam smallint,
  p_ders smallint,
  p_metin text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_new_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Giris yapmadan yorum yapilamaz.';
  END IF;

  DELETE FROM public.yorumlar
  WHERE mekan_id = p_mekan_id AND kullanici_id = v_user_id;

  INSERT INTO public.yorumlar (
    mekan_id, kullanici_id, lezzet, ortam, ders_calisma, metin, onay_durumu
  )
  VALUES (
    p_mekan_id, v_user_id, p_lezzet, p_ortam, p_ders, NULLIF(trim(p_metin), ''),
    CASE WHEN public.is_admin() THEN 'onayli' ELSE 'beklemede' END
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

-- =========================================================
-- ROW LEVEL SECURITY (RLS) - Supabase Yetki Kurallari
-- =========================================================

ALTER TABLE public.profiller ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mekanlar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etiketler ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mekan_etiketleri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yorumlar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yorum_oylari ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favoriler ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sikayetler ENABLE ROW LEVEL SECURITY;

-- profiller: e-posta baska kullanicilara sizmasin; kendi profilini veya admin hepsini okur
CREATE POLICY profiller_oku ON public.profiller
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiller_ekle ON public.profiller
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() AND rol = 'user');

CREATE POLICY profiller_guncelle ON public.profiller
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    (id = auth.uid() AND rol = 'user') OR public.is_admin()
  );

-- mekanlar: Kural 1 -> anon INSERT yapamaz; uye yalnizca durum='yakinda' ekler
CREATE POLICY mekanlar_oku ON public.mekanlar
  FOR SELECT TO anon, authenticated
  USING (durum IN ('yayinda', 'yakinda') OR public.is_admin());

CREATE POLICY mekanlar_ekle ON public.mekanlar
  FOR INSERT TO authenticated
  WITH CHECK (
    (ekleyen_id = auth.uid() AND durum = 'yakinda') OR public.is_admin()
  );

CREATE POLICY mekanlar_admin_guncelle ON public.mekanlar
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY mekanlar_admin_sil ON public.mekanlar
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- etiketler & mekan_etiketleri
CREATE POLICY etiketler_oku ON public.etiketler
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY mekan_etiketleri_oku ON public.mekan_etiketleri
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY mekan_etiketleri_ekle ON public.mekan_etiketleri
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.mekanlar m
      WHERE m.id = mekan_id AND m.ekleyen_id = auth.uid() AND m.durum = 'yakinda'
    )
  );

-- yorumlar: herkes onayliyi gorur, uye kendi bekleyeni gorur; guncelleme onaya doner
CREATE POLICY yorumlar_oku ON public.yorumlar
  FOR SELECT TO anon, authenticated
  USING (onay_durumu = 'onayli' OR kullanici_id = auth.uid() OR public.is_admin());

CREATE POLICY yorumlar_ekle ON public.yorumlar
  FOR INSERT TO authenticated
  WITH CHECK (
    (kullanici_id = auth.uid() AND onay_durumu = 'beklemede') OR public.is_admin()
  );

CREATE POLICY yorumlar_guncelle ON public.yorumlar
  FOR UPDATE TO authenticated
  USING (kullanici_id = auth.uid() OR public.is_admin())
  WITH CHECK (
    (kullanici_id = auth.uid() AND onay_durumu = 'beklemede') OR public.is_admin()
  );

CREATE POLICY yorumlar_sil ON public.yorumlar
  FOR DELETE TO authenticated
  USING (kullanici_id = auth.uid() OR public.is_admin());

-- yorum_oylari: herkes sayim icin okur (gizlilik istersen RPC ile sadece toplam donulebilir)
CREATE POLICY yorum_oylari_oku ON public.yorum_oylari
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY yorum_oylari_ekle ON public.yorum_oylari
  FOR INSERT TO authenticated
  WITH CHECK (kullanici_id = auth.uid());

CREATE POLICY yorum_oylari_guncelle ON public.yorum_oylari
  FOR UPDATE TO authenticated
  USING (kullanici_id = auth.uid())
  WITH CHECK (kullanici_id = auth.uid());

CREATE POLICY yorum_oylari_sil ON public.yorum_oylari
  FOR DELETE TO authenticated
  USING (kullanici_id = auth.uid());

-- favoriler: yalnizca kullanicinin kendisi gorur ve yonetir
CREATE POLICY favoriler_oku ON public.favoriler
  FOR SELECT TO authenticated
  USING (kullanici_id = auth.uid());

CREATE POLICY favoriler_ekle ON public.favoriler
  FOR INSERT TO authenticated
  WITH CHECK (kullanici_id = auth.uid());

CREATE POLICY favoriler_sil ON public.favoriler
  FOR DELETE TO authenticated
  USING (kullanici_id = auth.uid());

-- sikayetler: uye sikayet acar, yalnizca admin listeler ve kapatir
CREATE POLICY sikayetler_ekle ON public.sikayetler
  FOR INSERT TO authenticated
  WITH CHECK (sikayet_eden_id = auth.uid());

CREATE POLICY sikayetler_admin_oku ON public.sikayetler
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY sikayetler_admin_guncelle ON public.sikayetler
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());