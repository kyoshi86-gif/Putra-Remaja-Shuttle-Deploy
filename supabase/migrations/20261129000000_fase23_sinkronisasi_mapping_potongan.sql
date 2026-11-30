-- ============================================================
-- FASE 23 — SINKRONISASI MAPPING DENGAN JENIS POTONGAN
-- ------------------------------------------------------------
-- Masalah:
--   * Constraint uq_kas_mapping = UNIQUE(kategori, jenis_transaksi)
--     terlalu ketat: satu kategori hanya boleh muncul SEKALI, padahal
--     sekarang mapping punya kolom sumber_tabel. Akibatnya jenis potongan
--     tidak bisa tampil di potongan DAN di "tanpa sumber" sekaligus.
--   * Mapping tidak ikut tersinkron saat jenis_potongan baru ditambahkan,
--     sehingga jenis baru muncul di dropdown kas masuk/keluar tapi tidak
--     memiliki akun lawan (jurnal jatuh ke fallback, bisa salah akun).
--
-- Solusi:
--   1) Perlonggar constraint -> unik per-sumber
--      (COALESCE(sumber_tabel,''), kategori, jenis_transaksi)
--   2) Backfill baris tanpa sumber utk Klaim (BBM/Laka/Etoll)
--   3) Trigger AFTER INSERT pada jenis_potongan -> auto-create baris
--      mapping (sumber 'potongan' + tanpa sumber) utk jenis baru.
-- ============================================================

-- ---------- 1) perlonggar constraint jadi unik per-sumber ----------
ALTER TABLE public.kas_harian_akun_mapping
    DROP CONSTRAINT IF EXISTS uq_kas_mapping;

DROP INDEX IF EXISTS uq_kas_mapping;

CREATE UNIQUE INDEX IF NOT EXISTS uq_kas_mapping_per_sumber
    ON public.kas_harian_akun_mapping
    (COALESCE(sumber_tabel, ''), kategori, jenis_transaksi);

-- ---------- 2) backfill baris tanpa sumber utk Klaim (kalau belum ada) ----------
INSERT INTO public.kas_harian_akun_mapping (sumber_tabel, kategori, jenis_transaksi, account_id)
SELECT NULL, v.k, v.j, a.id
FROM (VALUES
    ('Klaim BBM', 'debet'),
    ('Klaim Laka', 'debet'),
    ('Klaim Etoll', 'debet')
) AS v(k, j)
JOIN public.accounts a ON a.code = (
    CASE v.k
        WHEN 'Klaim BBM'  THEN '520001'
        WHEN 'Klaim Laka' THEN '210016'
        WHEN 'Klaim Etoll' THEN '520004'
        ELSE NULL
    END
)
ON CONFLICT DO NOTHING;

-- ---------- 3) trigger sinkronisasi: jenis_potongan baru -> mapping otomatis ----------
CREATE OR REPLACE FUNCTION public.tg_jenis_potongan_sync_mapping()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_acc uuid;
BEGIN
    -- akun default: 210016 Hutang Klaim Sopir (user bisa set sendiri setelahnya)
    SELECT id INTO v_acc FROM public.accounts WHERE code = '210016' LIMIT 1;
    IF v_acc IS NULL THEN
        SELECT id INTO v_acc FROM public.accounts WHERE is_posting = true ORDER BY code LIMIT 1;
    END IF;
    IF v_acc IS NULL THEN
        RETURN NEW;
    END IF;

    -- baris utk sumber 'potongan' (debet)
    INSERT INTO public.kas_harian_akun_mapping (sumber_tabel, kategori, jenis_transaksi, account_id)
    VALUES ('potongan', NEW.nama, 'debet', v_acc)
    ON CONFLICT DO NOTHING;

    -- baris utk "tanpa sumber"
    INSERT INTO public.kas_harian_akun_mapping (sumber_tabel, kategori, jenis_transaksi, account_id)
    VALUES (NULL, NEW.nama, 'kredit', v_acc)
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_jenis_potongan_sync_mapping ON public.jenis_potongan;

CREATE TRIGGER trg_jenis_potongan_sync_mapping
    AFTER INSERT ON public.jenis_potongan
    FOR EACH ROW EXECUTE FUNCTION public.tg_jenis_potongan_sync_mapping();
