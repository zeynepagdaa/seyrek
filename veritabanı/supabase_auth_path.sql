-- 1) profiller.id -> auth.users(id) baglantisi
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_profiller_auth_users'
  ) THEN
    ALTER TABLE public.profiller
      ADD CONSTRAINT fk_profiller_auth_users
      FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END;
$$;

-- 2) Yeni kayitta otomatik profil olusturan trigger
--    (E-posta dogrulama acikken istemci tarafinda auth.uid() henuz null
--     oldugu icin profil ekleme islemini bu trigger yapar.)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ad text;
BEGIN
  v_ad := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'kullanici_adi'), ''),
    split_part(NEW.email, '@', 1)
  );
  IF char_length(v_ad) < 2 THEN
    v_ad := v_ad || '_uye';
  END IF;
  v_ad := trim(left(v_ad, 40));

  INSERT INTO public.profiller (id, email, kullanici_adi, rol)
  VALUES (NEW.id, NEW.email, v_ad, 'user')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3) E-posta ve rol bilgisini sizdirmadan yalnizca gorunen adlari donen RPC
CREATE OR REPLACE FUNCTION public.kullanici_adlari_getir(p_ids uuid[])
RETURNS TABLE (id uuid, kullanici_adi text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.kullanici_adi
  FROM public.profiller p
  WHERE p.id = ANY(p_ids);
$$;

REVOKE EXECUTE ON FUNCTION public.kullanici_adlari_getir(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.kullanici_adlari_getir(uuid[]) TO anon, authenticated;

-- 4) Kural 1-4: Mekan + etiket + ilk puan/yorum tek transaction'da eklenir
--    (SECURITY INVOKER oldugu icin RLS kurallari aynen uygulanir.)
CREATE OR REPLACE FUNCTION public.mekan_oner(
  p_ad text,
  p_kategori text,
  p_fiyat_bandi smallint,
  p_konum_notu text,
  p_lezzet smallint,
  p_ortam smallint,
  p_ders smallint,
  p_metin text,
  p_etiket_sluglari text[] DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_mekan_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Giris yapmadan mekan onerilemez.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.mekanlar (
    ad, kategori, fiyat_bandi, konum_notu, durum, ekleyen_id
  )
  VALUES (
    trim(p_ad),
    p_kategori,
    p_fiyat_bandi,
    COALESCE(NULLIF(trim(p_konum_notu), ''), 'Seyrek'),
    'yakinda',
    v_user_id
  )
  RETURNING id INTO v_mekan_id;

  IF array_length(p_etiket_sluglari, 1) IS NOT NULL THEN
    INSERT INTO public.mekan_etiketleri (mekan_id, etiket_id)
    SELECT v_mekan_id, e.id
    FROM public.etiketler e
    WHERE e.slug = ANY(p_etiket_sluglari)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.yorumlar (
    mekan_id, kullanici_id, lezzet, ortam, ders_calisma, metin, onay_durumu
  )
  VALUES (
    v_mekan_id,
    v_user_id,
    p_lezzet,
    p_ortam,
    p_ders,
    NULLIF(trim(p_metin), ''),
    CASE WHEN public.is_admin() THEN 'onayli' ELSE 'beklemede' END
  );

  RETURN v_mekan_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mekan_oner(text, text, smallint, text, smallint, smallint, smallint, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mekan_oner(text, text, smallint, text, smallint, smallint, smallint, text, text[]) TO authenticated;

-- 5) yorum_degistir RPC yetkilerini sinirla
REVOKE EXECUTE ON FUNCTION public.yorum_degistir(uuid, smallint, smallint, smallint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.yorum_degistir(uuid, smallint, smallint, smallint, text) TO authenticated;