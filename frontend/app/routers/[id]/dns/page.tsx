"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Filter, Globe } from "lucide-react";
import {
  BlockDomainDialog,
  BlockDeviceOption,
  BlockDomainResult,
} from "@/components/BlockDomainDialog";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PaginationBar } from "@/components/PaginationBar";
import { TableFilters } from "@/components/TableFilters";
import { usePagination } from "@/hooks/usePagination";
import { api, userFacingError } from "@/lib/api";

export default function DnsPage() {
  const { id } = useParams();
  const rid = String(id);
  const [entries, setEntries] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [devices, setDevices] = useState<BlockDeviceOption[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [blockDomainName, setBlockDomainName] = useState<string | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      const [dns, blocked, deviceBlocks, leases] = await Promise.all([
        api<any>(`/api/routers/${rid}/dns-cache?limit=40`),
        api<any>(`/api/routers/${rid}/blocked`).catch(() => ({ blocked: [] })),
        api<any>(`/api/routers/${rid}/device-blocks`).catch(() => ({ blocks: [] })),
        api<any>(`/api/routers/${rid}/leases`).catch(() => ({ leases: [] })),
      ]);
      setEntries(dns.entries || []);
      const names = new Set<string>();
      for (const item of blocked.blocked || []) {
        const cat = String(item.category || "").trim();
        if (cat) names.add(cat);
      }
      for (const item of deviceBlocks.blocks || []) {
        const cat = String(item.category || "").trim();
        if (cat) names.add(cat);
      }
      setCategories([...names].sort((a, b) => a.localeCompare(b, "id")));

      const activeLeases = (leases.leases || []).filter((x: any) => x.active);
      setDevices(
        activeLeases.map((l: any) => {
          const hostname = String(l.alias || l.hostname || l.raw_hostname || "").trim();
          const ip = String(l.address || "").trim();
          const mac = String(l.mac_address || "").trim();
          return {
            mac_address: mac,
            label: hostname && hostname !== "-" ? hostname : ip || mac || "Perangkat",
            ip_address: ip || undefined,
            hostname: hostname && hostname !== "-" ? hostname : undefined,
          };
        })
      );
      setError("");
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memuat log domain."));
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [rid]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (statusFilter === "blocked" && !e.blocked) return false;
      if (statusFilter === "open" && e.blocked) return false;
      if (needle && !String(e.name || "").toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [entries, q, statusFilter]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    pageItems,
    total,
    totalPages,
    from,
    to,
  } = usePagination(filtered, 10, `${q}|${statusFilter}`);

  async function submitBlock(result: BlockDomainResult) {
    if (!blockDomainName) return;
    setBlockBusy(true);
    setMsg("");
    setError("");
    try {
      if (result.scope === "device") {
        await api(`/api/routers/${rid}/device-block`, {
          method: "POST",
          body: JSON.stringify({
            domain: blockDomainName,
            category: result.category,
            mac_address: result.mac_address,
            ip_address: result.ip_address,
            hostname: result.hostname,
          }),
        });
        setMsg(
          `Diblokir untuk ${result.hostname || result.mac_address} di kategori ${result.category}: ${blockDomainName}`
        );
      } else {
        await api(`/api/routers/${rid}/block`, {
          method: "POST",
          body: JSON.stringify({ domain: blockDomainName, category: result.category }),
        });
        setMsg(`Diblokir untuk semua perangkat di kategori ${result.category}: ${blockDomainName}`);
      }
      setBlockDomainName(null);
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memblokir domain."));
    } finally {
      setBlockBusy(false);
    }
  }

  if (loading) {
    return <LoadingScreen fullScreen={false} className="min-h-[55vh] rounded-2xl" />;
  }

  return (
    <div className="space-y-4">
      <BlockDomainDialog
        open={!!blockDomainName}
        domain={blockDomainName || ""}
        categories={categories}
        devices={devices}
        busy={blockBusy}
        onCancel={() => !blockBusy && setBlockDomainName(null)}
        onConfirm={submitBlock}
      />

      <div className="animate-fade-up flex items-center gap-2">
        <Globe className="h-5 w-5 text-indigo-400" />
        <h2 className="page-title">Log Domain</h2>
      </div>

      <TableFilters
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari domain di log"
        searchLabel="Cari domain"
        filters={[
          {
            key: "status",
            icon: Filter,
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: "all", label: "Semua status" },
              { value: "blocked", label: "Sudah diblokir" },
              { value: "open", label: "Belum diblokir" },
            ],
            placeholder: "Semua status",
          },
        ]}
      />

      {msg && <p className="alert-ok">{msg}</p>}
      {error && <p className="alert-error">{error}</p>}

      <div className="stagger space-y-2 md:hidden">
        {pageItems.map((e) => (
          <div key={e.name} className="card animate-fade-up flex items-center justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <p className="mono truncate text-sm font-medium text-slate-100">{e.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">{e.hits || 1}x</p>
            </div>
            {e.blocked ? (
              <span className="badge shrink-0 bg-red-500/15 text-red-300">Diblokir</span>
            ) : (
              <button
                type="button"
                className="btn-danger shrink-0 !px-3 !py-1.5 text-xs"
                onClick={() => setBlockDomainName(e.name)}
              >
                Blokir
              </button>
            )}
          </div>
        ))}
        {!filtered.length && (
          <div className="card p-8 text-center text-sm text-slate-500">
            {q.trim() || statusFilter !== "all"
              ? "Tidak ada hasil untuk filter ini"
              : "Tidak ada data"}
          </div>
        )}
        <PaginationBar
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          total={total}
          from={from}
          to={to}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      <div className="card table-wrap hidden animate-fade-up md:block [animation-delay:0.08s]">
        <div className="overflow-x-auto">
          <table className="table-dark">
            <thead>
              <tr>
                <th>Domain</th>
                <th>Hit</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pageItems.map((e) => (
                <tr key={e.name}>
                  <td className="mono text-slate-200">{e.name}</td>
                  <td className="mono text-slate-500">{e.hits || 1}</td>
                  <td className="text-right">
                    {e.blocked ? (
                      <span className="badge bg-red-500/15 text-red-300">Diblokir</span>
                    ) : (
                      <button
                        type="button"
                        className="btn-danger !px-3 !py-1.5 text-xs"
                        onClick={() => setBlockDomainName(e.name)}
                      >
                        Blokir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-slate-500">
                    {q.trim() || statusFilter !== "all"
                      ? "Tidak ada hasil untuk filter ini"
                      : "Tidak ada data"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-white/5 px-3 pb-2">
          <PaginationBar
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            total={total}
            from={from}
            to={to}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>
    </div>
  );
}
