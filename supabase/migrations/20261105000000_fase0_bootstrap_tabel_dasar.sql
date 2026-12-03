-- ============================================================
-- FASE 0 — BIBLIOGRAFI TABEL DASAR (bootstrap)
-- Rekonstruksi 20 tabel public dasar dari baseline dulu dibuat di luar
-- docs/ONLINE_SCHEMA_BASELINE.sql supaya `supabase db reset`
-- bisa replay dari nol.
-- ============================================================

CREATE TABLE public.entities (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    kode text NOT NULL,
    nama text NOT NULL,
    tipe text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT entities_tipe_check CHECK ((tipe = ANY (ARRAY['pusat'::text, 'outlet'::text])))
);

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT entities_kode_key UNIQUE (kode);

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT entities_pkey PRIMARY KEY (id);

CREATE TABLE public.accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code character varying(20) NOT NULL,
    name character varying(100) NOT NULL,
    type character varying(20) NOT NULL,
    parent_id uuid,
    level integer DEFAULT 1,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_code_key UNIQUE (code);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.accounts(id);

CREATE TABLE public.journals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tanggal date NOT NULL,
    description text,
    reference character varying(50),
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    entity_id uuid,
    updated_at timestamp without time zone DEFAULT now(),
    user_id text,
    waktu timestamp without time zone
);

ALTER TABLE ONLY public.journals
    ADD CONSTRAINT journals_pkey PRIMARY KEY (id);

CREATE TABLE public.kas_harian (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    tanggal date DEFAULT CURRENT_DATE NOT NULL,
    bukti_transaksi text NOT NULL,
    keterangan text,
    kategori text,
    jenis_transaksi text,
    nominal numeric(15,2) DEFAULT 0 NOT NULL,
    saldo_awal numeric(15,2),
    saldo_akhir numeric(15,2),
    metode_pembayaran text,
    user_id text,
    catatan text,
    created_at timestamp with time zone DEFAULT now(),
    waktu text,
    sumber_tabel text,
    sumber_id integer,
    urutan integer,
    updated_at timestamp with time zone DEFAULT now(),
    entity_id uuid,
    driver text,
    CONSTRAINT kas_harian_jenis_transaksi_check CHECK ((jenis_transaksi = ANY (ARRAY['debet'::text, 'kredit'::text])))
);

ALTER TABLE ONLY public.kas_harian
    ADD CONSTRAINT kas_harian_pkey PRIMARY KEY (id);

CREATE TABLE public.driver (
    id bigint NOT NULL,
    status text DEFAULT 'AKTIF'::text,
    nama text NOT NULL,
    alamat text,
    ktp text NOT NULL,
    tgl_lahir date,
    no_hp text,
    sim_golongan text,
    sim_expired date,
    mulai_kerja date,
    keluar_kerja date,
    created_at timestamp with time zone DEFAULT now(),
    status_training text DEFAULT 'Training'::text,
    premi_driver numeric DEFAULT 0
);

ALTER TABLE ONLY public.driver
    ADD CONSTRAINT driver_ktp_key UNIQUE (ktp);

ALTER TABLE ONLY public.driver
    ADD CONSTRAINT driver_pkey PRIMARY KEY (id);

CREATE TABLE public.armada (
    id bigint NOT NULL,
    kode text NOT NULL,
    plat text NOT NULL,
    tipe text NOT NULL,
    layanan text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    ratio_bbm text
);

ALTER TABLE ONLY public.armada
    ADD CONSTRAINT armada_pkey PRIMARY KEY (id);

CREATE TABLE public.rute (
    id bigint NOT NULL,
    nama_rute text NOT NULL,
    jam_berangkat time without time zone NOT NULL,
    kode_rute text,
    status text DEFAULT 'AKTIF'::text,
    created_at timestamp without time zone DEFAULT now()
);

ALTER TABLE ONLY public.rute
    ADD CONSTRAINT rute_pkey PRIMARY KEY (id);

CREATE TABLE public.custom_users (
    id text DEFAULT extensions.uuid_generate_v4() NOT NULL,
    username text,
    name text NOT NULL,
    email text,
    password text NOT NULL,
    role text NOT NULL,
    access text[],
    created_at timestamp with time zone DEFAULT now(),
    user_id text,
    entity_id uuid NOT NULL
);

ALTER TABLE ONLY public.custom_users
    ADD CONSTRAINT custom_users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.custom_users
    ADD CONSTRAINT custom_users_user_id_key UNIQUE (user_id);

ALTER TABLE ONLY public.custom_users
    ADD CONSTRAINT unique_name UNIQUE (name);

CREATE TABLE public.jenis_potongan (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nama text NOT NULL,
    kategori text,
    entity_id uuid
);

ALTER TABLE ONLY public.jenis_potongan
    ADD CONSTRAINT jenis_potongan_pkey PRIMARY KEY (id);

CREATE TABLE public.premi_driver (
    tanggal date NOT NULL,
    no_premi_driver text NOT NULL,
    no_surat_jalan text,
    tanggal_berangkat date,
    tanggal_kembali date,
    driver text,
    crew text,
    no_polisi text,
    kode_unit text,
    kode_rute text,
    premi numeric DEFAULT 0,
    perpal numeric DEFAULT 0,
    potongan numeric DEFAULT 0,
    keterangan text,
    id_kas_harian uuid,
    created_at timestamp with time zone DEFAULT now(),
    jumlah numeric,
    id integer NOT NULL,
    user_id text,
    biaya_etoll numeric DEFAULT 0,
    kartu_etoll text,
    entity_id uuid,
    potongan_jaminan numeric DEFAULT 0,
    potongan_piutang numeric(15,2) DEFAULT 0,
    potongan_klaim_laka numeric(18,2) DEFAULT 0 NOT NULL
);

ALTER TABLE ONLY public.premi_driver
    ADD CONSTRAINT premi_driver_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.premi_driver
    ADD CONSTRAINT unique_no_premi_driver UNIQUE (no_premi_driver);

ALTER TABLE ONLY public.premi_driver
    ADD CONSTRAINT premi_driver_entity_id_fkey FOREIGN KEY (entity_id) REFERENCES public.entities(id) ON DELETE CASCADE;

CREATE TABLE public.custom_roles (
    id text DEFAULT extensions.uuid_generate_v4() NOT NULL,
    name text NOT NULL,
    access text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE ONLY public.custom_roles
    ADD CONSTRAINT custom_roles_pkey PRIMARY KEY (id);

CREATE TABLE public.driver_premi_rute (
    id bigint NOT NULL,
    driver character varying NOT NULL,
    nama_rute character varying NOT NULL,
    premi numeric(18,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE ONLY public.driver_premi_rute
    ADD CONSTRAINT driver_premi_rute_pkey PRIMARY KEY (id);

CREATE TABLE public.journal_details (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    journal_id uuid,
    account_id uuid,
    debit numeric(18,2) DEFAULT 0,
    credit numeric(18,2) DEFAULT 0,
    description text,
    CONSTRAINT check_debit_credit CHECK ((((debit = (0)::numeric) AND (credit > (0)::numeric)) OR ((credit = (0)::numeric) AND (debit > (0)::numeric))))
);

ALTER TABLE ONLY public.journal_details
    ADD CONSTRAINT journal_details_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.journal_details
    ADD CONSTRAINT journal_details_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);

ALTER TABLE ONLY public.journal_details
    ADD CONSTRAINT journal_details_journal_id_fkey FOREIGN KEY (journal_id) REFERENCES public.journals(id) ON DELETE CASCADE;

CREATE TABLE public.kasbon (
    id bigint NOT NULL,
    tanggal date NOT NULL,
    tanggal_realisasi date,
    waktu time without time zone DEFAULT now() NOT NULL,
    no_kasbon text NOT NULL,
    keterangan text,
    jumlah_kasbon numeric(18,2) DEFAULT 0 NOT NULL,
    jumlah_realisasi numeric(18,2) DEFAULT 0 NOT NULL,
    sisa numeric(18,2) GENERATED ALWAYS AS ((jumlah_kasbon - jumlah_realisasi)) STORED,
    status text DEFAULT 'BELUM REALISASI'::text NOT NULL,
    user_id text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    entity_id uuid
);

ALTER TABLE ONLY public.kasbon
    ADD CONSTRAINT kasbon_no_kasbon_key UNIQUE (no_kasbon);

ALTER TABLE ONLY public.kasbon
    ADD CONSTRAINT kasbon_pkey PRIMARY KEY (id);

CREATE TABLE public.kasbon_realisasi (
    id bigint NOT NULL,
    kasbon_id bigint NOT NULL,
    tanggal date NOT NULL,
    no_kasbon text NOT NULL,
    keterangan text,
    nominal numeric(18,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    entity_id uuid
);

ALTER TABLE ONLY public.kasbon_realisasi
    ADD CONSTRAINT kasbon_realisasi_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.kasbon_realisasi
    ADD CONSTRAINT kasbon_realisasi_kasbon_id_fkey FOREIGN KEY (kasbon_id) REFERENCES public.kasbon(id) ON DELETE CASCADE;

CREATE TABLE public.log_transaksi (
    id bigint NOT NULL,
    user_id text,
    tabel text NOT NULL,
    tipe text NOT NULL,
    data_lama jsonb,
    data_baru jsonb,
    waktu timestamp with time zone DEFAULT now(),
    entity_id uuid,
    source_id text
);

ALTER TABLE ONLY public.log_transaksi
    ADD CONSTRAINT log_transaksi_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.log_transaksi
    ADD CONSTRAINT log_transaksi_entity_id_fkey FOREIGN KEY (entity_id) REFERENCES public.entities(id);

CREATE TABLE public.menus (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    parent uuid,
    label text NOT NULL,
    path text,
    access text,
    icon text,
    "order" integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT now(),
    order_index bigint,
    component text
);

ALTER TABLE ONLY public.menus
    ADD CONSTRAINT menus_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.menus
    ADD CONSTRAINT menus_parent_fkey FOREIGN KEY (parent) REFERENCES public.menus(id) ON DELETE CASCADE;

CREATE TABLE public.saldo_fisik_harian (
    tanggal date NOT NULL,
    saldo_fisik numeric NOT NULL
);

ALTER TABLE ONLY public.saldo_fisik_harian
    ADD CONSTRAINT saldo_fisik_harian_pkey PRIMARY KEY (tanggal);

CREATE TABLE public.surat_jalan (
    id bigint NOT NULL,
    tanggal_berangkat date,
    tanggal_kembali date,
    driver text,
    crew text,
    no_surat_jalan text,
    no_polisi text,
    unit text,
    kode_unit text,
    kode_rute text,
    km_berangkat numeric,
    km_kembali numeric,
    snack_berangkat numeric,
    snack_kembali numeric,
    keterangan text,
    created_at timestamp without time zone DEFAULT now(),
    user_id text,
    updated_at timestamp with time zone DEFAULT now(),
    perpal_1x_keterangan text,
    perpal_2x_keterangan text,
    perpal_1x_rute text,
    perpal_2x_rute text,
    perpal_1x_tanggal date,
    perpal_2x_tanggal date,
    entity_id uuid
);

ALTER TABLE ONLY public.surat_jalan
    ADD CONSTRAINT surat_jalan_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.surat_jalan
    ADD CONSTRAINT surat_jalan_entity_id_fkey FOREIGN KEY (entity_id) REFERENCES public.entities(id) ON DELETE CASCADE;

CREATE TABLE public.uang_saku_driver (
    id bigint NOT NULL,
    tanggal date DEFAULT CURRENT_DATE NOT NULL,
    no_surat_jalan text,
    tanggal_berangkat date,
    tanggal_kembali date,
    driver text,
    crew text,
    no_polisi text,
    kode_unit text,
    kode_rute text,
    bbm numeric,
    uang_makan numeric,
    parkir numeric,
    jumlah numeric,
    kartu_etoll text,
    created_at timestamp with time zone DEFAULT now(),
    no_uang_saku text,
    id_kas_harian uuid,
    entity_id uuid
);

ALTER TABLE ONLY public.uang_saku_driver
    ADD CONSTRAINT uang_saku_driver_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.uang_saku_driver
    ADD CONSTRAINT uang_saku_driver_entity_id_fkey FOREIGN KEY (entity_id) REFERENCES public.entities(id) ON DELETE CASCADE;


-- ============================================================
-- SEED ROOT MENU "Accounting" (grup sidebar)
-- Migration lain merujuk parent id da20c1b6... (fase1b) dan
-- label 'Accounting' (fase19). Grup ini dulu dibuat di luar
-- migration; di-seed di sini supaya FK & lookup valid.
-- ============================================================
INSERT INTO public.menus (id, label, parent, order_index)
VALUES ('da20c1b6-7099-4152-9c94-1ea03f9f9458', 'Accounting', NULL, 0);
