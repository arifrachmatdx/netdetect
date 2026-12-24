"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Filter, RefreshCw, Smartphone, Wifi } from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PaginationBar } from "@/components/PaginationBar";
import { StatusPulse } from "@/components/StatusPulse";
import { TableFilters } from "@/components/TableFilters";
import { useConfirm } from "@/hooks/useConfirm";
import { usePagination } from "@/hooks/usePagination";
import { api, userFacingError } from "@/lib/api";

type Lease = {
  hostname?: string;
  alias?: string;
  raw_hostname?: string;
  address?: string;
  mac_address: string;
  hotspot_logged_in?: boolean;
  hotspot_user?: string;
  active?: boolean;
};

type HotspotUser = {
  id?: string;
  user?: string;
  address?: string;
  mac_address?: string;
  uptime?: string;
};

type Row = Lease & { uptime?: string };

function deviceName(l: Lease) {
  const alias = (l.alias || "").trim();
  if (alias) return alias;
  const name = (l.hostname || "").trim();
  if (name && name !== "-") return name;
  return l.address || "Perangkat";
}

function deviceSub(l: Lease) {
  const raw = (l.raw_hostname || "").trim();
  const shown = deviceName(l);
  if (raw && raw !== "-" && raw !== shown) return raw;
  return "";
}

function normMac(mac?: string) {
  return (mac || "").trim().toUpperCase().replace(/-/g, ":");
}

export default function DevicesPage() {
  const { id } = useParams();
  const rid = String(id);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [hotspot, setHotspot] = useState<{ enabled?: boolean; active?: HotspotUser[]; active_count?: number } | null>(null);
  const [filter, setFilter] = useState<"all" | "online">("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      const [leaseData, hs] = await Promise.all([
        api<{ leases: Lease[] }>(`/api/routers/${rid}/leases`),
        api<any>(`/api/routers/${rid}/hotspot`).catch(() => null),
      ]);
      setLeases(leaseData.leases || []);
      setHotspot(hs);
      setError("");
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memuat data perangkat."));
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [rid]);

  useEffect(() => {
    setLoading(true);
    load();
    const t = setInterval(() => load({ silent: true }), 30000);
    return () => clearInterval(t);
  }, [load]);

  const uptimeByMac = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of hotspot?.active || []) {
      const mac = normMac(u.mac_address);
      if (mac) map.set(mac, u.uptime || "");
    }
    return map;
  }, [hotspot]);

  const rows: Row[] = useMemo(
    () =>
      leases.map((l) => ({
        ...l,
        uptime: uptimeByMac.get(normMac(l.mac_address)),
      })),
    [leases, uptimeByMac]
  );

  const onlineCount = useMemo(() => rows.filter((r) => r.hotspot_logged_in).length, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((l) => {
      if (filter === "online" && !l.hotspot_logged_in) return false;
      if (!needle) return true;
      const hay = [l.hostname, l.alias, l.address, l.mac_address, l.hotspot_user]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, q, filter]);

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
  } = usePagination(filtered, 10, `${q}|${filter}`);

  const selectableMacs = useMemo(
    () => pageItems.filter((l) => l.hotspot_logged_in).map((l) => l.mac_address),
    [pageItems]
  );

  async function forceRelogin(macs: string[]) {
    if (!macs.length) return;
    const ok = await confirm({
      title: "Minta login ulang Hotspot?",
      description: `${macs.length} perangkat akan diputus sesi Hotspot dan diminta login ulang.`,
      confirmLabel: "Login ulang",
      cancelLabel: "Batal",
      tone: "warning",
    });
    if (!ok) return;
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const data = await api<{ message?: string }>(`/api/routers/${rid}/hotspot/force-relogin`, {
        method: "POST",
        body: JSON.stringify({ mac_addresses: macs }),
      });
      setMsg(data.message || "Perangkat diminta login ulang");
      setSelected([]);
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memproses login ulang Hotspot."));
    } finally {
      setBusy(false);
    }
  }

  async function forceAllOnline() {
    const macs = rows.filter((r) => r.hotspot_logged_in).map((r) => r.mac_address);
    if (!macs.length) return;
    await forceRelogin(macs);
  }

  function toggle(mac: string, on: boolean) {
    setSelected((prev) => (on ? [...new Set([...prev, mac])] : prev.filter((m) => m !== mac)));
  }

  function toggleAll(on: boolean) {
    setSelected(on ? selectableMacs : []);
  }

  if (loading) {
    return <LoadingScreen fullScreen={false} className="min-h-[55vh] rounded-2xl" />;
  }

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="animate-fade-up flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <Smartphone className="h-5 w-5 shrink-0 text-emerald-400" />
          <h2 className="page-title">Perangkat & Hotspot</h2>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:flex lg:w-auto">
          <button
            type="button"
            className="btn-soft w-full lg:w-auto"
            disabled={!selected.length || busy}
            onClick={() => forceRelogin(selected)}
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${busy ? "animate-spin" : ""}`} />
            <span className="truncate">Login ulang terpilih ({selected.length})</span>
          </button>
          <button
            type="button"
            className="btn-danger w-full lg:w-auto"
            disabled={!onlineCount || busy}
            onClick={forceAllOnline}
          >
            <Wifi className="h-4 w-4 shrink-0" />
            <span className="truncate">Login ulang semua</span>
          </button>
        </div>
      </div>

      <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card animate-fade-up p-4">
          <p className="text-xs text-slate-400">Semua perangkat</p>
          <p className="mono mt-2 text-2xl font-bold text-slate-50">{rows.length}</p>
        </div>
        <div className="card animate-fade-up p-4">
          <p className="text-xs text-slate-400">Sedang login Hotspot</p>
          <div className="mt-2 flex items-center gap-2">
            <p className="mono text-2xl font-bold text-emerald-300">{onlineCount}</p>
            <StatusPulse ok={onlineCount > 0} />
          </div>
        </div>
        <div className="card animate-fade-up col-span-2 p-4 sm:col-span-1">
          <p className="text-xs text-slate-400">Status Hotspot</p>
          <div className="mt-2">
            <StatusPulse
              ok={!!hotspot?.enabled}
              label={hotspot?.enabled ? "Aktif & siap dipakai" : "Tidak aktif"}
            />
          </div>
        </div>
      </div>

      <TableFilters
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari perangkat (nama, IP, atau MAC)"
        searchLabel="Cari perangkat"
        filters={[
          {
            key: "status",
            icon: Filter,
            value: filter,
            onChange: (v) => setFilter(v as "all" | "online"),
            options: [
              { value: "all", label: "Semua perangkat" },
              { value: "online", label: "Sedang login Hotspot" },
            ],
            placeholder: "Semua perangkat",
          },
        ]}
      />

      {msg && <p className="alert-ok">{msg}</p>}
      {error && <p className="alert-error">{error}</p>}

      {/* Mobile */}
      <div className="stagger space-y-2 md:hidden">
        {pageItems.map((l) => {
          const can = !!l.hotspot_logged_in;
          return (
            <div key={l.mac_address + l.address} className="card animate-fade-up p-3.5">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-emerald-500"
                  disabled={!can}
                  checked={selected.includes(l.mac_address)}
                  onChange={(e) => toggle(l.mac_address, e.target.checked)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-slate-100">{deviceName(l)}</p>
                    {can ? (
                      <span className="badge bg-emerald-500/15 text-emerald-300">
                        {l.hotspot_user || "Login"}
                      </span>
                    ) : (
                      <span className="badge bg-white/5 text-slate-500">Belum login</span>
                    )}
                  </div>
                  {deviceSub(l) ? (
                    <p className="mt-0.5 truncate text-xs text-slate-500">{deviceSub(l)}</p>
                  ) : null}
                  <p className="mono mt-1 text-xs text-slate-500">{l.address}</p>
                  <p className="mono text-[11px] text-slate-600">{l.mac_address}</p>
                  {l.uptime ? <p className="mt-1 text-xs text-slate-500">Online {l.uptime}</p> : null}
                  {can && (
                    <button
                      type="button"
                      className="btn-soft mt-3 !px-3 !py-1.5 text-xs"
                      disabled={busy}
                      onClick={() => forceRelogin([l.mac_address])}
                    >
                      Login ulang
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {!filtered.length && (
          <div className="card p-8 text-center text-sm text-slate-500">
            {q.trim() || filter !== "all"
              ? "Tidak ada hasil untuk filter ini"
              : "Tidak ada perangkat"}
          </div>
        )}
      </div>

      {/* Desktop */}
      <div className="card table-wrap hidden animate-fade-up md:block">
        <div className="overflow-x-auto">
          <table className="table-dark">
            <thead>
              <tr>
                <th className="w-10">
                  <input
                    type="checkbox"
                    className="accent-emerald-500"
                    disabled={!selectableMacs.length}
                    checked={!!selectableMacs.length && selectableMacs.every((m) => selected.includes(m))}
                    onChange={(e) => toggleAll(e.target.checked)}
                    aria-label="Pilih semua di halaman ini"
                  />
                </th>
                <th>Nama perangkat</th>
                <th>IP</th>
                <th>MAC</th>
                <th>Status Hotspot</th>
                <th>Durasi</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pageItems.map((l) => {
                const can = !!l.hotspot_logged_in;
                return (
                  <tr key={l.mac_address + l.address}>
                    <td>
                      <input
                        type="checkbox"
                        className="accent-emerald-500"
                        disabled={!can}
                        checked={selected.includes(l.mac_address)}
                        onChange={(e) => toggle(l.mac_address, e.target.checked)}
                      />
                    </td>
                    <td className="font-medium text-slate-100">
                      <div>{deviceName(l)}</div>
                      {deviceSub(l) ? (
                        <div className="mt-0.5 text-xs font-normal text-slate-500">{deviceSub(l)}</div>
                      ) : null}
                    </td>
                    <td className="mono text-slate-400">{l.address}</td>
                    <td className="mono text-[11px] text-slate-500">{l.mac_address}</td>
                    <td>
                      {can ? (
                        <span className="inline-flex items-center gap-2">
                          <StatusPulse />
                          <span className="badge bg-emerald-500/15 text-emerald-300">
                            {l.hotspot_user || "Login"}
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Belum login</span>
                      )}
                    </td>
                    <td className="mono text-xs text-slate-500">{l.uptime || "—"}</td>
                    <td className="text-right">
                      {can ? (
                        <button
                          type="button"
                          className="btn-soft !px-3 !py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => forceRelogin([l.mac_address])}
                        >
                          Login ulang
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    {q.trim() || filter !== "all"
                      ? "Tidak ada hasil untuk filter ini"
                      : "Tidak ada perangkat"}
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

      <div className="md:hidden">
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
  );
}
