"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Ban, ChevronDown, ChevronRight, FolderPlus, Layers, Smartphone } from "lucide-react";
import { ComboSelect } from "@/components/ComboSelect";
import { DomainSuggest } from "@/components/DomainSuggest";
import { PaginationBar } from "@/components/PaginationBar";
import { SelectMenu } from "@/components/SelectMenu";
import { LoadingScreen } from "@/components/LoadingScreen";
import { TableFilters } from "@/components/TableFilters";
import { useConfirm } from "@/hooks/useConfirm";
import { usePagination } from "@/hooks/usePagination";
import { api, userFacingError } from "@/lib/api";
import {
  defaultSelectedDomains,
  getDomainSuggestions,
  normalizeTypedDomain,
  resolveBlockPrimary,
} from "@/lib/blockSuggestions";

type BlockedItem = {
  id: string;
  name: string;
  address?: string;
  category?: string;
  hasWww?: boolean;
};

function baseDomain(name: string) {
  const n = String(name || "").trim().toLowerCase();
  return n.startsWith("www.") ? n.slice(4) : n;
}

/** Collapse apex + www twins into one display row (like Satu perangkat). */
function collapseWwwTwins(items: BlockedItem[]): BlockedItem[] {
  const byBase = new Map<string, BlockedItem>();
  for (const item of items) {
    const raw = String(item.name || "").trim().toLowerCase();
    const base = baseDomain(raw);
    const isWww = raw.startsWith("www.");
    const prev = byBase.get(base);
    if (!prev) {
      byBase.set(base, {
        ...item,
        id: item.id,
        name: base,
        hasWww: isWww || undefined,
      });
      continue;
    }
    byBase.set(base, {
      ...prev,
      // Prefer apex entry id/address when available
      id: isWww ? prev.id : item.id,
      name: base,
      address: isWww ? prev.address : item.address || prev.address,
      category: item.category || prev.category,
      hasWww: true,
    });
  }
  return [...byBase.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
}

export default function BlockPage() {
  const { id } = useParams();
  const rid = String(id);
  const [mode, setMode] = useState<"global" | "device">("global");
  const [category, setCategory] = useState("");
  const [domain, setDomain] = useState("");
  const [blocked, setBlocked] = useState<BlockedItem[]>([]);
  const [leases, setLeases] = useState<any[]>([]);
  const [deviceBlocks, setDeviceBlocks] = useState<any[]>([]);
  const [mac, setMac] = useState("");
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});
  const [openDeviceCats, setOpenDeviceCats] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedSuggestions, setSelectedSuggestions] = useState<string[]>([]);
  const [listQ, setListQ] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const { confirm, dialog: confirmDialog } = useConfirm();

  const domainSuggestions = useMemo(() => getDomainSuggestions(domain), [domain]);

  useEffect(() => {
    // Optional chips stay visible but unchecked by default
    setSelectedSuggestions(defaultSelectedDomains(domainSuggestions.items));
  }, [domainSuggestions]);

  useEffect(() => {
    const suggested = domainSuggestions.suggestedCategory;
    if (!suggested) return;
    setCategory((prev) => (prev.trim() ? prev : suggested));
  }, [domainSuggestions.suggestedCategory]);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      const [b, l, d] = await Promise.all([
        api<any>(`/api/routers/${rid}/blocked`),
        api<any>(`/api/routers/${rid}/leases`),
        api<any>(`/api/routers/${rid}/device-blocks`),
      ]);
      setBlocked(b.blocked || []);
      setLeases((l.leases || []).filter((x: any) => x.active));
      setDeviceBlocks(d.blocks || []);
      setError("");
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memuat data blokir."));
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [rid]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const categories = useMemo(() => {
    const map = new Map<string, BlockedItem[]>();
    for (const item of blocked) {
      const key = (item.category || "Lainnya").trim() || "Lainnya";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return [...map.entries()]
      .map(([key, items]) => [key, collapseWwwTwins(items)] as [string, BlockedItem[]])
      .sort((a, b) => a[0].localeCompare(b[0], "id"));
  }, [blocked]);

  const deviceCategories = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const item of deviceBlocks) {
      const key = (item.category || "Lainnya").trim() || "Lainnya";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "id"));
  }, [deviceBlocks]);

  const existingCategoryNames = useMemo(() => {
    const names = new Set<string>([
      ...categories.map(([name]) => name),
      ...deviceCategories.map(([name]) => name),
    ]);
    return [...names].sort((a, b) => a.localeCompare(b, "id"));
  }, [categories, deviceCategories]);

  const deviceOptions = useMemo(
    () =>
      leases.map((l) => ({
        value: String(l.mac_address || ""),
        label: String(l.alias || l.hostname || l.address || "Perangkat"),
        hint: String(l.address || ""),
      })),
    [leases]
  );

  const categoryFilterOptions = useMemo(() => {
    const names = mode === "global" ? categories.map(([n]) => n) : deviceCategories.map(([n]) => n);
    return [
      { value: "all", label: "Semua kategori" },
      ...names.map((n) => ({ value: n, label: n })),
    ];
  }, [mode, categories, deviceCategories]);

  const filteredCategories = useMemo(() => {
    const needle = listQ.trim().toLowerCase();
    return categories
      .filter(([catName]) => catFilter === "all" || catName === catFilter)
      .map(([catName, items]) => {
        if (!needle) return [catName, items] as [string, BlockedItem[]];
        const catHit = catName.toLowerCase().includes(needle);
        const matched = items.filter((b) => {
          const hay = `${b.name} ${b.address || ""} www.${b.name}`.toLowerCase();
          return hay.includes(needle);
        });
        if (catHit) return [catName, items] as [string, BlockedItem[]];
        return [catName, matched] as [string, BlockedItem[]];
      })
      .filter(([, items]) => items.length > 0);
  }, [categories, listQ, catFilter]);

  const filteredDeviceCategories = useMemo(() => {
    const needle = listQ.trim().toLowerCase();
    return deviceCategories
      .filter(([catName]) => catFilter === "all" || catName === catFilter)
      .map(([catName, items]) => {
        if (!needle) return [catName, items] as [string, any[]];
        const catHit = catName.toLowerCase().includes(needle);
        const matched = items.filter((b: any) => {
          const hay = [
            b.hostname,
            b.mac_address,
            b.domain,
            b.current_ip,
            b.domain && !String(b.domain).toLowerCase().startsWith("www.")
              ? `www.${b.domain}`
              : "",
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(needle);
        });
        if (catHit) return [catName, items] as [string, any[]];
        return [catName, matched] as [string, any[]];
      })
      .filter(([, items]) => items.length > 0);
  }, [deviceCategories, listQ, catFilter]);

  const globalCatPager = usePagination(filteredCategories, 8, `${listQ}|${catFilter}|global`);
  const deviceCatPager = usePagination(filteredDeviceCategories, 8, `${listQ}|${catFilter}|device`);

  function switchMode(next: "global" | "device") {
    setMode(next);
    setMsg("");
    setError("");
    setListQ("");
    setCatFilter("all");
  }

  const listEmptyLabel =
    listQ.trim() || catFilter !== "all"
      ? "Tidak ada hasil untuk filter ini"
      : mode === "global"
        ? "Belum ada domain diblokir"
        : "Belum ada aturan";

  function domainsToBlock(primary: string) {
    // "antigravity" → antigravity.google; full hosts stay as typed
    const main = resolveBlockPrimary(primary);
    if (!main || !main.includes(".")) return [];
    const extras = selectedSuggestions
      .map((d) => normalizeTypedDomain(d))
      .filter((d) => d && d.includes(".") && d !== main && d !== `www.${main}`);
    const seen = new Set<string>([main]);
    const list = [main];
    for (const d of extras) {
      if (seen.has(d)) continue;
      seen.add(d);
      list.push(d);
    }
    return list;
  }

  async function blockGlobal(e: FormEvent) {
    e.preventDefault();
    const cat = category.trim();
    const dom = domain.trim();
    if (!cat) {
      setError("Isi nama kategori terlebih dahulu");
      return;
    }
    if (!dom) {
      setError("Isi domain yang ingin diblokir");
      return;
    }
    const targets = domainsToBlock(dom);
    if (!targets.length) {
      setError("Domain tidak valid. Ketik nama seperti antigravity, youtube.com, atau tempel URL.");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      for (const target of targets) {
        await api<any>(`/api/routers/${rid}/block`, {
          method: "POST",
          body: JSON.stringify({ domain: target, category: cat }),
        });
      }
      setMsg(
        targets.length > 1
          ? `${targets[0]} + ${targets.length - 1} domain terkait berhasil diblokir.`
          : `${targets[0]} berhasil diblokir untuk semua perangkat.`
      );
      setDomain("");
      setSelectedSuggestions([]);
      setOpenCats((prev) => ({ ...prev, [cat]: true }));
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memblokir domain."));
      await load({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function blockDevice(e: FormEvent) {
    e.preventDefault();
    const cat = category.trim();
    const dom = domain.trim();
    if (!mac) {
      setError("Pilih perangkat terlebih dahulu");
      return;
    }
    if (!cat) {
      setError("Isi nama kategori terlebih dahulu");
      return;
    }
    if (!dom) {
      setError("Isi domain yang ingin diblokir");
      return;
    }
    const targets = domainsToBlock(dom);
    if (!targets.length) {
      setError("Domain tidak valid. Ketik nama seperti antigravity, youtube.com, atau tempel URL.");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    const lease =
      leases.find((l) => String(l.mac_address).toUpperCase() === String(mac).toUpperCase()) ||
      null;
    const who = lease?.alias || lease?.hostname || "perangkat ini";
    try {
      let lastMsg = "";
      for (const target of targets) {
        const data = await api<any>(`/api/routers/${rid}/device-block`, {
          method: "POST",
          body: JSON.stringify({
            domain: target,
            category: cat,
            mac_address: mac,
            ip_address: lease?.address,
            hostname: lease?.alias || lease?.hostname || lease?.raw_hostname,
          }),
        });
        lastMsg = data.message || "";
      }
      setMsg(
        targets.length > 1
          ? `${targets[0]} + ${targets.length - 1} domain terkait diblokir untuk ${who}.`
          : lastMsg || `${targets[0]} diblokir untuk ${who}. Tutup app/tab lalu buka lagi.`
      );
      setDomain("");
      setSelectedSuggestions([]);
      setOpenDeviceCats((prev) => ({ ...prev, [cat]: true }));
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal memblokir domain untuk perangkat."));
      await load({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function unblockDeviceOne(ruleId: string, label?: string) {
    const ok = await confirm({
      title: "Buka blokir domain ini?",
      description: label
        ? `${label} akan bisa diakses lagi oleh perangkat terkait.`
        : "Domain ini akan bisa diakses lagi oleh perangkat terkait.",
      confirmLabel: "Buka blokir",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    await api(`/api/routers/${rid}/device-unblock`, {
      method: "POST",
      body: JSON.stringify({ rule_id: ruleId }),
    });
    setMsg("Blokir perangkat berhasil dibuka.");
    await load();
  }

  async function unblockDeviceCategory(catName: string, items: any[]) {
    const ok = await confirm({
      title: `Buka blokir kategori “${catName}”?`,
      description: `${items.length} domain akan dibuka kembali untuk perangkat terkait.`,
      confirmLabel: "Buka semua",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    for (const item of items) {
      await api(`/api/routers/${rid}/device-unblock`, {
        method: "POST",
        body: JSON.stringify({ rule_id: item.rule_id }),
      });
    }
    setMsg(`Kategori ${catName} berhasil dibuka.`);
    await load();
  }

  /** Prefer apex domains so www twin is removed together without double-delete. */
  function uniqueBlockTargets(items: BlockedItem[]) {
    return collapseWwwTwins(items);
  }

  async function unblockOne(item: BlockedItem) {
    const ok = await confirm({
      title: "Buka blokir domain ini?",
      description: `${baseDomain(item.name)} akan bisa diakses lagi oleh semua perangkat.`,
      confirmLabel: "Buka blokir",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    setError("");
    try {
      await api(`/api/routers/${rid}/unblock`, {
        method: "POST",
        body: JSON.stringify({ id: item.id, domain: item.name }),
      });
      setMsg(`${baseDomain(item.name)} berhasil dibuka.`);
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal membuka blokir."));
    }
  }

  async function unblockCategory(catName: string, items: BlockedItem[]) {
    const targets = uniqueBlockTargets(items);
    const ok = await confirm({
      title: `Buka blokir kategori “${catName}”?`,
      description: `${targets.length} domain akan dibuka kembali untuk semua perangkat.`,
      confirmLabel: "Buka semua",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    setError("");
    try {
      for (const item of targets) {
        await api(`/api/routers/${rid}/unblock`, {
          method: "POST",
          body: JSON.stringify({ id: item.id, domain: item.name }),
        });
      }
      setMsg(`Kategori ${catName} berhasil dibuka.`);
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal membuka blokir kategori."));
      await load({ silent: true });
    }
  }

  function toggleCat(name: string) {
    setOpenCats((prev) => ({ ...prev, [name]: !prev[name] }));
  }

  if (loading) {
    return <LoadingScreen fullScreen={false} className="min-h-[55vh] rounded-2xl" />;
  }

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="animate-fade-up flex items-center gap-2">
        <Ban className="h-5 w-5 text-violet-400" />
        <h2 className="page-title">Blokir Domain</h2>
      </div>

      <div className="seg-track animate-fade-up [animation-delay:0.05s]">
        <button
          type="button"
          className={`seg-btn ${mode === "global" ? "seg-btn-active" : ""}`}
          onClick={() => switchMode("global")}
        >
          Semua perangkat
        </button>
        <button
          type="button"
          className={`seg-btn seg-btn-indigo ${mode === "device" ? "seg-btn-active" : ""}`}
          onClick={() => switchMode("device")}
        >
          Satu perangkat
        </button>
      </div>

      {msg && <p className="alert-ok">{msg}</p>}
      {error && <p className="alert-error">{error}</p>}

      {mode === "global" ? (
        <div className="card animate-fade-up space-y-4 p-4 sm:p-5 [animation-delay:0.1s]">
          <p className="text-sm text-slate-400">
            Blokir domain untuk <span className="font-medium text-slate-200">semua perangkat</span> di
            jaringan ini, dikelompokkan per kategori.
          </p>
          <form noValidate onSubmit={blockGlobal} className="space-y-2">
            <div className="form-row form-row-global">
              <ComboSelect
                icon={FolderPlus}
                value={category}
                onChange={setCategory}
                options={existingCategoryNames}
                placeholder="Masukkan atau pilih kategori"
              />
              <input
                className="input mono"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Masukkan domain yang ingin diblokir"
                aria-label="Domain"
              />
              <button type="submit" className="btn-danger whitespace-nowrap sm:min-w-[110px]" disabled={busy}>
                {busy
                  ? "Memproses…"
                  : selectedSuggestions.length
                    ? `Blokir (+${selectedSuggestions.length})`
                    : "Blokir"}
              </button>
            </div>
            <DomainSuggest
              packName={domainSuggestions.packName}
              items={domainSuggestions.items}
              selected={selectedSuggestions}
              onChange={setSelectedSuggestions}
              disabled={busy}
            />
          </form>

          <TableFilters
            search={listQ}
            onSearchChange={setListQ}
            searchPlaceholder="Cari kategori atau domain"
            searchLabel="Cari daftar blokir"
            filters={[
              {
                key: "category",
                icon: Layers,
                value: catFilter,
                onChange: setCatFilter,
                options: categoryFilterOptions,
                placeholder: "Semua kategori",
              },
            ]}
          />

          {/* Mobile */}
          <div className="space-y-2 sm:hidden">
            {globalCatPager.pageItems.map(([catName, items]) => {
              const open = !!openCats[catName];
              return (
                <div key={catName} className="overflow-hidden rounded-xl border border-white/5 bg-white/[0.03]">
                  <div className="flex items-center justify-between gap-2 px-3 py-3">
                    <button
                      type="button"
                      className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-slate-100"
                      onClick={() => toggleCat(catName)}
                    >
                      {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                      <span className="truncate">{catName}</span>
                      <span className="badge bg-emerald-500/15 text-emerald-300">{items.length}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-danger shrink-0 !px-2 !py-1 text-xs"
                      onClick={() => unblockCategory(catName, items)}
                    >
                      Buka semua
                    </button>
                  </div>
                  {open &&
                    items.map((b) => (
                      <div key={b.id} className="border-t border-white/5 px-3 py-2.5">
                        <p className="mono text-sm text-slate-100">{b.name}</p>
                        {b.hasWww ? (
                          <p className="mono mt-0.5 text-[11px] text-slate-500">+ www.{b.name}</p>
                        ) : null}
                        <p className="mono mt-0.5 text-xs text-slate-500">{b.address || "—"}</p>
                        <button
                          type="button"
                          className="btn-danger mt-2 !px-2 !py-1 text-xs"
                          onClick={() => unblockOne(b)}
                        >
                          Buka
                        </button>
                      </div>
                    ))}
                </div>
              );
            })}
            {!filteredCategories.length && (
              <p className="py-6 text-center text-sm text-slate-500">{listEmptyLabel}</p>
            )}
            <PaginationBar
              page={globalCatPager.page}
              totalPages={globalCatPager.totalPages}
              pageSize={globalCatPager.pageSize}
              total={globalCatPager.total}
              from={globalCatPager.from}
              to={globalCatPager.to}
              onPageChange={globalCatPager.setPage}
              onPageSizeChange={globalCatPager.setPageSize}
            />
          </div>

          {/* Desktop */}
          <div className="hidden sm:block">
            <div className="overflow-x-auto">
              <table className="table-dark min-w-[480px]">
                <thead>
                  <tr>
                    <th>Kategori / Domain</th>
                    <th>Jumlah / Alamat</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {globalCatPager.pageItems.map(([catName, items]) => {
                    const open = !!openCats[catName];
                    return (
                      <CategoryRows
                        key={catName}
                        name={catName}
                        items={items}
                        open={open}
                        onToggle={() => toggleCat(catName)}
                        onUnblockAll={() => unblockCategory(catName, items)}
                        onUnblockOne={unblockOne}
                      />
                    );
                  })}
                  {!filteredCategories.length && (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-slate-500">
                        {listEmptyLabel}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={globalCatPager.page}
              totalPages={globalCatPager.totalPages}
              pageSize={globalCatPager.pageSize}
              total={globalCatPager.total}
              from={globalCatPager.from}
              to={globalCatPager.to}
              onPageChange={globalCatPager.setPage}
              onPageSizeChange={globalCatPager.setPageSize}
            />
          </div>
        </div>
      ) : (
        <div className="card animate-fade-up space-y-4 p-4 sm:p-5 [animation-delay:0.1s]">
          <p className="text-sm text-slate-400">
            Blokir domain hanya untuk <span className="font-medium text-slate-200">satu perangkat</span>.
            Perangkat lain tidak terpengaruh. Untuk YouTube/Roblox, CDN terkait ikut diblokir otomatis.
          </p>
          <form noValidate onSubmit={blockDevice} className="form-stack">
            <SelectMenu
              icon={Smartphone}
              searchable
              value={mac}
              onChange={setMac}
              options={deviceOptions}
              placeholder="Pilih perangkat yang ingin dibatasi"
              searchPlaceholder="Cari nama, IP, atau MAC perangkat…"
            />
            <div className="form-row form-row-device-rule">
              <ComboSelect
                icon={FolderPlus}
                value={category}
                onChange={setCategory}
                options={existingCategoryNames}
                placeholder="Masukkan atau pilih kategori"
              />
              <input
                className="input mono"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Masukkan domain yang ingin diblokir"
                aria-label="Domain"
              />
              <button type="submit" className="btn-danger whitespace-nowrap sm:min-w-[110px]" disabled={busy}>
                {busy
                  ? "Memproses…"
                  : selectedSuggestions.length
                    ? `Blokir (+${selectedSuggestions.length})`
                    : "Blokir"}
              </button>
            </div>
            <DomainSuggest
              packName={domainSuggestions.packName}
              items={domainSuggestions.items}
              selected={selectedSuggestions}
              onChange={setSelectedSuggestions}
              disabled={busy}
            />
          </form>

          <TableFilters
            search={listQ}
            onSearchChange={setListQ}
            searchPlaceholder="Cari kategori, perangkat, atau domain"
            searchLabel="Cari aturan perangkat"
            filters={[
              {
                key: "category",
                icon: Layers,
                value: catFilter,
                onChange: setCatFilter,
                options: categoryFilterOptions,
                placeholder: "Semua kategori",
              },
            ]}
          />

          {/* Mobile */}
          <div className="space-y-2 sm:hidden">
            {deviceCatPager.pageItems.map(([catName, items]) => {
              const open = !!openDeviceCats[catName];
              return (
                <div key={catName} className="overflow-hidden rounded-xl border border-white/5 bg-white/[0.03]">
                  <div className="flex items-center justify-between gap-2 px-3 py-3">
                    <button
                      type="button"
                      className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-slate-100"
                      onClick={() =>
                        setOpenDeviceCats((prev) => ({ ...prev, [catName]: !prev[catName] }))
                      }
                    >
                      {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                      <span className="truncate">{catName}</span>
                      <span className="badge bg-indigo-500/15 text-indigo-300">{items.length}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-danger shrink-0 !px-2 !py-1 text-xs"
                      onClick={() => unblockDeviceCategory(catName, items)}
                    >
                      Buka semua
                    </button>
                  </div>
                  {open &&
                    items.map((b: any) => (
                      <div key={b.rule_id} className="border-t border-white/5 px-3 py-2.5">
                        <p className="font-medium text-slate-100">{b.hostname || b.mac_address}</p>
                        <p className="mono mt-0.5 text-xs text-slate-500">
                          {b.domain}
                          {b.domain && !String(b.domain).toLowerCase().startsWith("www.")
                            ? ` + www.${b.domain}`
                            : ""}
                          {b.current_ip ? ` · ${b.current_ip}` : ""}
                        </p>
                        <button
                          type="button"
                          className="btn-danger mt-2 !px-2 !py-1 text-xs"
                          onClick={() =>
                            unblockDeviceOne(b.rule_id, String(b.domain || b.hostname || ""))
                          }
                        >
                          Buka
                        </button>
                      </div>
                    ))}
                </div>
              );
            })}
            {!filteredDeviceCategories.length && (
              <p className="py-6 text-center text-sm text-slate-500">{listEmptyLabel}</p>
            )}
            <PaginationBar
              page={deviceCatPager.page}
              totalPages={deviceCatPager.totalPages}
              pageSize={deviceCatPager.pageSize}
              total={deviceCatPager.total}
              from={deviceCatPager.from}
              to={deviceCatPager.to}
              onPageChange={deviceCatPager.setPage}
              onPageSizeChange={deviceCatPager.setPageSize}
            />
          </div>

          {/* Desktop */}
          <div className="hidden sm:block">
            <div className="overflow-x-auto">
              <table className="table-dark min-w-[560px]">
                <thead>
                  <tr>
                    <th>Kategori / Perangkat</th>
                    <th>IP</th>
                    <th>Domain</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {deviceCatPager.pageItems.map(([catName, items]) => {
                    const open = !!openDeviceCats[catName];
                    return (
                      <DeviceCategoryRows
                        key={catName}
                        name={catName}
                        items={items}
                        open={open}
                        onToggle={() =>
                          setOpenDeviceCats((prev) => ({ ...prev, [catName]: !prev[catName] }))
                        }
                        onUnblockAll={() => unblockDeviceCategory(catName, items)}
                        onUnblockOne={unblockDeviceOne}
                      />
                    );
                  })}
                  {!filteredDeviceCategories.length && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-500">
                        {listEmptyLabel}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={deviceCatPager.page}
              totalPages={deviceCatPager.totalPages}
              pageSize={deviceCatPager.pageSize}
              total={deviceCatPager.total}
              from={deviceCatPager.from}
              to={deviceCatPager.to}
              onPageChange={deviceCatPager.setPage}
              onPageSizeChange={deviceCatPager.setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryRows({
  name,
  items,
  open,
  onToggle,
  onUnblockAll,
  onUnblockOne,
}: {
  name: string;
  items: BlockedItem[];
  open: boolean;
  onToggle: () => void;
  onUnblockAll: () => void;
  onUnblockOne: (item: BlockedItem) => void;
}) {
  return (
    <>
      <tr className="cursor-pointer bg-emerald-500/5" onClick={onToggle}>
        <td className="font-semibold text-slate-100">
          <span className="inline-flex items-center gap-1.5">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            {name}
            <span className="badge bg-emerald-500/15 text-emerald-300">{items.length}</span>
          </span>
        </td>
        <td className="mono text-slate-500">{items.length} domain</td>
        <td className="text-right">
          <button
            type="button"
            className="btn-danger !px-2 !py-1 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              onUnblockAll();
            }}
          >
            Buka semua
          </button>
        </td>
      </tr>
      {open &&
        items.map((b) => (
          <tr key={b.id} className="bg-white/[0.02]">
            <td className="mono pl-8 text-slate-300">
              <span>{b.name}</span>
              {b.hasWww ? (
                <span className="mt-0.5 block text-[11px] text-slate-500">+ www.{b.name}</span>
              ) : null}
            </td>
            <td className="mono text-slate-500">{b.address || "—"}</td>
            <td className="text-right">
              <button type="button" className="btn-danger !px-2 !py-1 text-xs" onClick={() => onUnblockOne(b)}>
                Buka
              </button>
            </td>
          </tr>
        ))}
    </>
  );
}

function DeviceCategoryRows({
  name,
  items,
  open,
  onToggle,
  onUnblockAll,
  onUnblockOne,
}: {
  name: string;
  items: any[];
  open: boolean;
  onToggle: () => void;
  onUnblockAll: () => void;
  onUnblockOne: (ruleId: string, label?: string) => void;
}) {
  return (
    <>
      <tr className="cursor-pointer bg-indigo-500/10" onClick={onToggle}>
        <td className="font-semibold text-slate-100" colSpan={2}>
          <span className="inline-flex items-center gap-1.5">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            {name}
            <span className="badge bg-indigo-500/15 text-indigo-300">{items.length}</span>
          </span>
        </td>
        <td />
        <td className="text-right">
          <button
            type="button"
            className="btn-danger !px-2 !py-1 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              onUnblockAll();
            }}
          >
            Buka semua
          </button>
        </td>
      </tr>
      {open &&
        items.map((b) => (
          <tr key={b.rule_id} className="bg-white/[0.02]">
            <td className="pl-8">
              <span className="font-medium text-slate-200">{b.hostname || b.mac_address}</span>
              <div className="mono text-[11px] text-slate-500">{b.mac_address}</div>
            </td>
            <td className="mono text-slate-400">
              <span>{b.current_ip || "—"}</span>
              {Array.isArray(b.source_ips) && b.source_ips.length > 1 ? (
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  +{b.source_ips.filter((x: string) => x !== b.current_ip).join(", ")}
                </span>
              ) : null}
            </td>
            <td className="mono text-slate-300">
              <span>{b.domain}</span>
              {b.domain && !String(b.domain).toLowerCase().startsWith("www.") ? (
                <span className="mt-0.5 block text-[11px] text-slate-500">+ www.{b.domain}</span>
              ) : null}
            </td>
            <td className="text-right">
              <button
                type="button"
                className="btn-danger !px-2 !py-1 text-xs"
                onClick={() => onUnblockOne(b.rule_id, String(b.domain || b.hostname || ""))}
              >
                Buka
              </button>
            </td>
          </tr>
        ))}
    </>
  );
}
