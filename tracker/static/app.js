(() => {
  "use strict";

  const state = {
    data: null,
    activeTab: "moderation",
    selectedPlatformId: null,
    selectedAnalysisId: null,
    isChecking: false,
    isAnalyzing: false,
    metaDirty: false,
    timerInterval: null,
    timerStart: 0,
  };

  const MOD_STATUS_MAP = {
    not_submitted: { label: "Не отправлено", cls: "neutral" },
    pending: { label: "Ожидает проверки", cls: "warn" },
    in_review: { label: "На проверке", cls: "info" },
    changes_requested: { label: "Нужны правки", cls: "warn" },
    rejected: { label: "Отклонено", cls: "err" },
    approved: { label: "Одобрено", cls: "ok" },
    published: { label: "Опубликовано", cls: "ok" },
  };

  const STATUS_MAP = {
    not_started: { label: "Не начато", cls: "neutral" },
    draft: { label: "Черновик", cls: "neutral" },
    in_review: { label: "На модерации", cls: "info" },
    changes_requested: { label: "Нужны правки", cls: "warn" },
    rejected: { label: "Отклонено", cls: "err" },
    published: { label: "Опубликовано", cls: "ok" },
    paused: { label: "На паузе", cls: "warn" },
  };

  const EVENT_TYPE_MAP = {
    submission: { label: "Отправка", cls: "info" },
    rejection: { label: "Отказ", cls: "err" },
    appeal: { label: "Апелляция", cls: "warn" },
    update: { label: "Обновление", cls: "info" },
    approval: { label: "Одобрение", cls: "ok" },
    reply: { label: "Ответ", cls: "info" },
    note: { label: "Заметка", cls: "neutral" },
  };

  const AI_MODE_MAP = {
    moderation_audit: "Аудит модерации",
    release_readiness: "Готовность релиза",
    appeal_draft: "Черновик ответа / апелляции",
    custom: "Свой запрос",
  };

  const QUICK_PROMPTS = {
    gp_risks: {
      mode: "moderation_audit",
      platformId: "gamepush",
      prompt: "Проанализируй главные риски отказа модерации GamePush для текущей сборки v5/v14 (реклама, SDK, ассеты, облачные сохранения, стабильность) и предложи конкретные шаги по их закрытию.",
    },
    vk_checklist: {
      mode: "release_readiness",
      platformId: "vk",
      prompt: "Составь детальный предрелизный чек-лист перед отправкой игры на модерацию VK Games: ассеты store-assets/vk, VK Bridge / GamePush SDK в iframe, мобильная адаптивность и политика рекламы.",
    },
    support_followup: {
      mode: "appeal_draft",
      platformId: "gamepush",
      prompt: "Напиши короткое, вежливое письмо-напоминание в поддержку/модерацию о повторной проверке обновлённой версии игры с указанием ключевых исправлений.",
    },
  };

  const URL_FIELD_IDS = [
    { field: "url", inputId: "mUrl", statusId: "urlStatus_url", openId: "openUrl_url" },
    { field: "panel_url", inputId: "mPanelUrl", statusId: "urlStatus_panel_url", openId: "openUrl_panel_url" },
    { field: "draft_url", inputId: "mDraftUrl", statusId: "urlStatus_draft_url", openId: "openUrl_draft_url" },
  ];

  const $ = (id) => document.getElementById(id);

  function escapeHtml(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "";
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "—";
    if (n < 1024) return `${n} Б`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
    return `${(n / (1024 * 1024)).toFixed(2)} МБ`;
  }

  function formatDate(str) {
    if (!str) return "—";
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return String(str);
    return d.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatShortDate(str) {
    if (!str) return "—";
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split("-");
      return `${d}.${m}.${y}`;
    }
    return formatDate(str);
  }

  function todayIso() {
    const d = new Date();
    const pad = (x) => String(x).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function pluralRu(n, forms) {
    const abs = Math.abs(Number(n)) || 0;
    const mod100 = abs % 100;
    const mod10 = abs % 10;
    if (mod100 >= 11 && mod100 <= 19) return forms[2];
    if (mod10 === 1) return forms[0];
    if (mod10 >= 2 && mod10 <= 4) return forms[1];
    return forms[2];
  }

  function showToast(msg, type = "info") {
    const wrap = $("toastWrap");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s";
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  async function copyText(text, label = "Скопировано") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label, "ok");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast(label, "ok");
      } catch {
        showToast("Не удалось скопировать", "err");
      }
      ta.remove();
    }
  }

  function setGlobalStatus(text, busy = false) {
    const el = $("globalStatus");
    el.textContent = text;
    el.classList.toggle("busy", busy);
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    let payload = null;
    const text = await res.text();
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { error: text || `HTTP ${res.status}` };
    }
    if (!res.ok) {
      const errMsg = (payload && (payload.error || payload.message)) || `Ошибка HTTP ${res.status}`;
      throw new Error(errMsg);
    }
    return payload;
  }

  function extractStateFromResponse(res) {
    if (res && Array.isArray(res.platforms)) return res;
    if (res && res.state && Array.isArray(res.state.platforms)) return res.state;
    return null;
  }

  function getPlatforms() {
    return (state.data && Array.isArray(state.data.platforms)) ? state.data.platforms : [];
  }

  function getSelectedPlatform() {
    const platforms = getPlatforms();
    if (!platforms.length) return null;
    return platforms.find((p) => p.id === state.selectedPlatformId) || platforms[0];
  }

  function getSortedAnalyses() {
    const list = Array.isArray(state.data && state.data.analyses) ? [...state.data.analyses] : [];
    list.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    return list;
  }

  function httpBadgeInfo(httpStatus) {
    if (httpStatus === null || httpStatus === undefined || httpStatus === "") {
      return { label: "HTTP: —", cls: "neutral" };
    }
    const code = Number(httpStatus);
    if (!Number.isNaN(code) && code >= 200 && code < 400) {
      return { label: `HTTP ${code}`, cls: "ok" };
    }
    if (!Number.isNaN(code) && code >= 400) {
      return { label: `HTTP ${code}`, cls: "err" };
    }
    const s = String(httpStatus);
    if (/ok|200|301|302/i.test(s)) return { label: s, cls: "ok" };
    return { label: s.slice(0, 24), cls: "warn" };
  }

  function checklistStats(platform) {
    const items = Array.isArray(platform.checklist) ? platform.checklist : [];
    const done = items.filter((i) => i.done).length;
    return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
  }

  function getPlatformsUsingVersion(versionName) {
    const needle = String(versionName || "").trim().toLowerCase();
    if (!needle) return [];
    return getPlatforms().filter((p) => {
      const uv = String(p.uploaded_version || "").trim().toLowerCase();
      return Boolean(uv && uv.includes(needle));
    });
  }

  function normalizeScore(score) {
    if (score === null || score === undefined || score === "") return null;
    const n = Number(score);
    if (Number.isNaN(n)) return null;
    return Math.round(n);
  }

  function scoreClass(score) {
    if (score === null) return "";
    const norm = score <= 10 ? score * 10 : score;
    if (norm >= 75) return "s-hi";
    if (norm >= 45) return "s-mid";
    return "s-lo";
  }

  function setMetaDirty(isDirty) {
    state.metaDirty = Boolean(isDirty);
    const badge = $("metaDirtyBadge");
    const btn = $("btnSaveMeta");
    if (badge) badge.classList.toggle("hidden", !state.metaDirty);
    if (btn) btn.classList.toggle("dirty", state.metaDirty);
  }

  function computeMetaDirty() {
    const p = getSelectedPlatform();
    if (!p) return false;
    return (
      $("mStatus").value !== (p.status || "not_started") ||
      $("mModStatus").value !== (p.moderation_status || "not_submitted") ||
      $("mProjectId").value.trim() !== String(p.project_id || "").trim() ||
      $("mUploadedVersion").value.trim() !== String(p.uploaded_version || "").trim() ||
      $("mUrl").value.trim() !== String(p.url || "").trim() ||
      $("mPanelUrl").value.trim() !== String(p.panel_url || "").trim() ||
      $("mDraftUrl").value.trim() !== String(p.draft_url || "").trim() ||
      $("mNotes").value !== String(p.notes || "")
    );
  }

  function updateOpenUrlButton(inputId, openId) {
    const input = $(inputId);
    const link = $(openId);
    if (!input || !link) return;
    const valid = safeUrl(input.value);
    if (valid) {
      link.href = valid;
      link.classList.remove("disabled");
      link.removeAttribute("aria-disabled");
    } else {
      link.href = "#";
      link.classList.add("disabled");
      link.setAttribute("aria-disabled", "true");
    }
  }

  function renderUrlCheckPill(checkObj) {
    if (!checkObj || typeof checkObj !== "object") return "";
    const latency = Number.isFinite(Number(checkObj.latency_ms)) ? ` · ${Math.round(Number(checkObj.latency_ms))}мс` : "";
    const tooltipParts = [];
    if (checkObj.error) tooltipParts.push(`Ошибка: ${checkObj.error}`);
    if (checkObj.final_url && checkObj.final_url !== checkObj.url) tooltipParts.push(`Итоговый URL: ${checkObj.final_url}`);
    if (checkObj.checked_at) tooltipParts.push(`Проверено: ${formatDate(checkObj.checked_at)}`);
    const title = tooltipParts.join("\n") || "Результат проверки URL";

    if (checkObj.ok) {
      const code = checkObj.status ? String(checkObj.status) : "OK";
      return `<span class="chip ok" title="${escapeHtml(title)}">${escapeHtml(code + latency)}</span>`;
    }
    const label = checkObj.status ? `HTTP ${checkObj.status}${latency}` : `Ошибка${latency}`;
    return `<span class="chip err" title="${escapeHtml(title)}">${escapeHtml(label)}</span>`;
  }

  /* ================= RENDERING ================= */

  function renderAll(options = {}) {
    if (!state.data) return;
    if (!state.selectedPlatformId && getPlatforms().length) {
      state.selectedPlatformId = getPlatforms()[0].id;
    }
    const sortedAnalyses = getSortedAnalyses();
    if (!state.selectedAnalysisId && sortedAnalyses.length) {
      state.selectedAnalysisId = sortedAnalyses[0].id;
    }

    renderTopbar();
    renderKpiStrip();
    renderTabCounts();
    renderPlatformSelector();
    renderModerationTab(options);
    renderVersionsTab();
    renderAnalysisTab();
  }

  function renderTopbar() {
    const agy = state.data.agy_status || {};
    const badge = $("agyBadge");
    const badgeText = $("agyBadgeText");
    badge.classList.remove("ok", "err");
    const model = agy.model || "gemini-helium-low";
    if (agy.available) {
      badge.classList.add("ok");
      badgeText.textContent = `${model} готов`;
      badge.title = agy.path ? `agy: ${agy.path}` : "agy доступен";
    } else {
      badge.classList.add("err");
      badgeText.textContent = `${model} недоступен`;
      badge.title = "CLI agy не найден";
    }
    $("updatedAt").textContent = `Обновлено: ${formatDate(state.data.updated_at)}`;

    // Populate AI model select preserving current selection
    const modelSel = $("aiModel");
    if (modelSel) {
      const prev = modelSel.value;
      const rawModels = Array.isArray(agy.models) && agy.models.length
        ? agy.models
        : [model, "gemini-helium-low"];
      const seen = new Set();
      const normalized = [];
      for (const item of rawModels) {
        const id = typeof item === "string" ? item : (item && (item.id || item.name));
        const label = typeof item === "string" ? item : (item && (item.label || item.id || item.name));
        if (id && !seen.has(id)) {
          seen.add(id);
          normalized.push({ id, label: label || id });
        }
      }
      if (!seen.has("gemini-helium-low")) {
        normalized.unshift({ id: "gemini-helium-low", label: "gemini-helium-low" });
      }
      modelSel.innerHTML = normalized
        .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`)
        .join("");
      if (prev && normalized.some((m) => m.id === prev)) {
        modelSel.value = prev;
      } else {
        modelSel.value = normalized.some((m) => m.id === "gemini-helium-low") ? "gemini-helium-low" : normalized[0].id;
      }
      const chip = $("aiModelChip");
      if (chip) chip.textContent = modelSel.value;
    }
  }

  function renderTabCounts() {
    const totalEvents = getPlatforms().reduce((acc, p) => acc + ((p.moderation_events || []).length), 0);
    $("tabCountEvents").textContent = String(totalEvents);
    $("tabCountVersions").textContent = String((state.data.versions || []).length);
    $("tabCountAnalyses").textContent = String((state.data.analyses || []).length);
  }

  function renderKpiStrip() {
    const platforms = getPlatforms();
    if (!platforms.length) {
      $("kpiStrip").innerHTML = `<div class="kpi-loading muted small">Нет данных о площадках</div>`;
      return;
    }

    $("kpiStrip").innerHTML = platforms.map((p) => {
      const modInfo = MOD_STATUS_MAP[p.moderation_status] || { label: p.moderation_status || "—", cls: "neutral" };
      const httpInfo = httpBadgeInfo(p.http_status);
      const chk = checklistStats(p);
      const isActive = p.id === state.selectedPlatformId;
      const storeUrl = safeUrl(p.url);
      const panelUrl = safeUrl(p.panel_url);
      const draftUrl = safeUrl(p.draft_url);

      return `
        <article class="kpi-card ${isActive ? "active" : ""}" data-platform-id="${escapeHtml(p.id)}">
          <div class="kpi-top">
            <div class="kpi-name">${escapeHtml(p.name || p.id)}</div>
            <div class="kpi-badges">
              <span class="chip ${modInfo.cls}">${escapeHtml(modInfo.label)}</span>
              <span class="chip ${httpInfo.cls}" title="Последняя проверка: ${escapeHtml(formatDate(p.last_checked))}">${escapeHtml(httpInfo.label)}</span>
            </div>
          </div>
          <div class="kpi-mid">
            <span class="kpi-version" title="Загруженная версия">${p.uploaded_version ? escapeHtml(p.uploaded_version) : "<span class='muted'>версия не указана</span>"}</span>
            <span>Чек-лист: <b>${chk.done}/${chk.total}</b></span>
          </div>
          <div class="progress-bar" aria-hidden="true">
            <div class="progress-fill ${chk.pct === 100 && chk.total > 0 ? "done" : ""}" style="width:${chk.pct}%"></div>
          </div>
          <div class="kpi-links">
            ${panelUrl ? `<a class="link-btn" href="${escapeHtml(panelUrl)}" target="_blank" rel="noopener noreferrer" data-ext="1">Панель ↗</a>` : `<span class="link-btn disabled">Панель</span>`}
            ${draftUrl ? `<a class="link-btn" href="${escapeHtml(draftUrl)}" target="_blank" rel="noopener noreferrer" data-ext="1">Черновик ↗</a>` : `<span class="link-btn disabled">Черновик</span>`}
            ${storeUrl ? `<a class="link-btn" href="${escapeHtml(storeUrl)}" target="_blank" rel="noopener noreferrer" data-ext="1">Магазин ↗</a>` : `<span class="link-btn disabled">Магазин</span>`}
          </div>
        </article>
      `;
    }).join("");
  }

  function renderPlatformSelector() {
    const platforms = getPlatforms();
    $("platformSeg").innerHTML = platforms.map((p) => {
      const on = p.id === state.selectedPlatformId ? "on" : "";
      return `<button type="button" class="seg-btn ${on}" data-select-platform="${escapeHtml(p.id)}">${escapeHtml(p.name || p.id)}</button>`;
    }).join("");

    const aiSel = $("aiPlatform");
    const prev = aiSel.value;
    aiSel.innerHTML = `<option value="">Все площадки</option>` + platforms.map((p) =>
      `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name || p.id)}</option>`
    ).join("");
    if (prev && platforms.some((p) => p.id === prev)) {
      aiSel.value = prev;
    }
  }

  function renderChecklistSection(p) {
    const items = Array.isArray(p.checklist) ? p.checklist : [];
    const chk = checklistStats(p);
    $("chkProgressLabel").textContent = `${chk.done}/${chk.total}`;
    const bar = $("chkProgressBar");
    bar.style.width = `${chk.pct}%`;
    bar.classList.toggle("done", chk.pct === 100 && chk.total > 0);

    if (!items.length) {
      $("checklistItems").innerHTML = `<div class="empty">Чек-лист пуст</div>`;
    } else {
      $("checklistItems").innerHTML = items.map((item, idx) => `
        <div class="chk-item ${item.done ? "done" : ""}" data-chk-index="${idx}" data-chk-id="${escapeHtml(item.id)}">
          <div class="chk-head">
            <label class="chk-row" for="chk-box-${idx}">
              <input type="checkbox" id="chk-box-${idx}" name="chk-box-${idx}" class="chk-box" data-chk-id="${escapeHtml(item.id)}" ${item.done ? "checked" : ""}>
              <span class="chk-label">${escapeHtml(item.label || item.id)}</span>
            </label>
            <button type="button" class="btn ghost tiny danger chk-del" data-del-chk="${escapeHtml(item.id)}" title="Удалить пункт">✕</button>
          </div>
          <input type="text" id="chk-note-${idx}" name="chk-note-${idx}" class="chk-note" data-chk-id="${escapeHtml(item.id)}" data-orig-note="${escapeHtml(item.note || "")}" value="${escapeHtml(item.note || "")}" placeholder="Заметка по пункту (Enter или blur — сохранить)…" aria-label="Заметка: ${escapeHtml(item.label || item.id)}">
        </div>
      `).join("");
    }
  }

  function renderModerationTab(options = {}) {
    const p = getSelectedPlatform();
    if (!p) {
      $("timeline").innerHTML = `<div class="empty">Выберите площадку</div>`;
      $("checklistItems").innerHTML = `<div class="empty">Нет данных</div>`;
      return;
    }

    $("eventPlatformLabel").textContent = p.name || p.id;
    const httpInfo = httpBadgeInfo(p.http_status);
    const httpPill = $("selectedHttpPill");
    httpPill.textContent = httpInfo.label;
    httpPill.className = `pill small chip ${httpInfo.cls}`;
    httpPill.title = p.last_checked ? `Проверено: ${formatDate(p.last_checked)}` : "Ещё не проверялось";

    // Metadata form (preserve unsaved inputs if requested)
    if (!options.preserveMetaForm) {
      $("mStatus").value = p.status || "not_started";
      $("mModStatus").value = p.moderation_status || "not_submitted";
      $("mProjectId").value = p.project_id || "";
      $("mUploadedVersion").value = p.uploaded_version || "";
      $("mUrl").value = p.url || "";
      $("mPanelUrl").value = p.panel_url || "";
      $("mDraftUrl").value = p.draft_url || "";
      $("mNotes").value = p.notes || "";
      setMetaDirty(false);
    }

    // Per-URL live status pills & quick open buttons
    const urlsCheck = (p.last_check && p.last_check.urls) || {};
    for (const cfg of URL_FIELD_IDS) {
      const slot = $(cfg.statusId);
      if (slot) slot.innerHTML = renderUrlCheckPill(urlsCheck[cfg.field]);
      updateOpenUrlButton(cfg.inputId, cfg.openId);
    }

    if (!$("evDate").value) {
      $("evDate").value = todayIso();
    }

    // Timeline
    const events = Array.isArray(p.moderation_events) ? [...p.moderation_events] : [];
    events.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    $("timelineCount").textContent = `${events.length} ${pluralRu(events.length, ["событие", "события", "событий"])}`;

    if (!events.length) {
      $("timeline").innerHTML = `<div class="empty">Журнал пока пуст. Добавьте первую отправку, замечание или заметку выше.</div>`;
    } else {
      $("timeline").innerHTML = events.map((ev) => {
        const t = EVENT_TYPE_MAP[ev.type] || { label: ev.type || "Событие", cls: "neutral" };
        return `
          <article class="tl-item type-${escapeHtml(ev.type || "note")}">
            <div class="tl-head">
              <span class="chip ${t.cls}">${escapeHtml(t.label)}</span>
              <span class="tl-title">${escapeHtml(ev.title || "Без заголовка")}</span>
              <div class="spacer"></div>
              <button class="btn ghost tiny danger" type="button" data-del-event="${escapeHtml(ev.id)}" title="Удалить событие">✕</button>
            </div>
            ${ev.body ? `<div class="tl-body">${escapeHtml(ev.body)}</div>` : ""}
            <div class="tl-meta">
              <span>${escapeHtml(formatShortDate(ev.date))}</span>
              <span>${ev.source ? `Источник: ${escapeHtml(ev.source)}` : ""}</span>
            </div>
          </article>
        `;
      }).join("");
    }

    renderChecklistSection(p);
  }

  function renderQuickFolders() {
    const bar = $("quickFoldersBar");
    if (!bar) return;
    const raw = state.data && state.data.project && state.data.project.quick_folders;
    let folders = [];
    if (Array.isArray(raw)) {
      folders = raw.filter((f) => f && f.path);
    } else if (raw && typeof raw === "object") {
      folders = Object.entries(raw).map(([label, path]) => ({ label, path: String(path), exists: true }));
    }

    if (!folders.length) {
      bar.classList.add("hidden");
      bar.innerHTML = "";
      return;
    }

    bar.classList.remove("hidden");
    bar.innerHTML = `<span class="muted small">Папки:</span>` + folders.map((f) => {
      const label = f.label || f.name || f.id || f.path;
      const missing = f.exists === false;
      const title = missing ? `Папка не найдена: ${f.path}` : `Открыть в Проводнике: ${f.path}`;
      return `
        <button type="button" class="folder-pill" data-open-path="${escapeHtml(f.path)}" title="${escapeHtml(title)}" ${missing ? "disabled" : ""}>
          📁 ${escapeHtml(label)}
        </button>
      `;
    }).join("");
  }

  function renderVersionsTab() {
    renderQuickFolders();

    // Git badge: read git.last_commit, git.dirty_count, and show git.gp_last_commit in tooltip
    const git = state.data.git_info;
    const gitBadge = $("gitBadge");
    if (git && typeof git === "object" && (git.branch || git.last_commit || git.commit || git.latest_commit)) {
      const branch = git.branch || "main";
      const commit = git.last_commit || git.commit || git.latest_commit || "";
      const dirty = Number(git.dirty_count || 0);
      const dirtyTxt = dirty > 0 ? ` · ${dirty} изм.` : "";
      const commitStr = String(commit);
      const commitShort = commitStr.length > 42 ? `${commitStr.slice(0, 42)}…` : commitStr;
      gitBadge.textContent = `git: ${branch}${commitShort ? " · " + commitShort : ""}${dirtyTxt}`;
      const tips = [];
      if (commit) tips.push(`Основной репо: ${commit}`);
      if (dirty > 0) tips.push(`Незакоммиченных изменений: ${dirty}`);
      if (git.gp_last_commit) tips.push(`backpack-merge-gp: ${git.gp_last_commit}`);
      gitBadge.title = tips.join("\n") || "Статус git";
      gitBadge.className = dirty > 0 ? "pill small chip warn" : "pill small";
    } else if (typeof git === "string" && git.trim()) {
      const gitShort = git.length > 50 ? `${git.slice(0, 50)}…` : git;
      gitBadge.textContent = `git: ${gitShort}`;
      gitBadge.title = git;
      gitBadge.className = "pill small";
    } else {
      gitBadge.textContent = "git: —";
      gitBadge.title = "";
      gitBadge.className = "pill small";
    }

    const allVersions = Array.isArray(state.data.versions) ? state.data.versions : [];
    const query = ($("versionSearch").value || "").trim().toLowerCase();
    const onlyBg = $("onlyWithBg").checked;
    const onlyItems = $("onlyWithItems").checked;

    const filtered = allVersions.filter((v) => {
      if (onlyBg && !v.has_bg) return false;
      if (onlyItems && !v.has_items) return false;
      if (query) {
        const hay = `${v.name || ""} ${v.path || ""} ${v.asset_summary || ""} ${v.source_label || ""} ${v.source || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    let latestPath = "";
    let latestTime = 0;
    for (const v of allVersions) {
      const t = v.modified ? new Date(v.modified).getTime() : 0;
      if (!Number.isNaN(t) && t > latestTime) {
        latestTime = t;
        latestPath = v.path || v.name || "";
      }
    }

    const activePlat = getSelectedPlatform();
    const activePlatShort = activePlat ? (activePlat.short_name || activePlat.name || activePlat.id) : "";

    $("versionsSummary").textContent = `${filtered.length} из ${allVersions.length} архивов`;

    if (!filtered.length) {
      $("versionsBody").innerHTML = `<tr><td colspan="7" class="empty">Архивы не найдены</td></tr>`;
      return;
    }

    $("versionsBody").innerHTML = filtered.map((v) => {
      const isLatest = (v.path || v.name || "") === latestPath && latestTime > 0;
      const usingPlatforms = getPlatformsUsingVersion(v.name);
      const isUploaded = usingPlatforms.length > 0;
      const rowCls = isUploaded ? "row-uploaded" : (isLatest ? "row-latest" : "");
      const usedShort = usingPlatforms.map((p) => p.short_name || p.name || p.id).join(", ");
      const usedFull = usingPlatforms.map((p) => p.name || p.id).join(", ");

      const jsBytes = Number.isFinite(Number(v.total_js_bytes))
        ? Number(v.total_js_bytes)
        : (Array.isArray(v.js_files) ? v.js_files.reduce((acc, f) => acc + Number(f.size || 0), 0) : 0);
      const cssBytes = Number.isFinite(Number(v.total_css_bytes))
        ? Number(v.total_css_bytes)
        : (Array.isArray(v.css_files) ? v.css_files.reduce((acc, f) => acc + Number(f.size || 0), 0) : 0);

      const filesList = Array.isArray(v.files) ? v.files : [];
      const filesHtml = filesList.length
        ? `
          <details class="zip-files">
            <summary>Файлы (${filesList.length}${v.file_count && v.file_count > filesList.length ? ` из ${v.file_count}` : ""})</summary>
            <ul class="zip-file-list">
              ${filesList.map((f) => {
                if (typeof f === "string") return `<li>${escapeHtml(f)}</li>`;
                const fname = (f && (f.name || f.path)) || "";
                const fsize = f && Number.isFinite(Number(f.size)) ? ` (${formatBytes(f.size)})` : "";
                return `<li>${escapeHtml(fname + fsize)}</li>`;
              }).join("")}
            </ul>
          </details>
        `
        : "";

      return `
        <tr class="${rowCls}">
          <td>
            <div class="ver-name">
              <span>${escapeHtml(v.name || "—")}</span>
              ${isUploaded ? `<span class="chip ok" title="Используется на: ${escapeHtml(usedFull)}">загружена: ${escapeHtml(usedShort)}</span>` : ""}
              ${isLatest ? `<span class="chip info">свежая</span>` : ""}
            </div>
            <div class="ver-path">${escapeHtml(v.path || "")}</div>
          </td>
          <td><span class="chip neutral">${escapeHtml(v.source_label || v.source || "—")}</span></td>
          <td style="white-space:nowrap">${escapeHtml(formatBytes(v.size_bytes))}</td>
          <td style="white-space:nowrap">${escapeHtml(formatDate(v.modified || v.modified_at))}</td>
          <td>
            <div class="asset-badges">
              <span class="chip ${v.has_bg ? "ok" : "neutral"}">assets/bg</span>
              <span class="chip ${v.has_items ? "ok" : "neutral"}">assets/items</span>
            </div>
            ${(jsBytes > 0 || cssBytes > 0) ? `
              <div class="bundle-sizes">
                ${jsBytes > 0 ? `<span class="chip info">JS ${escapeHtml(formatBytes(jsBytes))}</span>` : ""}
                ${cssBytes > 0 ? `<span class="chip neutral">CSS ${escapeHtml(formatBytes(cssBytes))}</span>` : ""}
              </div>
            ` : ""}
          </td>
          <td class="small muted">
            <div>${escapeHtml(v.asset_summary || "—")}</div>
            ${filesHtml}
          </td>
          <td>
            <div class="ver-actions">
              <div class="ver-actions-row">
                <button type="button" class="btn tiny" data-open-path="${escapeHtml(v.path || "")}" title="Показать файл в Проводнике">В Проводнике</button>
                <button type="button" class="btn tiny" data-copy-path="${escapeHtml(v.path || "")}">Копировать путь</button>
              </div>
              ${activePlat ? `
                <button type="button" class="btn tiny primary" data-pick-version="${escapeHtml(v.name || "")}" title="Указать эту версию для ${escapeHtml(activePlat.name || activePlat.id)}">
                  Выбрать для ${escapeHtml(activePlatShort)}
                </button>
              ` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderAnalysisTab() {
    const analyses = getSortedAnalyses();
    $("historyCount").textContent = String(analyses.length);

    if (!analyses.length) {
      $("analysisHistory").innerHTML = `<div class="empty">Пока нет сохранённых анализов</div>`;
      $("analysisDetail").innerHTML = `<div class="empty">Выберите режим и нажмите <b>«Запустить анализ»</b>, чтобы получить аудит модерации или черновик ответа от <b>gemini-helium-low</b>.</div>`;
      return;
    }

    if (!analyses.some((a) => a.id === state.selectedAnalysisId)) {
      state.selectedAnalysisId = analyses[0].id;
    }

    const platformMap = {};
    for (const p of getPlatforms()) platformMap[p.id] = p.name || p.id;

    $("analysisHistory").innerHTML = analyses.map((a) => {
      const active = a.id === state.selectedAnalysisId ? "active" : "";
      const modeLabel = AI_MODE_MAP[a.mode] || a.mode || "Анализ";
      const s = normalizeScore(a.score);
      const chipCls = a.error ? "err" : (s === null ? "neutral" : (s <= 10 ? (s >= 7 ? "ok" : s >= 4 ? "warn" : "err") : (s >= 75 ? "ok" : s >= 45 ? "warn" : "err")));
      const chipTxt = a.error ? "ошибка" : (s !== null ? `${s}${s <= 10 ? "/10" : "/100"}` : "ok");
      const pName = a.platform_id && a.platform_id !== "all" ? (platformMap[a.platform_id] || a.platform_id) : "Все площадки";
      return `
        <div class="hist-item ${active}" data-analysis-id="${escapeHtml(a.id)}">
          <div class="hist-top">
            <span class="hist-mode">${escapeHtml(modeLabel)}</span>
            <span class="hist-right">
              <span class="chip ${chipCls}">${escapeHtml(chipTxt)}</span>
              <button type="button" class="btn ghost tiny danger hist-del" data-del-analysis="${escapeHtml(a.id)}" title="Удалить анализ">✕</button>
            </span>
          </div>
          <div class="hist-meta">
            <span>${escapeHtml(pName)}</span>
            <span>${escapeHtml(formatDate(a.created_at))}</span>
          </div>
        </div>
      `;
    }).join("");

    const a = analyses.find((x) => x.id === state.selectedAnalysisId) || analyses[0];
    const modeLabel = AI_MODE_MAP[a.mode] || a.mode || "Анализ";
    const pName = a.platform_id && a.platform_id !== "all" ? (platformMap[a.platform_id] || a.platform_id) : "Все площадки";
    const s = normalizeScore(a.score);
    const sCls = scoreClass(s);
    const risks = Array.isArray(a.risks) ? a.risks : [];
    const recs = Array.isArray(a.recommendations) ? a.recommendations : [];
    const gaps = Array.isArray(a.checklist_gaps) ? a.checklist_gaps : [];

    const targetPlatId = (a.platform_id && a.platform_id !== "all" && platformMap[a.platform_id])
      ? a.platform_id
      : (state.selectedPlatformId || (getPlatforms()[0] && getPlatforms()[0].id) || "");
    const targetPlatName = targetPlatId ? (platformMap[targetPlatId] || targetPlatId) : "";

    $("analysisDetail").innerHTML = `
      <div class="card">
        <div class="ai-header">
          ${s !== null ? `<div class="score-gauge ${sCls}">${escapeHtml(s)}<span>${s <= 10 ? "из 10" : "из 100"}</span></div>` : ""}
          <div style="flex:1; min-width:200px">
            <div style="font-size:16px; font-weight:700">${escapeHtml(modeLabel)}</div>
            <div class="meta" style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px">
              <span class="chip info">${escapeHtml(pName)}</span>
              <span class="chip neutral">${escapeHtml(a.model || "gemini-helium-low")}</span>
              <span class="muted small">${escapeHtml(formatDate(a.created_at))}</span>
            </div>
          </div>
        </div>
        ${a.error ? `<div class="ai-error"><b>Ошибка:</b> ${escapeHtml(a.error)}</div>` : ""}
        ${a.summary ? `<div style="font-size:14px; line-height:1.5; white-space:pre-wrap">${escapeHtml(a.summary)}</div>` : ""}
      </div>

      ${risks.length ? `
        <div class="card">
          <div class="card-h"><span>Риски и возможные причины отказа</span><span class="chip err">${risks.length}</span></div>
          <ul class="ai-list">${risks.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
        </div>
      ` : ""}

      ${recs.length ? `
        <div class="card">
          <div class="card-h"><span>Рекомендации</span><span class="chip ok">${recs.length}</span></div>
          <ul class="ai-list">${recs.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
        </div>
      ` : ""}

      ${gaps.length ? `
        <div class="card">
          <div class="card-h"><span>Пробелы в чек-листе</span><span class="chip warn">${gaps.length}</span></div>
          <ul class="ai-list">${gaps.map((g) => `<li>${escapeHtml(g)}</li>`).join("")}</ul>
        </div>
      ` : ""}

      ${a.draft_reply ? `
        <div class="card">
          <div class="card-h">
            <span>Черновик ответа / апелляции</span>
            <div class="card-h-actions">
              <button type="button" class="btn tiny" id="btnCopyDraft">Копировать текст</button>
              ${targetPlatId ? `<button type="button" class="btn tiny primary" id="btnDraftToLog" title="Добавить черновик в журнал модерации (${escapeHtml(targetPlatName)})">В журнал модерации</button>` : ""}
            </div>
          </div>
          <pre class="code-block" id="draftReplyText">${escapeHtml(a.draft_reply)}</pre>
        </div>
      ` : ""}

      ${a.raw_text ? `
        <div class="card">
          <details class="raw-details">
            <summary>Сырой ответ модели (raw_text)</summary>
            <pre class="code-block">${escapeHtml(a.raw_text)}</pre>
          </details>
        </div>
      ` : ""}
    `;

    const copyBtn = $("btnCopyDraft");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => copyText(a.draft_reply, "Черновик ответа скопирован"));
    }
    const logBtn = $("btnDraftToLog");
    if (logBtn && targetPlatId) {
      logBtn.addEventListener("click", () => addDraftReplyToLog(a, targetPlatId, targetPlatName, logBtn));
    }
  }

  /* ================= ACTIONS ================= */

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".nav-bar .tab").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("on", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== `panel-${tabName}`);
    });
  }

  function selectPlatform(platformId, goToModeration = false) {
    state.selectedPlatformId = platformId;
    renderKpiStrip();
    renderPlatformSelector();
    renderModerationTab();
    renderVersionsTab();
    if (goToModeration) switchTab("moderation");
  }

  async function loadState() {
    setGlobalStatus("Загрузка данных…", true);
    try {
      const data = await apiFetch("/api/state");
      state.data = data;
      renderAll();
      setGlobalStatus("");
    } catch (err) {
      setGlobalStatus(`Ошибка загрузки: ${err.message}`, false);
      showToast(`Ошибка загрузки состояния: ${err.message}`, "err");
    }
  }

  async function runCheck() {
    if (state.isChecking) return;
    state.isChecking = true;
    const btn = $("btnCheck");
    btn.disabled = true;
    setGlobalStatus("Проверка площадок, сборок и git…", true);
    try {
      const res = await apiFetch("/api/check", { method: "POST" });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Проверка площадок и сборок завершена", "ok");
      setGlobalStatus("");
    } catch (err) {
      showToast(`Ошибка проверки: ${err.message}`, "err");
      setGlobalStatus(`Ошибка проверки: ${err.message}`, false);
    } finally {
      state.isChecking = false;
      btn.disabled = false;
    }
  }

  async function syncContextMd() {
    const btn = $("btnSyncContext");
    btn.disabled = true;
    setGlobalStatus("Синхронизация CONTEXT.md…", true);
    try {
      await apiFetch("/api/sync-context", { method: "POST" });
      showToast("CONTEXT.md синхронизирован", "ok");
      setGlobalStatus("");
    } catch (err) {
      showToast(`Ошибка синхронизации CONTEXT.md: ${err.message}`, "err");
      setGlobalStatus(`Ошибка синхронизации: ${err.message}`, false);
    } finally {
      btn.disabled = false;
    }
  }

  async function openPathInExplorer(path) {
    if (!path) return;
    try {
      await apiFetch("/api/open-path", {
        method: "POST",
        body: JSON.stringify({ path }),
      });
      showToast("Открыто в Проводнике", "ok");
    } catch (err) {
      showToast(`Не удалось открыть путь: ${err.message}`, "err");
    }
  }

  async function selectVersionForActivePlatform(versionName) {
    const p = getSelectedPlatform();
    if (!p || !versionName) return;
    setGlobalStatus("Обновление версии…", true);
    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(p.id)}`, {
        method: "POST",
        body: JSON.stringify({ uploaded_version: versionName }),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll();
      showToast(`Версия ${versionName} выбрана для ${p.name || p.id}`, "ok");
      setGlobalStatus("");
    } catch (err) {
      showToast(`Ошибка выбора версии: ${err.message}`, "err");
      setGlobalStatus(`Ошибка: ${err.message}`, false);
    }
  }

  function readChecklistFromDom() {
    const p = getSelectedPlatform();
    if (!p) return [];
    const orig = Array.isArray(p.checklist) ? p.checklist : [];
    return orig.map((item, idx) => {
      const row = document.querySelector(`.chk-item[data-chk-index="${idx}"]`);
      if (!row) return item;
      const box = row.querySelector(".chk-box");
      const note = row.querySelector(".chk-note");
      return {
        ...item,
        done: box ? Boolean(box.checked) : Boolean(item.done),
        note: note ? note.value : (item.note || ""),
      };
    });
  }

  async function savePlatformFields(includeChecklist = true) {
    const p = getSelectedPlatform();
    if (!p) return;
    const payload = {
      status: $("mStatus").value,
      moderation_status: $("mModStatus").value,
      project_id: $("mProjectId").value.trim(),
      uploaded_version: $("mUploadedVersion").value.trim(),
      url: $("mUrl").value.trim(),
      panel_url: $("mPanelUrl").value.trim(),
      draft_url: $("mDraftUrl").value.trim(),
      notes: $("mNotes").value,
    };
    if (includeChecklist) {
      payload.checklist = readChecklistFromDom();
    }
    setGlobalStatus("Сохранение…", true);
    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(p.id)}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      setMetaDirty(false);
      renderAll();
      showToast(`Сохранено: ${p.name || p.id}`, "ok");
      setGlobalStatus("");
    } catch (err) {
      showToast(`Ошибка сохранения: ${err.message}`, "err");
      setGlobalStatus(`Ошибка сохранения: ${err.message}`, false);
    }
  }

  async function saveChecklistOnly(toastMsg = "") {
    const p = getSelectedPlatform();
    if (!p) return;
    const prevChecklist = JSON.parse(JSON.stringify(p.checklist || []));
    const updatedChecklist = readChecklistFromDom();

    // Optimistic UI update
    p.checklist = updatedChecklist;
    const chk = checklistStats(p);
    $("chkProgressLabel").textContent = `${chk.done}/${chk.total}`;
    const bar = $("chkProgressBar");
    bar.style.width = `${chk.pct}%`;
    bar.classList.toggle("done", chk.pct === 100 && chk.total > 0);
    renderKpiStrip();

    const statusEl = $("chkSaveStatus");
    if (statusEl) statusEl.textContent = "сохранение…";

    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(p.id)}`, {
        method: "POST",
        body: JSON.stringify({ checklist: updatedChecklist }),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll({ preserveMetaForm: state.metaDirty });
      if (statusEl) statusEl.textContent = "сохранено";
      if (toastMsg) showToast(toastMsg, "ok");
    } catch (err) {
      p.checklist = prevChecklist;
      renderAll({ preserveMetaForm: state.metaDirty });
      if (statusEl) statusEl.textContent = "ошибка";
      showToast(`Ошибка сохранения чек-листа: ${err.message}`, "err");
    }
  }

  async function addChecklistItem(e) {
    e.preventDefault();
    const p = getSelectedPlatform();
    if (!p) return;
    const input = $("newChecklistLabel");
    const label = input.value.trim();
    if (!label) {
      input.focus();
      return;
    }
    const btn = $("btnAddChecklistItem");
    btn.disabled = true;
    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(p.id)}/checklist`, {
        method: "POST",
        body: JSON.stringify({ label, category: "general", done: false }),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      input.value = "";
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Пункт чек-листа добавлен", "ok");
    } catch (err) {
      showToast(`Не удалось добавить пункт: ${err.message}`, "err");
    } finally {
      btn.disabled = false;
    }
  }

  async function deleteChecklistItem(itemId) {
    const p = getSelectedPlatform();
    if (!p || !itemId) return;
    try {
      const res = await apiFetch(
        `/api/platforms/${encodeURIComponent(p.id)}/checklist/${encodeURIComponent(itemId)}`,
        { method: "DELETE" }
      );
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Пункт чек-листа удалён", "ok");
    } catch (err) {
      showToast(`Не удалось удалить пункт: ${err.message}`, "err");
    }
  }

  async function addModerationEvent(e) {
    e.preventDefault();
    const p = getSelectedPlatform();
    if (!p) return;
    const title = $("evTitle").value.trim();
    if (!title) {
      showToast("Укажите заголовок события", "warn");
      $("evTitle").focus();
      return;
    }
    const payload = {
      date: $("evDate").value || todayIso(),
      type: $("evType").value,
      title,
      body: $("evBody").value.trim(),
      source: $("evSource").value.trim(),
    };
    const btn = $("btnAddEvent");
    btn.disabled = true;
    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(p.id)}/events`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      $("evTitle").value = "";
      $("evBody").value = "";
      $("evSource").value = "";
      $("evDate").value = todayIso();
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Событие добавлено в журнал", "ok");
    } catch (err) {
      showToast(`Не удалось добавить событие: ${err.message}`, "err");
    } finally {
      btn.disabled = false;
    }
  }

  async function deleteEvent(eventId) {
    const p = getSelectedPlatform();
    if (!p || !eventId) return;
    try {
      const res = await apiFetch(
        `/api/platforms/${encodeURIComponent(p.id)}/events/${encodeURIComponent(eventId)}`,
        { method: "DELETE" }
      );
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Событие удалено", "ok");
    } catch (err) {
      showToast(`Не удалось удалить: ${err.message}`, "err");
    }
  }

  async function deleteAnalysis(analysisId) {
    if (!analysisId) return;
    try {
      const res = await apiFetch(`/api/analyses/${encodeURIComponent(analysisId)}`, {
        method: "DELETE",
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      if (state.selectedAnalysisId === analysisId) {
        const remaining = getSortedAnalyses();
        state.selectedAnalysisId = remaining.length ? remaining[0].id : null;
      }
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast("Анализ удалён", "ok");
    } catch (err) {
      showToast(`Не удалось удалить анализ: ${err.message}`, "err");
    }
  }

  async function addDraftReplyToLog(analysis, platformId, platformName, btn) {
    if (!analysis || !analysis.draft_reply || !platformId) return;
    btn.disabled = true;
    const evType = analysis.mode === "appeal_draft" ? "appeal" : "reply";
    const evTitle = analysis.mode === "appeal_draft"
      ? "Черновик апелляции (из ИИ-анализа)"
      : "Черновик ответа (из ИИ-анализа)";
    try {
      const res = await apiFetch(`/api/platforms/${encodeURIComponent(platformId)}/events`, {
        method: "POST",
        body: JSON.stringify({
          date: todayIso(),
          type: evType,
          title: evTitle,
          body: analysis.draft_reply,
          source: `ai:${analysis.model || "gemini-helium-low"}`,
        }),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      renderAll({ preserveMetaForm: state.metaDirty });
      showToast(`Добавлено в журнал модерации (${platformName})`, "ok");
    } catch (err) {
      showToast(`Не удалось добавить в журнал: ${err.message}`, "err");
    } finally {
      btn.disabled = false;
    }
  }

  function startTimer() {
    state.timerStart = Date.now();
    const el = $("aiTimer");
    el.classList.add("busy");
    el.textContent = "0 сек…";
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - state.timerStart) / 1000);
      el.textContent = `${sec} сек…`;
    }, 500);
  }

  function stopTimer(text = "") {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    const el = $("aiTimer");
    el.classList.remove("busy");
    el.textContent = text;
  }

  async function runAnalysis(e) {
    e.preventDefault();
    if (state.isAnalyzing) return;
    state.isAnalyzing = true;
    const btn = $("btnRunAnalyze");
    btn.disabled = true;
    const model = ($("aiModel") && $("aiModel").value) || "gemini-helium-low";
    startTimer();
    setGlobalStatus(`Выполняется ИИ-анализ (${model})…`, true);

    const payload = {
      mode: $("aiMode").value,
      platform_id: $("aiPlatform").value || "",
      custom_prompt: $("aiPrompt").value.trim(),
      model,
    };

    try {
      const res = await apiFetch("/api/analyze", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.data = extractStateFromResponse(res) || await apiFetch("/api/state");
      if (res && res.analysis && res.analysis.id) {
        state.selectedAnalysisId = res.analysis.id;
      }
      renderAll({ preserveMetaForm: state.metaDirty });
      const elapsed = Math.floor((Date.now() - state.timerStart) / 1000);
      stopTimer(`Готово за ${elapsed} сек`);
      setGlobalStatus("");
      if (res && res.analysis && res.analysis.error) {
        showToast("Анализ завершился с ошибкой", "warn");
      } else {
        showToast("ИИ-анализ готов", "ok");
      }
    } catch (err) {
      stopTimer("Ошибка");
      setGlobalStatus(`Ошибка анализа: ${err.message}`, false);
      showToast(`Ошибка ИИ-анализа: ${err.message}`, "err");
    } finally {
      state.isAnalyzing = false;
      btn.disabled = false;
    }
  }

  /* ================= EVENTS ================= */

  function isEditableElement(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  function bindEvents() {
    // Topbar
    $("btnSyncContext").addEventListener("click", syncContextMd);
    $("btnCheck").addEventListener("click", runCheck);
    $("btnQuickAnalyze").addEventListener("click", () => {
      switchTab("analysis");
      const p = getSelectedPlatform();
      if (p && !$("aiPlatform").value) {
        $("aiPlatform").value = p.id;
      }
      $("aiPrompt").focus();
    });

    // Global keyboard shortcuts: Ctrl+S, 1/2/3 tabs, R check
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        savePlatformFields(true);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableElement(document.activeElement)) {
        return;
      }
      if (e.key === "1") {
        switchTab("moderation");
      } else if (e.key === "2") {
        switchTab("versions");
      } else if (e.key === "3") {
        switchTab("analysis");
      } else if (e.key === "r" || e.key === "R") {
        runCheck();
      }
    });

    // Tabs
    document.querySelectorAll(".nav-bar .tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // KPI Cards delegation
    $("kpiStrip").addEventListener("click", (e) => {
      if (e.target.closest("[data-ext='1']")) return;
      const card = e.target.closest(".kpi-card");
      if (card && card.dataset.platformId) {
        selectPlatform(card.dataset.platformId, true);
      }
    });

    // Platform selector seg
    $("platformSeg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-select-platform]");
      if (btn) selectPlatform(btn.dataset.selectPlatform, false);
    });

    // Event form
    $("eventForm").addEventListener("submit", addModerationEvent);
    $("evBody").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        $("eventForm").requestSubmit();
      }
    });

    // Delete event delegation
    $("timeline").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del-event]");
      if (btn) deleteEvent(btn.dataset.delEvent);
    });

    // Metadata form: dirty tracking, live open-URL button sync, Ctrl+Enter
    $("btnSaveMeta").addEventListener("click", () => savePlatformFields(true));
    const onMetaChanged = () => {
      setMetaDirty(computeMetaDirty());
      for (const cfg of URL_FIELD_IDS) {
        updateOpenUrlButton(cfg.inputId, cfg.openId);
      }
    };
    $("metaForm").addEventListener("input", onMetaChanged);
    $("metaForm").addEventListener("change", onMetaChanged);
    $("metaForm").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        savePlatformFields(true);
      }
    });

    // Checklist: optimistic toggle + auto-save on checkbox, note blur/Enter, inline add, delete
    $("checklistItems").addEventListener("change", (e) => {
      if (e.target.classList.contains("chk-box")) {
        const row = e.target.closest(".chk-item");
        if (row) row.classList.toggle("done", e.target.checked);
        saveChecklistOnly("Чек-лист обновлён");
      }
    });

    $("checklistItems").addEventListener("focusout", (e) => {
      if (e.target.classList.contains("chk-note")) {
        const orig = e.target.dataset.origNote || "";
        if (e.target.value !== orig) {
          e.target.dataset.origNote = e.target.value;
          saveChecklistOnly("Заметка сохранена");
        }
      }
    });

    $("checklistItems").addEventListener("keydown", (e) => {
      if (e.target.classList.contains("chk-note") && e.key === "Enter") {
        e.preventDefault();
        e.target.blur();
      }
    });

    $("checklistItems").addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-del-chk]");
      if (delBtn) deleteChecklistItem(delBtn.dataset.delChk);
    });

    $("addChecklistForm").addEventListener("submit", addChecklistItem);

    // Quick folders bar
    $("quickFoldersBar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-path]");
      if (btn && !btn.disabled) openPathInExplorer(btn.dataset.openPath);
    });

    // Versions filters & actions
    $("versionSearch").addEventListener("input", renderVersionsTab);
    $("onlyWithBg").addEventListener("change", renderVersionsTab);
    $("onlyWithItems").addEventListener("change", renderVersionsTab);
    $("versionsBody").addEventListener("click", (e) => {
      const openBtn = e.target.closest("[data-open-path]");
      if (openBtn) {
        openPathInExplorer(openBtn.dataset.openPath);
        return;
      }
      const copyBtn = e.target.closest("[data-copy-path]");
      if (copyBtn) {
        copyText(copyBtn.dataset.copyPath, "Путь скопирован");
        return;
      }
      const pickBtn = e.target.closest("[data-pick-version]");
      if (pickBtn) {
        selectVersionForActivePlatform(pickBtn.dataset.pickVersion);
      }
    });

    // AI analysis form, model chip, quick prompts & history
    $("analyzeForm").addEventListener("submit", runAnalysis);
    $("aiModel").addEventListener("change", () => {
      const chip = $("aiModelChip");
      if (chip) chip.textContent = $("aiModel").value;
    });
    $("aiQuickPrompts").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-quick-prompt]");
      if (!chip) return;
      const preset = QUICK_PROMPTS[chip.dataset.quickPrompt];
      if (!preset) return;
      $("aiMode").value = preset.mode;
      if (preset.platformId && getPlatforms().some((p) => p.id === preset.platformId)) {
        $("aiPlatform").value = preset.platformId;
      }
      $("aiPrompt").value = preset.prompt;
      $("aiPrompt").focus();
    });
    $("aiPrompt").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        $("analyzeForm").requestSubmit();
      }
    });
    $("analysisHistory").addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-del-analysis]");
      if (delBtn) {
        e.stopPropagation();
        deleteAnalysis(delBtn.dataset.delAnalysis);
        return;
      }
      const item = e.target.closest("[data-analysis-id]");
      if (item) {
        state.selectedAnalysisId = item.dataset.analysisId;
        renderAnalysisTab();
      }
    });
  }

  /* ================= INIT ================= */

  bindEvents();
  $("evDate").value = todayIso();
  loadState();
})();
