import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Pagination from "@/components/common/Pagination";
import SearchableSelect from "@/components/common/SearchableSelect";
import {
  exportReport,
  formatReportDateRange,
  formatReportDisplayDate,
} from "@/utils/exportReport";
import { printReport } from "@/utils/printReport";
import { getWIBTimestampFromUTC } from "@/utils/time";
import { getCustomUser } from "@/lib/authUser";

type Account = {
  id: string;
  code: string;
  name: string;
  normal_balance: "D" | "C" | null;
};

type Entity = {
  id: string;
  kode: string;
  nama: string;
};

type JournalDetail = {
  id: string;
  account_id: string | null;
  debit: number | null;
  credit: number | null;
  description: string | null;
};

type Journal = {
  id: string;
  tanggal: string;
  waktu: string | null;
  reference: string | null;
  description: string | null;
  entity_id: string | null;
  journal_details: JournalDetail[];
};

type JournalDetailFull = {
  id: string;
  account_id: string | null;
  debit: number | null;
  credit: number | null;
  description: string | null;
  accounts: { code: string; name: string } | null;
};

type JournalFull = {
  id: string;
  tanggal: string;
  waktu: string | null;
  reference: string | null;
  description: string | null;
  entity_id: string | null;
  posted_by: string | null;
  created_at: string | null;
  updated_at: string | null;
  journal_details: JournalDetailFull[];
};

type LedgerLine = {
  id: string;
  journalId: string;
  tanggal: string;
  waktu: string | null;
  reference: string | null;
  description: string;
  debit: number;
  credit: number;
};

type LedgerEntry = {
  id: string;
  journalId: string;
  tanggal: string;
  waktu: string | null;
  reference: string | null;
  description: string;
  debit: number;
  credit: number;
  balance: number;
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

const formatDateId = (iso: string) => {
  if (!iso) return "-";

  const parts = iso.split("T")[0].split("-");

  if (parts.length !== 3) {
    return iso;
  }

  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const today = new Date().toISOString().slice(0, 10);
const firstDayOfMonth = `${today.slice(0, 8)}01`;

const OPENING_FETCH_SIZE = 1000;

export default function GeneralLedgerPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [ledgerLines, setLedgerLines] = useState<LedgerLine[]>([]);

  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(today);

  const [loading, setLoading] = useState(false);
  const [masterLoading, setMasterLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openingBalance, setOpeningBalance] = useState(0);
  const [selectedJournal, setSelectedJournal] = useState<JournalFull | null>(null);
  const [userCodes, setUserCodes] = useState<Record<string, string>>({});

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    const loadMasterData = async () => {
      setMasterLoading(true);

      const [accountsResult, entitiesResult] = await Promise.all([
        supabase
          .from("accounts")
          .select("id, code, name, normal_balance")
          .eq("is_active", true)
          .eq("is_posting", true)
          .order("code"),

        supabase.from("entities").select("id, kode, nama").order("nama"),
      ]);

      if (accountsResult.error) {
        setError(`Gagal memuat COA: ${accountsResult.error.message}`);
      } else {
        const accountRows = (accountsResult.data ?? []) as Account[];

        setAccounts(accountRows);

        if (accountRows.length > 0) {
          setSelectedAccountId(accountRows[0].id);
        }
      }

      if (entitiesResult.error) {
        setError(`Gagal memuat cabang: ${entitiesResult.error.message}`);
      } else {
        setEntities((entitiesResult.data ?? []) as Entity[]);
      }

      setMasterLoading(false);
    };

    loadMasterData();
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const { data } = await supabase.from("custom_users").select("id, name");

      if (!cancelled && data) {
        const map: Record<string, string> = {};

        for (const u of data as Array<{ id: string; name: string | null }>) {
          if (u.name) {
            map[u.name] = String(u.id);
          }
        }

        setUserCodes(map);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * Ambil saldo sebelum tanggal awal.
   *
   * Tidak menggunakan satu query besar karena Supabase
   * dapat membatasi hasil pada 1000 baris.
   *
   * Data diambil bertahap 1000 baris sampai selesai.
   */
  useEffect(() => {
    let cancelled = false;

    const loadOpeningBalance = async () => {
      if (!selectedAccountId || !startDate || startDate > endDate) {
        setOpeningBalance(0);
        return;
      }

      let offset = 0;
      let balance = 0;

      try {
        while (true) {
          let query = supabase
            .from("journal_details")
            .select(
              `
              debit,
              credit,
              journals!inner (
                entity_id,
                tanggal
              )
            `,
            )
            .eq("account_id", selectedAccountId)
            .lt("journals.tanggal", startDate)
            .range(offset, offset + OPENING_FETCH_SIZE - 1);

          if (selectedEntityId) {
            query = query.eq("journals.entity_id", selectedEntityId);
          }

          const { data, error: openingError } = await query;

          if (openingError) {
            throw openingError;
          }

          const rows = (data ?? []) as Array<{
            debit: number | null;
            credit: number | null;
          }>;

          for (const detail of rows) {
            balance += getBalanceChangeForAccount(
              detail.debit,
              detail.credit,
              selectedAccountId,
              accounts,
            );
          }

          if (rows.length < OPENING_FETCH_SIZE) {
            break;
          }

          offset += OPENING_FETCH_SIZE;
        }

        if (!cancelled) {
          setOpeningBalance(balance);
        }
      } catch (openingError) {
        console.error("Gagal menghitung saldo awal:", openingError);

        if (!cancelled) {
          setOpeningBalance(0);
          setError(
            openingError instanceof Error
              ? `Gagal menghitung saldo awal: ${openingError.message}`
              : "Gagal menghitung saldo awal.",
          );
        }
      }
    };

    void loadOpeningBalance();

    return () => {
      cancelled = true;
    };
  }, [selectedAccountId, selectedEntityId, startDate, endDate, accounts]);

  /*
   * Ambil SELURUH baris buku besar untuk akun + rentang tanggal terpilih.
   * Paginasi tabel dilakukan di sisi klien dari satu daftar yang sama,
   * sehingga saldo awal halaman N selalu = saldo akhir halaman N-1.
   */
  useEffect(() => {
    let cancelled = false;

    const loadLedgerLines = async () => {
      if (
        masterLoading ||
        !selectedAccountId ||
        !startDate ||
        !endDate ||
        startDate > endDate
      ) {
        setLedgerLines([]);
        setTotal(0);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const PAGE = 1000;
        let offset = 0;
        const collected: LedgerLine[] = [];

        while (true) {
          let query = supabase
            .from("journals")
            .select(
              `
              id,
              tanggal,
              waktu,
              reference,
              description,
              entity_id,
              journal_details!inner (
                id,
                account_id,
                debit,
                credit,
                description
              )
            `,
            )
            .eq("journal_details.account_id", selectedAccountId)
            .gte("tanggal", startDate)
            .lte("tanggal", endDate)
            .order("tanggal", { ascending: true })
            .order("waktu", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + PAGE - 1);

          if (selectedEntityId) {
            query = query.eq("entity_id", selectedEntityId);
          }

          const { data, error: journalError } = await query;

          if (journalError) {
            throw journalError;
          }

          const rows = (data ?? []) as Journal[];

          for (const journal of rows) {
            for (const detail of journal.journal_details ?? []) {
              if (detail.account_id && detail.account_id !== selectedAccountId) {
                continue;
              }

              collected.push({
                id: detail.id,
                journalId: journal.id,
                tanggal: journal.tanggal,
                waktu: journal.waktu,
                reference: journal.reference,
                description:
                  detail.description || journal.description || "-",
                debit: Number(detail.debit ?? 0),
                credit: Number(detail.credit ?? 0),
              });
            }
          }

          if (rows.length < PAGE) {
            break;
          }

          offset += PAGE;
        }

        collected.sort((a, b) =>
          `${a.tanggal} ${a.waktu ?? "00:00:00"} ${a.id}`.localeCompare(
            `${b.tanggal} ${b.waktu ?? "00:00:00"} ${b.id}`,
          ),
        );

        if (!cancelled) {
          setLedgerLines(collected);
          setTotal(collected.length);
        }
      } catch (journalError) {
        console.error("Gagal memuat Buku Besar:", journalError);

        if (!cancelled) {
          setError(
            journalError instanceof Error
              ? `Gagal memuat Buku Besar: ${journalError.message}`
              : "Gagal memuat Buku Besar.",
          );
          setLedgerLines([]);
          setTotal(0);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadLedgerLines();

    return () => {
      cancelled = true;
    };
  }, [
    selectedAccountId,
    selectedEntityId,
    startDate,
    endDate,
    masterLoading,
  ]);

  /*
   * Jika filter berubah, kembali ke halaman pertama.
   */
  useEffect(() => {
    setPage(1);
  }, [selectedAccountId, selectedEntityId, startDate, endDate]);

  /*
   * Saldo awal halaman aktif = saldo sebelum periode + mutasi baris
   * sebelum offset halaman ini. Sumber datanya SATU daftar yang juga
   * dipakai tabel, jadi tidak mungkin melenceng dari saldo akhir halaman
   * sebelumnya.
   */
  const pageOpeningBalance = useMemo(() => {
    const from = (page - 1) * pageSize;

    if (from <= 0) {
      return openingBalance;
    }

    let balance = openingBalance;

    for (const line of ledgerLines.slice(0, from)) {
      balance += getBalanceChangeForAccount(
        line.debit,
        line.credit,
        selectedAccountId,
        accounts,
      );
    }

    return balance;
  }, [
    ledgerLines,
    page,
    pageSize,
    openingBalance,
    selectedAccountId,
    accounts,
  ]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(total / pageSize));

    if (page > maxPage) {
      setPage(maxPage);
    }

    if (total === 0 && page !== 1) {
      setPage(1);
    }
  }, [total, page, pageSize]);

  const selectedAccount = accounts.find(
    (account) => account.id === selectedAccountId,
  );

  const normalBalance = selectedAccount?.normal_balance ?? "D";

  const getBalanceChange = (debit: number, credit: number) => {
    return normalBalance === "D" ? debit - credit : credit - debit;
  };

  const ledger = useMemo(() => {
    if (!selectedAccountId || startDate > endDate) {
      return {
        openingBalance: 0,
        entries: [] as LedgerEntry[],
        totalDebit: 0,
        totalCredit: 0,
      };
    }

    const from = (page - 1) * pageSize;
    const pageLines = ledgerLines.slice(from, from + pageSize);

    let runningBalance = pageOpeningBalance;

    const entries: LedgerEntry[] = pageLines.map((line) => {
      runningBalance += getBalanceChange(line.debit, line.credit);

      return { ...line, balance: runningBalance };
    });

    return {
      openingBalance: pageOpeningBalance,
      entries,
      totalDebit: entries.reduce((totalValue, entry) => totalValue + entry.debit, 0),
      totalCredit: entries.reduce((totalValue, entry) => totalValue + entry.credit, 0),
    };
  }, [
    ledgerLines,
    normalBalance,
    selectedAccountId,
    startDate,
    endDate,
    pageOpeningBalance,
    page,
    pageSize,
  ]);

  const formatBalance = (value: number) => {
    if (value === 0) {
      return "";
    }

    return formatCurrency(value);
  };

  /*
   * Saldo akhir seluruh periode (bukan hanya halaman aktif).
   * Dipakai untuk baris Saldo Akhir di tabel, export, dan cetak.
   */
  const overallDebit = useMemo(
    () => ledgerLines.reduce((sum, line) => sum + line.debit, 0),
    [ledgerLines],
  );

  const overallCredit = useMemo(
    () => ledgerLines.reduce((sum, line) => sum + line.credit, 0),
    [ledgerLines],
  );

  const endingBalance = useMemo(() => {
    let balance = openingBalance;

    for (const line of ledgerLines) {
      balance += getBalanceChangeForAccount(
        line.debit,
        line.credit,
        selectedAccountId,
        accounts,
      );
    }

    return balance;
  }, [ledgerLines, openingBalance, selectedAccountId, accounts]);

  const fetchAllFilteredLedgerEntries = async (): Promise<LedgerEntry[]> => {
    if (!selectedAccountId || !startDate || !endDate || startDate > endDate) {
      return [];
    }

    const PAGE_SIZE = 1000;
    let offset = 0;
    const allEntries: LedgerEntry[] = [];

    while (true) {
      let query = supabase
        .from("journals")
        .select(
          `
            id,
            tanggal,
            waktu,
            reference,
            description,
            entity_id,
            journal_details!inner (
              id,
              debit,
              credit,
              description
            )
          `,
        )
        .eq("journal_details.account_id", selectedAccountId)
        .gte("tanggal", startDate)
        .lte("tanggal", endDate)
        .order("tanggal", {
          ascending: true,
        })
        .order("waktu", {
          ascending: true,
        })
        .order("id", {
          ascending: true,
        })
        .range(offset, offset + PAGE_SIZE - 1);

      if (selectedEntityId) {
        query = query.eq("entity_id", selectedEntityId);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) {
        throw fetchError;
      }

      const rows = (data ?? []) as Journal[];

      for (const journal of rows) {
        for (const detail of journal.journal_details ?? []) {
          allEntries.push({
            id: detail.id,
            journalId: journal.id,
            tanggal: journal.tanggal,
            waktu: journal.waktu,
            reference: journal.reference,
            description: detail.description || journal.description || "-",
            debit: Number(detail.debit ?? 0),
            credit: Number(detail.credit ?? 0),
            balance: 0,
          });
        }
      }

      if (rows.length < PAGE_SIZE) {
        break;
      }

      offset += PAGE_SIZE;
    }

    allEntries.sort((a, b) => {
      const first = `${a.tanggal} ${a.waktu ?? "00:00:00"}`;

      const second = `${b.tanggal} ${b.waktu ?? "00:00:00"}`;

      return first.localeCompare(second);
    });

    let runningBalance = openingBalance;

    return allEntries.map((entry) => {
      runningBalance += getBalanceChange(entry.debit, entry.credit);

      return {
        ...entry,
        balance: runningBalance,
      };
    });
  };

  const handleExportExcel = async () => {
    try {
      const rows = await fetchAllFilteredLedgerEntries();

      const accountName = selectedAccount
        ? `${selectedAccount.code} - ${selectedAccount.name}`
        : "Buku Besar";

      const exportRows = [
        {
          tanggal: "",
          reference: "",
          description: `Saldo Awal - ${accountName}`,
          debit: 0,
          credit: 0,
          balance: openingBalance,
        },
        ...rows.map((row) => ({
          ...row,
          tanggal: formatDateId(row.tanggal),
        })),
        {
          tanggal: "",
          reference: "",
          description: "Saldo Akhir",
          debit: overallDebit,
          credit: overallCredit,
          balance: endingBalance,
        },
      ];

      exportReport({
        filename: `General_Ledger_${formatReportDateRange(
          new Date(`${startDate}T00:00:00`),
          new Date(`${endDate}T00:00:00`),
        )}.xlsx`,

        sheetName: "General Ledger",

        columns: [
          {
            label: "Tanggal",
            key: "tanggal",
          },
          {
            label: "Referensi",
            key: "reference",
          },
          {
            label: "Keterangan",
            key: "description",
          },
          {
            label: "Debit",
            key: "debit",
            format: (value) =>
              Number(value ?? 0) ? formatCurrency(Number(value)) : "",
          },
          {
            label: "Kredit",
            key: "credit",
            format: (value) =>
              Number(value ?? 0) ? formatCurrency(Number(value)) : "",
          },
          {
            label: "Saldo",
            key: "balance",
            format: (value) => formatBalance(Number(value ?? 0)),
          },
        ],

        rows: exportRows,
      });
    } catch (error) {
      console.error("Export General Ledger gagal:", error);

      alert("Gagal melakukan export General Ledger.");
    }
  };

  const handlePrint = async () => {
    try {
      const rows = await fetchAllFilteredLedgerEntries();

      const accountName = selectedAccount
        ? `${selectedAccount.code} - ${selectedAccount.name}`
        : "Buku Besar";

      const printRows = [
        {
          tanggal: "",
          reference: "",
          description: `Saldo Awal - ${accountName}`,
          debit: 0,
          credit: 0,
          balance: openingBalance,
        },
        ...rows.map((row) => ({
          ...row,
          tanggal: formatDateId(row.tanggal),
        })),
        {
          tanggal: "",
          reference: "",
          description: "Saldo Akhir",
          debit: overallDebit,
          credit: overallCredit,
          balance: endingBalance,
        },
      ];

      const currentUser = getCustomUser();

      const printedBy = currentUser?.name || "-";

      printReport({
        title: "GENERAL LEDGER",

        period: `${formatReportDisplayDate(
          new Date(`${startDate}T00:00:00`),
        )} s/d ${formatReportDisplayDate(new Date(`${endDate}T00:00:00`))}`,

        orientation: "landscape",

        printedBy,

        columns: [
          {
            label: "Tanggal",
            key: "tanggal",
          },
          {
            label: "Referensi",
            key: "reference",
          },
          {
            label: "Keterangan",
            key: "description",
          },
          {
            label: "Debit",
            key: "debit",
            align: "right",
            format: (value) =>
              Number(value ?? 0) ? formatCurrency(Number(value)) : "",
          },
          {
            label: "Kredit",
            key: "credit",
            align: "right",
            format: (value) =>
              Number(value ?? 0) ? formatCurrency(Number(value)) : "",
          },
          {
            label: "Saldo",
            key: "balance",
            align: "right",
            format: (value) => formatBalance(Number(value ?? 0)),
          },
        ],

        rows: printRows,
      });
    } catch (error) {
      console.error("Print General Ledger gagal:", error);

      alert("Gagal mencetak General Ledger.");
    }
  };

  const openJournal = async (journalId: string) => {
    try {
      const { data, error } = await supabase
        .from("journals")
        .select(
          `
          id,
          tanggal,
          waktu,
          reference,
          description,
          entity_id,
          posted_by,
          created_at,
          updated_at,
          journal_details(
            id,
            account_id,
            debit,
            credit,
            description,
            accounts(code, name)
          )
        `,
        )
        .eq("id", journalId)
        .single();

      if (error) {
        throw error;
      }

      setSelectedJournal(data as unknown as JournalFull);
    } catch (err) {
      console.error("Gagal memuat jurnal:", err);
      alert("Gagal memuat detail jurnal.");
    }
  };

  return (
    <div className="p-4 bg-white rounded shadow space-y-4">
      <div className="grid gap-4 rounded-md border border-gray-200 bg-white p-4 md:grid-cols-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Akun COA
          </label>

          <SearchableSelect
            value={selectedAccountId}
            options={accounts.map((account) => ({
              value: account.id,
              label: `${account.code} - ${account.name}`,
              searchText: `${account.code} ${account.name}`,
            }))}
            onChange={setSelectedAccountId}
            disabled={masterLoading}
            placeholder="Pilih akun"
            clearLabel="-- PILIH AKUN --"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Cabang
          </label>

          <select
            value={selectedEntityId}
            onChange={(event) => setSelectedEntityId(event.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="">Semua Cabang</option>

            {entities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.kode} - {entity.nama}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Dari Tanggal
          </label>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
            }}
            onClick={(e) => {
              const input = e.currentTarget as HTMLInputElement & {
                showPicker?: () => void;
              };
              input.showPicker?.();
            }}
            className="cursor-pointer w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Sampai Tanggal
          </label>

          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
            }}
            onClick={(e) => {
              const input = e.currentTarget as HTMLInputElement & {
                showPicker?: () => void;
              };
              input.showPicker?.();
            }}
            className="cursor-pointer w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 mb-4 py-4">
        <button
          type="button"
          onClick={handleExportExcel}
          disabled={loading || !selectedAccountId || startDate > endDate}
          className="bg-green-600 text-white px-3 py-1 rounded flex items-center gap-2"
        >
          Export Excel
        </button>

        <button
          type="button"
          onClick={handlePrint}
          disabled={loading || !selectedAccountId || startDate > endDate}
          className="bg-blue-600 text-white px-3 py-1 rounded flex items-center gap-2"
        >
          Cetak
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {startDate > endDate && (
        <div className="mt-4 rounded-md border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
          Tanggal awal tidak boleh melebihi tanggal akhir.
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100 text-gray-700">
            <tr>
              <th className="px-4 py-3 text-left">Tanggal</th>

              <th className="px-4 py-3 text-left">Referensi</th>

              <th className="px-4 py-3 text-left">Keterangan</th>

              <th className="px-4 py-3 text-center">Debit</th>

              <th className="px-4 py-3 text-center">Kredit</th>

              <th className="px-4 py-3 text-center">Saldo</th>
            </tr>
          </thead>

          <tbody>
            {!loading && selectedAccount && (
              <tr className="border-t bg-blue-50 font-medium text-gray-800">
                <td className="px-4 py-3" colSpan={5}>
                  Saldo Awal — {selectedAccount.code} - {selectedAccount.name}
                </td>

                <td className="px-4 py-3 text-right">
                  {formatBalance(ledger.openingBalance)}
                </td>
              </tr>
            )}

            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Memuat Buku Besar...
                </td>
              </tr>
            )}

            {!loading && ledger.entries.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Tidak ada mutasi pada periode ini.
                </td>
              </tr>
            )}

            {!loading &&
              ledger.entries.map((entry) => (
                <tr key={entry.id} className="border-t">
                  <td className="px-4 py-3 whitespace-nowrap text-left">
                    {formatDateId(entry.tanggal)}
                  </td>

                  <td className="px-4 py-3 text-left">
                    {entry.reference ? (
                      <button
                        type="button"
                        onClick={() => openJournal(entry.journalId)}
                        className="inline-flex items-center gap-1 rounded font-medium text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        {entry.reference}
                      </button>
                    ) : (
                      "-"
                    )}
                  </td>

                  <td className="px-4 py-3 text-left">{entry.description}</td>

                  <td className="px-4 py-3 text-right">
                    {entry.debit ? formatCurrency(entry.debit) : ""}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {entry.credit ? formatCurrency(entry.credit) : ""}
                  </td>

                  <td className="px-4 py-3 text-right font-medium">
                    {formatBalance(entry.balance)}
                  </td>
                </tr>
              ))}

            {!loading && selectedAccount && (
              <tr className="border-t bg-gray-100 font-semibold">
                <td className="px-4 py-3" colSpan={3}>
                  Saldo Akhir
                </td>

                <td className="px-4 py-3 text-right">
                  {overallDebit ? formatCurrency(overallDebit) : ""}
                </td>

                <td className="px-4 py-3 text-right">
                  {overallCredit ? formatCurrency(overallCredit) : ""}
                </td>

                <td className="px-4 py-3 text-right">
                  {formatBalance(endingBalance)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        meta={{
          page,
          pageSize,
          total,
          totalPages,
          from: total === 0 ? 0 : (page - 1) * pageSize,
          to: total === 0 ? 0 : Math.min(page * pageSize - 1, total - 1),
          hasPreviousPage: page > 1,
          hasNextPage: page < totalPages,
        }}
        onPageChange={setPage}
        onPageSizeChange={(newPageSize) => {
          setPageSize(newPageSize);
          setPage(1);
        }}
      />

      {selectedJournal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-800">
                  Detail Jurnal
                </h3>

                <p className="mt-0.5 text-xs text-slate-500">
                  Rincian transaksi jurnal
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedJournal(null)}
                className="-mr-1 -mt-1 rounded p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 px-5 py-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-400">Tanggal</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">
                  {formatDateId(selectedJournal.tanggal)}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-400">No. Referensi</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">
                  {selectedJournal.reference || "-"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-400">Tanggal &amp; Jam Updated</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">
                  {getWIBTimestampFromUTC(selectedJournal.updated_at ?? selectedJournal.created_at ?? "")}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-400">Input Oleh</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">
                  {userCodes[selectedJournal.posted_by ?? ""] ?? selectedJournal.posted_by ?? "-"}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-center font-semibold">
                      Kode Akun
                    </th>
                    <th className="px-4 py-2.5 text-center font-semibold">
                      Nama Akun
                    </th>
                    <th className="px-4 py-2.5 text-center font-semibold">
                      Keterangan
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Debit
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Kredit
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {(selectedJournal.journal_details ?? []).map((detail) => (
                    <tr
                      key={detail.id}
                      className="border-t border-slate-100 align-top"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
                        {detail.accounts?.code || "-"}
                      </td>

                      <td className="px-4 py-2.5 text-slate-700">
                        {detail.accounts?.name || "-"}
                      </td>

                      <td className="px-4 py-2.5 text-slate-600">
                        {detail.description || "-"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-800">
                        {detail.debit ? formatCurrency(Number(detail.debit)) : ""}
                      </td>

                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-800">
                        {detail.credit ? formatCurrency(Number(detail.credit)) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>

                <tfoot className="bg-slate-100 text-sm">
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-3 text-center font-semibold text-slate-700"
                    >
                      Total
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-800">
                      {formatCurrency(
                        selectedJournal.journal_details.reduce(
                          (sum, d) => sum + Number(d.debit ?? 0),
                          0,
                        ),
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-800">
                      {formatCurrency(
                        selectedJournal.journal_details.reduce(
                          (sum, d) => sum + Number(d.credit ?? 0),
                          0,
                        ),
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="border-t border-slate-200 px-5 py-3 text-right">
              <button
                type="button"
                onClick={() => setSelectedJournal(null)}
                className="rounded-md bg-slate-800 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-900"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/*
 * Helper untuk menghitung perubahan saldo
 * berdasarkan normal balance akun.
 */
function getBalanceChangeForAccount(
  debit: number | null,
  credit: number | null,
  accountId: string,
  accounts: Account[],
): number {
  const account = accounts.find((item) => item.id === accountId);

  const normalBalance = account?.normal_balance ?? "D";

  const debitValue = Number(debit ?? 0);

  const creditValue = Number(credit ?? 0);

  return normalBalance === "D"
    ? debitValue - creditValue
    : creditValue - debitValue;
}
