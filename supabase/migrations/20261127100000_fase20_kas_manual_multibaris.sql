-- ============================================================
-- FASE 20 — KAS MASUK/KELUAR TANPA SUMBER (manual multi-baris)
-- ------------------------------------------------------------
-- Kas masuk/keluar TANPA sumber (kategori kosong) tidak lagi
-- di-mapping otomatis. Di form KasHarian, user memilih akun
-- lawan secara manual per baris (bisa banyak baris).
-- Semua baris digabung jadi SATU transaksi kas (satu No Bukti)
-- dan membentuk SATU jurnal dengan banyak baris detail.
--
-- Struktur:
--   - kas_harian            : header (total nominal, bukti, skip_journal=true)
--   - kas_harian_detail      : baris detail (keterangan, nominal, account_id lawan)
--   - post_kas_harian_manual_journal : RPC membentuk jurnal multi-baris
-- ============================================================

-- ---------- 1. Tabel detail kas harian manual ----------
CREATE TABLE IF NOT EXISTS public.kas_harian_detail (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kas_harian_id uuid NOT NULL REFERENCES public.kas_harian(id) ON DELETE CASCADE,
    keterangan  text,
    nominal     numeric NOT NULL CHECK (nominal > 0),
    account_id  uuid NOT NULL REFERENCES public.accounts(id),
    entity_id   uuid,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kas_harian_detail_header
    ON public.kas_harian_detail(kas_harian_id);

-- ---------- 2. RPC jurnal manual multi-baris ----------
CREATE OR REPLACE FUNCTION public.post_kas_harian_manual_journal(
    p_kas_id uuid
) RETURNS int LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    h record;
    d record;
    v_acc_kas uuid;
    v_journal uuid;
    v_total numeric := 0;
    v_cnt int := 0;
    v_user_name text;
BEGIN
    -- Header kas
    SELECT * INTO h FROM public.kas_harian WHERE id = p_kas_id;
    IF h.id IS NULL THEN
        RAISE EXCEPTION 'Transaksi kas tidak ditemukan.';
    END IF;

    -- Cegah dobel posting
    IF EXISTS (
        SELECT 1 FROM public.journals j
        WHERE j.source_type = 'KAS_HARIAN' AND j.source_id = p_kas_id::text
    ) THEN
        RETURN 0;
    END IF;

    -- Akun kas default (dari mapping)
    SELECT value::uuid INTO v_acc_kas
    FROM public.app_settings WHERE key = 'KAS_DEFAULT_ACCOUNT_ID';
    IF v_acc_kas IS NULL THEN
        SELECT id INTO v_acc_kas FROM public.accounts WHERE code = '111001';
    END IF;
    IF v_acc_kas IS NULL THEN
        RAISE EXCEPTION 'Akun Kas default tidak ditemukan (set di Mapping Akun Kas Harian).';
    END IF;

    -- Total nominal dari detail
    SELECT COALESCE(SUM(nominal), 0) INTO v_total
    FROM public.kas_harian_detail WHERE kas_harian_id = p_kas_id;

    IF v_total <= 0 THEN
        RAISE EXCEPTION 'Minimal satu baris nominal wajib diisi.';
    END IF;

    -- Nama user
    v_user_name := NULL;
    IF h.user_id IS NOT NULL AND h.user_id <> '' THEN
        SELECT name INTO v_user_name FROM public.custom_users WHERE id = h.user_id;
    END IF;

    -- 1 header jurnal
    v_journal := gen_random_uuid();
    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (v_journal, h.tanggal,
         COALESCE(NULLIF(h.keterangan, ''), 'Kas ' || h.jenis_transaksi),
         h.bukti_transaksi, now(), h.entity_id,
         'KAS_HARIAN', p_kas_id::text, 'KAS:' || p_kas_id::text, now(),
         COALESCE(v_user_name, h.user_id), h.user_id);

    -- Baris detail
    IF h.jenis_transaksi = 'debet' THEN
        -- KAS MASUK: kas di-DEBET, tiap baris lawan di-KREDIT
        FOR d IN
            SELECT * FROM public.kas_harian_detail
            WHERE kas_harian_id = p_kas_id
            ORDER BY created_at
        LOOP
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
            VALUES (v_journal, d.account_id, 0, d.nominal, COALESCE(d.keterangan, ''));
            v_cnt := v_cnt + 1;
        END LOOP;
        INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
        VALUES (v_journal, v_acc_kas, v_total, 0, 'Kas masuk');
    ELSE
        -- KAS KELUAR: tiap baris lawan di-DEBET, kas di-KREDIT
        FOR d IN
            SELECT * FROM public.kas_harian_detail
            WHERE kas_harian_id = p_kas_id
            ORDER BY created_at
        LOOP
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
            VALUES (v_journal, d.account_id, d.nominal, 0, COALESCE(d.keterangan, ''));
            v_cnt := v_cnt + 1;
        END LOOP;
        INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
        VALUES (v_journal, v_acc_kas, 0, v_total, 'Kas keluar');
    END IF;

    RETURN v_cnt + 1;
END
$$;

-- ---------- 3. Re-grant akses ----------
GRANT EXECUTE ON FUNCTION public.post_kas_harian_manual_journal(uuid) TO authenticated, service_role;
