/* NetDetect frontend helpers */

const NetDetect = (() => {
  function toast(message, type = "info") {
    const el = document.getElementById("toast");
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    el.className = `toast ${type}`;
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.hidden = true;
    }, 3800);
  }

  async function jsonFetch(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      ...options,
    });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {
      data = { ok: false, error: "Invalid JSON response" };
    }
    if (!res.ok && !data.error) {
      data.error = `HTTP ${res.status}`;
      data.ok = false;
    }
    return { res, data };
  }

  /* ---------- Setup / Health Check ---------- */

  function initSetup() {
    const form = document.getElementById("connection-form");
    const btnTest = document.getElementById("btn-test");
    const panel = document.getElementById("diag-panel");
    const checkList = document.getElementById("check-list");
    const overall = document.getElementById("diag-overall");
    const meta = document.getElementById("diag-meta");
    const actions = document.getElementById("diag-actions");
    const btnContinue = document.getElementById("btn-continue");
    const continueHint = document.getElementById("continue-hint");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      btnTest.disabled = true;
      btnTest.textContent = "Menguji…";
      panel.hidden = true;
      actions.hidden = true;

      const payload = {
        host: document.getElementById("host").value.trim(),
        port: document.getElementById("port").value,
        username: document.getElementById("username").value.trim(),
        password: document.getElementById("password").value,
      };

      try {
        const { data } = await jsonFetch("/api/test-connection", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (!data.ok) {
          toast(data.error || "Koneksi gagal", "error");
          renderDiagnostics(data.diagnostics || null, false, data.error);
          return;
        }

        toast("Koneksi & autentikasi berhasil", "ok");
        renderDiagnostics(data.diagnostics, true);
      } catch (err) {
        toast(String(err), "error");
      } finally {
        btnTest.disabled = false;
        btnTest.textContent = "Test Connection";
      }
    });

    function renderDiagnostics(diagnostics, connectionOk, fallbackError) {
      panel.hidden = false;

      if (!diagnostics) {
        overall.textContent = "Gagal";
        overall.className = "pill pill-error";
        meta.textContent = fallbackError || "Tidak ada data diagnostik";
        checkList.innerHTML = `
          <li class="check-item error">
            <span class="icon">!</span>
            <span class="label">Connection</span>
            <span class="detail">${escapeHtml(fallbackError || "Failed")}</span>
          </li>`;
        return;
      }

      const ok = !!diagnostics.ok;
      overall.textContent = ok ? "Siap" : "Perlu perhatian";
      overall.className = `pill ${ok ? "pill-ok" : "pill-warn"}`;
      meta.textContent = `${diagnostics.identity || "-"} · RouterOS ${diagnostics.version || "-"} · ${diagnostics.host}:${diagnostics.port}`;

      checkList.innerHTML = "";
      (diagnostics.checks || []).forEach((c, i) => {
        const li = document.createElement("li");
        const sev = c.ok ? "ok" : c.severity || "error";
        li.className = `check-item ${sev}`;
        li.style.animationDelay = `${i * 0.05}s`;
        li.innerHTML = `
          <span class="icon">${c.ok ? "✓" : "!"}</span>
          <span class="label">${escapeHtml(c.label)}</span>
          <span class="detail">${escapeHtml(c.detail)}</span>`;
        checkList.appendChild(li);
      });

      actions.hidden = false;
      // Allow continue even with warnings so user can still use partial features
      continueHint.textContent = ok
        ? "Semua pemeriksaan lulus. Anda dapat membuka dashboard."
        : "Ada peringatan/error. Anda tetap bisa lanjut, tetapi beberapa fitur mungkin terbatas.";
    }

    btnContinue.addEventListener("click", async () => {
      btnContinue.disabled = true;
      btnContinue.textContent = "Membuka…";
      try {
        const { data } = await jsonFetch("/api/continue", { method: "POST", body: "{}" });
        if (data.ok && data.redirect) {
          window.location.href = data.redirect;
        } else {
          toast(data.error || "Gagal melanjutkan", "error");
          btnContinue.disabled = false;
          btnContinue.textContent = "Lanjut ke Dashboard";
        }
      } catch (err) {
        toast(String(err), "error");
        btnContinue.disabled = false;
        btnContinue.textContent = "Lanjut ke Dashboard";
      }
    });
  }

  /* ---------- Dashboard ---------- */

  let refreshTimer = null;
  let dnsEntriesCache = [];
  let leasesCache = [];
  let blockedCache = [];
  let expandedCategories = new Set();

  const BLOCK_CATEGORIES = [
    {
      id: "roblox",
      label: "Roblox",
      match: (name) => {
        const n = (name || "").toLowerCase();
        return (
          n === "roblox.com" ||
          n.endsWith(".roblox.com") ||
          n === "rbxcdn.com" ||
          n.endsWith(".rbxcdn.com") ||
          n === "rbx.com" ||
          n.endsWith(".rbx.com")
        );
      },
    },
  ];

  function initDashboard() {
    const btnRefresh = document.getElementById("btn-refresh");
    const autoRefresh = document.getElementById("auto-refresh");
    const blockForm = document.getElementById("block-form");
    const dnsFilter = document.getElementById("dns-filter");
    const btnFix = document.getElementById("btn-fix-readiness");
    const testForm = document.getElementById("test-block-form");
    const btnRelogin = document.getElementById("btn-force-relogin");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const btnSidebar = document.getElementById("btn-sidebar");

    initViewNav();

    if (btnSidebar && sidebar && backdrop) {
      btnSidebar.addEventListener("click", () => {
        sidebar.classList.add("is-open");
        backdrop.hidden = false;
      });
      backdrop.addEventListener("click", () => {
        sidebar.classList.remove("is-open");
        backdrop.hidden = true;
      });
    }

    btnRefresh.addEventListener("click", () => loadAll());
    autoRefresh.addEventListener("change", () => scheduleAuto());
    dnsFilter.addEventListener("input", () => renderDns(dnsEntriesCache));

    const btnReloginSelected = document.getElementById("btn-relogin-selected");
    const checkAll = document.getElementById("lease-check-all");
    if (btnReloginSelected) {
      btnReloginSelected.addEventListener("click", async () => {
        const macs = selectedLeaseMacs();
        if (!macs.length) {
          toast("Pilih minimal satu perangkat", "error");
          return;
        }
        const ok = window.confirm(
          `Paksa login ulang Hotspot untuk ${macs.length} perangkat terpilih?`
        );
        if (!ok) return;
        await forceReloginMacs(macs, btnReloginSelected, "Paksa login ulang terpilih");
      });
    }
    if (checkAll) {
      checkAll.addEventListener("change", () => {
        document.querySelectorAll(".lease-check").forEach((cb) => {
          if (!cb.disabled) cb.checked = checkAll.checked;
        });
        updateLeaseSelectionUi();
      });
    }
    document.addEventListener("change", (e) => {
      if (e.target && e.target.classList && e.target.classList.contains("lease-check")) {
        updateLeaseSelectionUi();
      }
    });

    btnRelogin.addEventListener("click", async () => {
      const ok = window.confirm(
        "Paksa SEMUA pengguna WiFi kampus untuk login Hotspot lagi?\n\nSesi aktif akan diputus sekarang."
      );
      if (!ok) return;
      btnRelogin.disabled = true;
      btnRelogin.textContent = "Memutus sesi…";
      try {
        const { data } = await jsonFetch("/dashboard/api/hotspot/force-relogin", {
          method: "POST",
          body: "{}",
        });
        if (data.error) {
          toast(data.error, "error");
        } else {
          toast(data.message || "Semua user harus login ulang", "ok");
          await Promise.all([loadHotspot(), loadLeases()]);
        }
      } catch (err) {
        toast(String(err), "error");
      } finally {
        btnRelogin.disabled = false;
        btnRelogin.textContent = "Paksa semua user login ulang";
      }
    });

    btnFix.addEventListener("click", async () => {
      btnFix.disabled = true;
      btnFix.textContent = "Memperbaiki…";
      try {
        const { data } = await jsonFetch("/dashboard/api/fix-block-readiness", {
          method: "POST",
          body: "{}",
        });
        if (data.error) {
          toast(data.error, "error");
        } else {
          const actions = (data.actions || []).join(" · ");
          toast(actions || "Pengaturan diperbaiki", "ok");
          renderReadiness(data.readiness);
        }
      } catch (err) {
        toast(String(err), "error");
      } finally {
        btnFix.disabled = false;
        btnFix.textContent = "Perbaiki agar blokir bekerja";
      }
    });

    testForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("test-domain");
      const domain = input.value.trim();
      if (!domain) return;
      const btn = testForm.querySelector("button");
      const resultEl = document.getElementById("test-block-result");
      btn.disabled = true;
      resultEl.hidden = false;
      resultEl.textContent = "Menguji lewat DNS MikroTik…";
      resultEl.className = "form-hint";
      try {
        const { data } = await jsonFetch("/dashboard/api/test-block", {
          method: "POST",
          body: JSON.stringify({ domain }),
        });
        if (data.error && !data.message) {
          resultEl.textContent = data.error;
          resultEl.className = "form-hint is-bad";
          toast(data.error, "error");
        } else {
          resultEl.textContent = data.message || JSON.stringify(data);
          resultEl.className = `form-hint ${data.blocked_effectively ? "is-ok" : "is-bad"}`;
          toast(
            data.blocked_effectively ? "Blokir aktif di router" : "Blokir belum efektif",
            data.blocked_effectively ? "ok" : "error"
          );
        }
      } catch (err) {
        resultEl.textContent = String(err);
        resultEl.className = "form-hint is-bad";
      } finally {
        btn.disabled = false;
      }
    });

    document.querySelectorAll(".mode-tab[data-block-mode]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.getAttribute("data-block-mode");
        document.querySelectorAll(".mode-tab").forEach((t) => {
          t.classList.toggle("is-active", t === tab);
        });
        document.querySelectorAll(".block-mode").forEach((panel) => {
          const on = panel.id === `block-mode-${mode}`;
          panel.classList.toggle("is-active", on);
          panel.hidden = !on;
        });
      });
    });

    blockForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("block-domain");
      const domain = input.value.trim();
      if (!domain) return;
      const btn = blockForm.querySelector("button");
      btn.disabled = true;
      try {
        const { data } = await jsonFetch("/dashboard/api/block", {
          method: "POST",
          body: JSON.stringify({ domain }),
        });
        if (!data.ok && data.error) {
          toast(data.error, "error");
        } else {
          const extra = (data.added || []).length
            ? ` (${(data.added || []).join(", ")})`
            : "";
          toast(
            data.already ? `Sudah diblokir: ${domain}` : `Diblokir global: ${domain}${extra}`,
            "ok"
          );
          input.value = "";
          document.getElementById("test-domain").value = domain;
          await loadAll();
        }
      } catch (err) {
        toast(String(err), "error");
      } finally {
        btn.disabled = false;
      }
    });

    const deviceBlockForm = document.getElementById("device-block-form");
    if (deviceBlockForm) {
      deviceBlockForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const select = document.getElementById("device-block-select");
        const domainInput = document.getElementById("device-block-domain");
        const opt = select.options[select.selectedIndex];
        const domain = domainInput.value.trim();
        if (!opt || !opt.value || !domain) {
          toast("Pilih perangkat dan isi domain", "error");
          return;
        }
        const btn = deviceBlockForm.querySelector("button[type='submit']");
        btn.disabled = true;
        try {
          const { data } = await jsonFetch("/dashboard/api/device-block", {
            method: "POST",
            body: JSON.stringify({
              mac_address: opt.value,
              ip_address: opt.dataset.ip || "",
              hostname: opt.dataset.hostname || "",
              domain,
            }),
          });
          if (data.error) toast(data.error, "error");
          else {
            toast(data.message || "Blokir per-perangkat OK", "ok");
            domainInput.value = "";
            await loadDeviceBlocks();
          }
        } catch (err) {
          toast(String(err), "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    document.addEventListener("click", async (e) => {
      const blockBtn = e.target.closest("[data-block]");
      const unblockBtn = e.target.closest("[data-unblock]");
      if (blockBtn) {
        const domain = blockBtn.getAttribute("data-block");
        blockBtn.disabled = true;
        const { data } = await jsonFetch("/dashboard/api/block", {
          method: "POST",
          body: JSON.stringify({ domain }),
        });
        if (data.error) toast(data.error, "error");
        else toast(`Diblokir: ${domain}`, "ok");
        await loadAll();
      }
      if (unblockBtn) {
        const id = unblockBtn.getAttribute("data-unblock");
        const domain = unblockBtn.getAttribute("data-domain") || "";
        unblockBtn.disabled = true;
        const { data } = await jsonFetch("/dashboard/api/unblock", {
          method: "POST",
          body: JSON.stringify({ id, domain }),
        });
        if (data.error) toast(data.error, "error");
        else toast(`Unblock: ${domain || id}`, "ok");
        await loadAll();
      }
      const reloginOne = e.target.closest("[data-relogin-mac]");
      if (reloginOne) {
        const mac = reloginOne.getAttribute("data-relogin-mac");
        const label = reloginOne.getAttribute("data-relogin-label") || mac;
        const ok = window.confirm(`Paksa login ulang Hotspot untuk ${label}?`);
        if (!ok) return;
        await forceReloginMacs([mac], reloginOne, "Login ulang");
      }
      const deviceUnblock = e.target.closest("[data-device-unblock]");
      if (deviceUnblock) {
        const ruleId = deviceUnblock.getAttribute("data-device-unblock");
        deviceUnblock.disabled = true;
        const { data } = await jsonFetch("/dashboard/api/device-unblock", {
          method: "POST",
          body: JSON.stringify({ rule_id: ruleId }),
        });
        if (data.error) toast(data.error, "error");
        else toast(data.message || "Aturan dihapus", "ok");
        await loadDeviceBlocks();
      }
      const catToggle = e.target.closest("[data-toggle-cat]");
      if (catToggle && !e.target.closest("button")) {
        const catId = catToggle.getAttribute("data-toggle-cat");
        if (expandedCategories.has(catId)) expandedCategories.delete(catId);
        else expandedCategories.add(catId);
        renderBlockedGrouped(blockedCache);
      }
      const catUnblock = e.target.closest("[data-unblock-category]");
      if (catUnblock) {
        const catId = catUnblock.getAttribute("data-unblock-category");
        const group = groupBlockedDomains(blockedCache).find((g) => g.id === catId);
        if (!group) return;
        const ok = window.confirm(
          `Unblock semua domain di kategori "${group.label}" (${group.items.length} domain)?`
        );
        if (!ok) return;
        catUnblock.disabled = true;
        for (const item of group.items) {
          await jsonFetch("/dashboard/api/unblock", {
            method: "POST",
            body: JSON.stringify({ id: item.id, domain: item.name }),
          });
        }
        toast(`Kategori ${group.label} di-unblock`, "ok");
        await loadBlocked();
      }
    });

    loadAll();
    scheduleAuto();
  }

  function initViewNav() {
    const links = document.querySelectorAll(".side-link[data-view]");
    const jumps = document.querySelectorAll("[data-goto]");
    const titleEl = document.getElementById("view-title");
    const leadEl = document.getElementById("view-lead");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");

    function showView(id) {
      const view = document.getElementById(`view-${id}`);
      if (!view) return;
      document.querySelectorAll(".view").forEach((v) => v.classList.remove("is-active"));
      document.querySelectorAll(".side-link").forEach((l) => {
        l.classList.toggle("is-active", l.getAttribute("data-view") === id);
      });
      view.classList.add("is-active");
      if (titleEl) titleEl.textContent = view.dataset.title || id;
      if (leadEl) leadEl.textContent = view.dataset.lead || "";
      if (sidebar) sidebar.classList.remove("is-open");
      if (backdrop) backdrop.hidden = true;
      try {
        history.replaceState(null, "", `#${id}`);
      } catch (_) {}
    }

    links.forEach((link) => {
      link.addEventListener("click", () => showView(link.getAttribute("data-view")));
    });
    jumps.forEach((btn) => {
      btn.addEventListener("click", () => showView(btn.getAttribute("data-goto")));
    });

    const hash = (location.hash || "").replace("#", "");
    if (hash && document.getElementById(`view-${hash}`)) {
      showView(hash);
    }
  }

  function scheduleAuto() {
    clearInterval(refreshTimer);
    const auto = document.getElementById("auto-refresh");
    if (auto && auto.checked) {
      refreshTimer = setInterval(loadAll, 30000);
    }
  }

  async function loadAll() {
    await Promise.all([
      loadLeases(),
      loadDns(),
      loadBlocked(),
      loadDeviceBlocks(),
      loadReadiness(),
      loadHotspot(),
    ]);
  }

  async function loadHotspot() {
    const body = document.getElementById("hotspot-body");
    const pill = document.getElementById("hotspot-pill");
    const hint = document.getElementById("hotspot-hint");
    const { data } = await jsonFetch("/dashboard/api/hotspot");
    if (!data.ok) {
      pill.textContent = "Tidak tersedia";
      pill.className = "pill pill-warn";
      hint.textContent = data.error || "Hotspot tidak terbaca";
      body.innerHTML = `<tr><td colspan="4" class="empty">${escapeHtml(data.error || "Error")}</td></tr>`;
      document.getElementById("stat-hotspot-active").textContent = "0";
      return;
    }

    if (!data.enabled) {
      pill.textContent = "Hotspot nonaktif";
      pill.className = "pill pill-warn";
      hint.textContent = "Router ini tidak menjalankan Hotspot login portal.";
    } else {
      pill.textContent = "Hotspot aktif";
      pill.className = "pill pill-ok";
      const names = (data.servers || []).map((s) => s.name).join(", ");
      hint.textContent = `Portal Hotspot aktif (${names || "hotspot"}). Tombol di bawah memaksa semua user login ulang.`;
    }

    document.getElementById("stat-hotspot-active").textContent = String(data.active_count || 0);
    const rows = data.active || [];
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="4" class="empty">Tidak ada user yang sedang login</td></tr>`;
      return;
    }
    body.innerHTML = rows
      .map(
        (u) => `
      <tr>
        <td>${escapeHtml(u.user)}</td>
        <td class="mono">${escapeHtml(u.address)}</td>
        <td class="mono">${escapeHtml(u.mac_address)}</td>
        <td class="mono">${escapeHtml(u.uptime)}</td>
      </tr>`
      )
      .join("");
  }

  async function loadReadiness() {
    const { data } = await jsonFetch("/dashboard/api/block-readiness");
    if (!data.ok) {
      document.getElementById("readiness-pill").textContent = "Error";
      document.getElementById("readiness-pill").className = "pill pill-error";
      document.getElementById("readiness-hint").textContent = data.error || "Gagal memuat status";
      return;
    }
    renderReadiness(data.readiness);
  }

  function renderReadiness(r) {
    if (!r) return;
    const pill = document.getElementById("readiness-pill");
    const hint = document.getElementById("readiness-hint");
    const list = document.getElementById("readiness-list");
    const ready = !!r.ok;

    pill.textContent = ready ? "Siap di seluruh WiFi" : "Perlu perbaikan";
    pill.className = `pill ${ready ? "pill-ok" : "pill-warn"}`;
    hint.textContent = r.hint || "";

    const items = [
      {
        ok: !!r.allow_remote_requests,
        label: "Allow Remote Requests",
        detail: r.allow_remote_requests
          ? `Aktif · upstream: ${r.upstream_dns || "-"}`
          : "Nonaktif — perangkat mungkin tidak memakai DNS router",
      },
      ...(r.networks || []).map((n) => ({
        ok: !!n.ok,
        label: `DHCP DNS ${n.address}`,
        detail: n.ok
          ? `DNS Servers: ${n.dns_servers}`
          : `DNS Servers: ${n.dns_servers} — sebaiknya ${n.gateway}`,
      })),
    ];

    list.innerHTML = items
      .map(
        (c, i) => `
      <li class="check-item ${c.ok ? "ok" : "warning"}" style="animation-delay:${i * 0.04}s">
        <span class="icon">${c.ok ? "✓" : "!"}</span>
        <span class="label">${escapeHtml(c.label)}</span>
        <span class="detail">${escapeHtml(c.detail)}</span>
      </li>`
      )
      .join("");
  }

  function selectedLeaseMacs() {
    return Array.from(document.querySelectorAll(".lease-check:checked")).map(
      (cb) => cb.value
    );
  }

  function updateLeaseSelectionUi() {
    const btn = document.getElementById("btn-relogin-selected");
    const hint = document.getElementById("device-select-hint");
    const n = selectedLeaseMacs().length;
    if (btn) btn.disabled = n === 0;
    if (hint) {
      hint.textContent =
        n > 0
          ? `${n} perangkat dipilih`
          : "Centang perangkat yang sedang login Hotspot.";
    }
  }

  async function forceReloginMacs(macs, btn, resetLabel) {
    const prev = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Memutus…";
    }
    try {
      const { data } = await jsonFetch("/dashboard/api/hotspot/force-relogin", {
        method: "POST",
        body: JSON.stringify({ mac_addresses: macs }),
      });
      if (data.error) toast(data.error, "error");
      else toast(data.message || "Selesai", "ok");
      await Promise.all([loadLeases(), loadHotspot()]);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = resetLabel || prev;
      }
      updateLeaseSelectionUi();
    }
  }

  async function loadLeases() {
    const body = document.getElementById("leases-body");
    const { data } = await jsonFetch("/dashboard/api/leases");
    if (!data.ok) {
      body.innerHTML = `<tr><td colspan="6" class="empty">${escapeHtml(data.error || "Error")}</td></tr>`;
      return;
    }
    leasesCache = data.leases || [];
    document.getElementById("stat-leases").textContent = String(
      leasesCache.filter((l) => l.active).length
    );
    fillDeviceBlockSelect(leasesCache);
    if (!leasesCache.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty">Tidak ada lease DHCP</td></tr>`;
      return;
    }
    body.innerHTML = leasesCache
      .map((l) => {
        const label = l.hostname !== "-" ? l.hostname : l.address;
        const raw = l.raw_hostname && l.raw_hostname !== l.hostname
          ? `<div class="mono host-sub">${escapeHtml(l.raw_hostname)}</div>`
          : (l.alias ? `<div class="mono host-sub">${escapeHtml(l.raw_hostname || "")}</div>` : "");
        const nameCell = l.alias
          ? `<strong>${escapeHtml(l.alias)}</strong>${raw}`
          : `${escapeHtml(l.hostname)}${raw}`;
        const hsBadge = l.hotspot_logged_in
          ? `<span class="badge badge-hotspot">${escapeHtml(l.hotspot_user || "login")}</span>`
          : `<span class="badge badge-offline-hs">—</span>`;
        const canKick = !!l.hotspot_logged_in;
        return `
      <tr>
        <td class="col-check">
          <input type="checkbox" class="lease-check" value="${escapeAttr(l.mac_address)}"
                 ${canKick ? "" : "disabled"} title="${canKick ? "Pilih" : "Belum login Hotspot"}" />
        </td>
        <td>${nameCell}</td>
        <td class="mono">${escapeHtml(l.address)}</td>
        <td class="mono">${escapeHtml(l.mac_address)}</td>
        <td>${hsBadge}</td>
        <td>
          <button type="button" class="btn btn-danger btn-tiny"
                  data-relogin-mac="${escapeAttr(l.mac_address)}"
                  data-relogin-label="${escapeAttr(label)}"
                  ${canKick ? "" : "disabled"}>Login ulang</button>
        </td>
      </tr>`;
      })
      .join("");
    const checkAll = document.getElementById("lease-check-all");
    if (checkAll) checkAll.checked = false;
    updateLeaseSelectionUi();
  }

  function fillDeviceBlockSelect(leases) {
    const select = document.getElementById("device-block-select");
    if (!select) return;
    const prev = select.value;
    select.innerHTML = `<option value="">— pilih perangkat —</option>`;
    (leases || [])
      .filter((l) => l.active && l.mac_address && l.mac_address !== "-")
      .forEach((l) => {
        const display =
          l.alias ||
          (l.hostname && l.hostname !== "-" ? l.hostname : null) ||
          l.address;
        const extra =
          l.alias && l.raw_hostname && l.raw_hostname !== "-"
            ? ` (${l.raw_hostname})`
            : "";
        const opt = document.createElement("option");
        opt.value = l.mac_address;
        opt.textContent = `${display}${extra} · ${l.address}`;
        opt.dataset.ip = l.address || "";
        opt.dataset.hostname = l.alias || l.hostname || "-";
        select.appendChild(opt);
      });
    if (prev) select.value = prev;
  }

  async function loadDeviceBlocks() {
    const body = document.getElementById("device-blocked-body");
    if (!body) return;
    const { data } = await jsonFetch("/dashboard/api/device-blocks");
    if (!data.ok) {
      body.innerHTML = `<tr><td colspan="4" class="empty">${escapeHtml(data.error || "Error")}</td></tr>`;
      return;
    }
    const blocks = data.blocks || [];
    if (!blocks.length) {
      body.innerHTML = `<tr><td colspan="4" class="empty">Belum ada aturan per-perangkat</td></tr>`;
      return;
    }
    body.innerHTML = blocks
      .map((b) => {
        const name =
          b.hostname && b.hostname !== "-"
            ? b.hostname
            : b.mac_address;
        return `
      <tr>
        <td>${escapeHtml(name)}<div class="mono" style="font-size:0.75rem;color:var(--ink-muted)">${escapeHtml(b.mac_address)}</div></td>
        <td class="mono">${escapeHtml(b.current_ip || "—")}</td>
        <td class="mono">${escapeHtml(b.domain)}</td>
        <td>
          <button type="button" class="btn btn-ghost btn-tiny" data-device-unblock="${escapeAttr(b.rule_id)}">Unblock</button>
        </td>
      </tr>`;
      })
      .join("");
  }

  async function loadDns() {
    const { data } = await jsonFetch("/dashboard/api/dns-cache?limit=40");
    if (!data.ok) {
      document.getElementById("dns-body").innerHTML =
        `<tr><td colspan="3" class="empty">${escapeHtml(data.error || "Error")}</td></tr>`;
      return;
    }
    dnsEntriesCache = data.entries || [];
    document.getElementById("stat-dns").textContent = String(dnsEntriesCache.length);
    const label = document.getElementById("dns-count-label");
    if (label) label.textContent = `(${dnsEntriesCache.length} unik)`;
    renderDns(dnsEntriesCache);
  }

  function renderDns(entries) {
    const body = document.getElementById("dns-body");
    const q = (document.getElementById("dns-filter").value || "").trim().toLowerCase();
    const filtered = q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;

    if (!filtered.length) {
      body.innerHTML = `<tr><td colspan="3" class="empty">Tidak ada domain</td></tr>`;
      return;
    }

    body.innerHTML = filtered
      .map((e) => {
        const action = e.blocked
          ? `<span class="badge badge-blocked">Blocked</span>`
          : `<button type="button" class="btn btn-danger btn-tiny" data-block="${escapeAttr(e.name)}">Blokir</button>`;
        return `
        <tr>
          <td class="mono">${escapeHtml(e.name)}</td>
          <td class="mono">${escapeHtml(String(e.hits || 1))}</td>
          <td>${action}</td>
        </tr>`;
      })
      .join("");
  }

  function groupBlockedDomains(blocked) {
    const remaining = [...(blocked || [])];
    const groups = [];

    BLOCK_CATEGORIES.forEach((cat) => {
      const items = remaining.filter((b) => cat.match(b.name));
      if (!items.length) return;
      items.forEach((b) => {
        const i = remaining.findIndex((x) => x.id === b.id);
        if (i >= 0) remaining.splice(i, 1);
      });
      groups.push({
        id: cat.id,
        label: cat.label,
        kind: "category",
        items: items.sort((a, b) => a.name.localeCompare(b.name)),
      });
    });

    // leftover single domains
    remaining
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((b) => {
        groups.push({
          id: `single-${b.id}`,
          label: b.name,
          kind: "single",
          items: [b],
        });
      });

    return groups;
  }

  function renderBlockedGrouped(blocked) {
    const body = document.getElementById("blocked-body");
    if (!body) return;
    const groups = groupBlockedDomains(blocked);
    if (!groups.length) {
      body.innerHTML = `<tr><td colspan="3" class="empty">Belum ada domain diblokir</td></tr>`;
      return;
    }

    body.innerHTML = groups
      .map((g) => {
        if (g.kind === "single") {
          const b = g.items[0];
          return `
        <tr>
          <td class="mono">${escapeHtml(b.name)}</td>
          <td class="mono">1</td>
          <td>
            <button type="button" class="btn btn-ghost btn-tiny"
                    data-unblock="${escapeAttr(b.id)}"
                    data-domain="${escapeAttr(b.name)}">Unblock</button>
          </td>
        </tr>`;
        }

        const open = expandedCategories.has(g.id);
        const chevron = open ? "▾" : "▸";
        const head = `
        <tr class="cat-row" data-toggle-cat="${escapeAttr(g.id)}" style="cursor:pointer">
          <td>
            <span class="cat-chevron">${chevron}</span>
            <strong>${escapeHtml(g.label)}</strong>
            <span class="host-sub">Klik untuk ${open ? "menutup" : "melihat"} domain</span>
          </td>
          <td class="mono">${g.items.length}</td>
          <td>
            <button type="button" class="btn btn-ghost btn-tiny"
                    data-unblock-category="${escapeAttr(g.id)}">Unblock semua</button>
          </td>
        </tr>`;
        if (!open) return head;
        const children = g.items
          .map(
            (b) => `
        <tr class="cat-child">
          <td class="mono cat-child-name">${escapeHtml(b.name)}</td>
          <td class="mono">${escapeHtml(b.address || "127.0.0.1")}</td>
          <td>
            <button type="button" class="btn btn-ghost btn-tiny"
                    data-unblock="${escapeAttr(b.id)}"
                    data-domain="${escapeAttr(b.name)}">Unblock</button>
          </td>
        </tr>`
          )
          .join("");
        return head + children;
      })
      .join("");
  }

  async function loadBlocked() {
    const body = document.getElementById("blocked-body");
    const { data } = await jsonFetch("/dashboard/api/blocked");
    if (!data.ok) {
      body.innerHTML = `<tr><td colspan="3" class="empty">${escapeHtml(data.error || "Error")}</td></tr>`;
      return;
    }
    blockedCache = data.blocked || [];
    document.getElementById("stat-blocked").textContent = String(blockedCache.length);
    // Auto-expand Roblox if present and nothing expanded yet
    if (!expandedCategories.size && blockedCache.some((b) =>
      BLOCK_CATEGORIES[0].match(b.name)
    )) {
      // keep collapsed by default — user clicks to open
    }
    renderBlockedGrouped(blockedCache);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  return { initSetup, initDashboard };
})();
