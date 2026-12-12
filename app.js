/* =========================================================
   CAFÉ 46 SALES — Lógica de Control Semanal de Yapes
   Almacenamiento local automático (localStorage) + Respaldo JSON
   ========================================================= */

const STORAGE_KEY = "cafe46_sales_data_v1";

const DEFAULT_CLIENTS = [
  "Pablo Fac",
  "Manuel Gar",
  "Julio Zevallos",
  "Percy Zarate",
  "Elder Agu",
  "Pedro Paz",
  "Lorenzo Adri",
  "Jhan Gallardo",
  "Fernando Vie"
];

let state = loadState();
let currentFilter = "all";
let searchQuery = "";
let editingMovementId = null;
let acMatches = [];
let acIndex = -1;
let pendingImportData = null;
let toastTimer = null;

/* ================= UTILIDADES ================= */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        prevBalance: Number(parsed.prevBalance) || 0,
        movements: Array.isArray(parsed.movements) ? parsed.movements : [],
        clients: Array.isArray(parsed.clients) ? parsed.clients : [...DEFAULT_CLIENTS],
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    }
  } catch (err) {
    console.error("Error leyendo datos locales:", err);
  }
  return {
    prevBalance: 1411,
    movements: [],
    clients: [...DEFAULT_CLIENTS],
    history: []
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatSoles(value) {
  const num = Number(value) || 0;
  return (
    "S/ " +
    num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })
  );
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2800);
}

function getTotals() {
  let yapesTotal = 0;
  let yapesCount = 0;
  let retirosTotal = 0;
  let retirosCount = 0;

  for (const m of state.movements) {
    if (m.type === "yape") {
      yapesTotal += Number(m.amount) || 0;
      yapesCount++;
    } else {
      retirosTotal += Number(m.amount) || 0;
      retirosCount++;
    }
  }

  const currentTotal = state.prevBalance + yapesTotal - retirosTotal;
  return { yapesTotal, yapesCount, retirosTotal, retirosCount, currentTotal };
}

function addClientIfMissing(name) {
  const clean = name.trim();
  if (!clean) return;
  const exists = state.clients.some((c) => c.toLowerCase() === clean.toLowerCase());
  if (!exists) {
    state.clients.push(clean);
    state.clients.sort((a, b) => a.localeCompare(b, "es"));
  }
}

/* ================= RENDERIZADO PRINCIPAL ================= */
function renderAll() {
  renderSummaryCards();
  renderMovements();
  renderClientSummary();
  renderDirectory();
  renderHistory();
}

function renderSummaryCards() {
  const { yapesTotal, yapesCount, retirosTotal, retirosCount, currentTotal } = getTotals();

  document.getElementById("saldoAnteriorDisplay").textContent = formatSoles(state.prevBalance);
  document.getElementById("totalYapesDisplay").textContent = formatSoles(yapesTotal);
  document.getElementById("yapesCountBadge").textContent = `${yapesCount} ${yapesCount === 1 ? "yape" : "yapes"}`;
  document.getElementById("totalRetirosDisplay").textContent = formatSoles(retirosTotal);
  document.getElementById("retirosCountSub").textContent = `Dinero entregado / insumos (${retirosCount} ${retirosCount === 1 ? "retiro" : "retiros"})`;
  document.getElementById("saldoTotalDisplay").textContent = formatSoles(currentTotal);
}

function renderMovements() {
  const tbody = document.getElementById("movementsTableBody");
  const emptyEl = document.getElementById("movementsEmpty");

  const filtered = state.movements.filter((m) => {
    const matchesType = currentFilter === "all" || m.type === currentFilter;
    const matchesText =
      !searchQuery ||
      m.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesText;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  tbody.innerHTML = filtered
    .map((m) => {
      const isEditing = editingMovementId === m.id;
      const isYape = m.type === "yape";

      if (isEditing) {
        return `
          <tr>
            <td>${formatDateTime(m.date)}</td>
            <td>
              <span class="pill ${isYape ? "pill-sage" : "pill-terracotta"}">
                ${isYape ? "Yape" : "Retiro"}
              </span>
            </td>
            <td>
              <input type="text" id="editName_${m.id}" class="inline-edit-input" value="${escapeHtml(m.name)}" />
            </td>
            <td class="text-right">
              <input type="number" id="editAmount_${m.id}" class="inline-edit-input" step="0.01" min="0.01" value="${Number(m.amount).toFixed(2)}" style="max-width: 110px; text-align: right;" />
            </td>
            <td class="text-right">
              <button type="button" class="btn btn-primary" style="padding: 5px 10px; font-size: 0.78rem;" onclick="saveEditMovement('${m.id}')">Guardar</button>
              <button type="button" class="btn btn-ghost" style="padding: 5px 10px; font-size: 0.78rem;" onclick="cancelEditMovement()">Cancelar</button>
            </td>
          </tr>
        `;
      }

      return `
        <tr>
          <td>${formatDateTime(m.date)}</td>
          <td>
            <span class="pill ${isYape ? "pill-sage" : "pill-terracotta"}">
              ${isYape ? "Yape" : "Retiro"}
            </span>
          </td>
          <td><strong>${escapeHtml(m.name)}</strong></td>
          <td class="text-right ${isYape ? "text-sage" : "text-terracotta"}" style="font-weight: 800;">
            ${isYape ? "+" : "−"} ${formatSoles(m.amount)}
          </td>
          <td class="text-right">
            <button type="button" class="icon-btn" title="Editar" onclick="startEditMovement('${m.id}')">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button type="button" class="icon-btn danger" title="Eliminar" onclick="deleteMovement('${m.id}')">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderClientSummary() {
  const container = document.getElementById("clientSummaryList");
  const emptyEl = document.getElementById("clientSummaryEmpty");

  const yapes = state.movements.filter((m) => m.type === "yape");
  if (yapes.length === 0) {
    container.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  const grouped = {};
  let totalAll = 0;

  for (const y of yapes) {
    const key = y.name.trim();
    if (!grouped[key]) grouped[key] = { name: key, total: 0, count: 0 };
    grouped[key].total += Number(y.amount) || 0;
    grouped[key].count++;
    totalAll += Number(y.amount) || 0;
  }

  const list = Object.values(grouped).sort((a, b) => b.total - a.total);

  container.innerHTML = list
    .map((item) => {
      const pct = totalAll > 0 ? (item.total / totalAll) * 100 : 0;
      return `
        <div class="client-summary-row">
          <div class="client-summary-top">
            <div>
              <div class="client-summary-name">${escapeHtml(item.name)}</div>
              <div class="client-summary-meta">${item.count} ${item.count === 1 ? "yape" : "yapes"} • ${pct.toFixed(1)}% del total</div>
            </div>
            <div class="client-summary-amount">${formatSoles(item.total)}</div>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct.toFixed(1)}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderDirectory() {
  const grid = document.getElementById("clientsDirectoryGrid");
  if (state.clients.length === 0) {
    grid.innerHTML = `<div class="empty-state">No hay clientes guardados en el directorio.</div>`;
    return;
  }

  grid.innerHTML = state.clients
    .map(
      (name, idx) => `
      <div class="client-chip">
        <span class="client-chip-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <div class="client-chip-actions">
          <button type="button" class="icon-btn" title="Renombrar" onclick="renameClient(${idx})">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button type="button" class="icon-btn danger" title="Eliminar" onclick="deleteClient(${idx})">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </div>
    `
    )
    .join("");
}

function renderHistory() {
  const container = document.getElementById("historyList");
  const emptyEl = document.getElementById("historyEmpty");

  if (state.history.length === 0) {
    container.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  container.innerHTML = state.history
    .map(
      (h) => `
      <div class="history-card">
        <div class="history-card-head">
          <span class="history-date">Cierre del ${formatDateTime(h.closedAt)}</span>
          <button type="button" class="icon-btn danger" title="Eliminar registro" onclick="deleteHistoryItem('${h.id}')">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
        <div class="history-metrics">
          <div class="history-metric"><span>Saldo Anterior</span><strong>${formatSoles(h.prevBalance)}</strong></div>
          <div class="history-metric"><span>Yapes (${h.yapesCount})</span><strong class="text-sage">+ ${formatSoles(h.yapesTotal)}</strong></div>
          <div class="history-metric"><span>Retiros</span><strong class="text-terracotta">− ${formatSoles(h.retirosTotal)}</strong></div>
          <div class="history-metric"><span>Saldo Final</span><strong>${formatSoles(h.finalBalance)}</strong></div>
        </div>
      </div>
    `
    )
    .join("");
}

/* ================= ACCIONES DE MOVIMIENTOS Y DIRECTORIO ================= */
window.startEditMovement = function (id) {
  editingMovementId = id;
  renderMovements();
};

window.cancelEditMovement = function () {
  editingMovementId = null;
  renderMovements();
};

window.saveEditMovement = function (id) {
  const nameEl = document.getElementById(`editName_${id}`);
  const amtEl = document.getElementById(`editAmount_${id}`);
  const newName = nameEl.value.trim();
  const newAmount = parseFloat(amtEl.value);

  if (!newName || isNaN(newAmount) || newAmount <= 0) {
    showToast("Ingresa un nombre y monto válidos");
    return;
  }

  const item = state.movements.find((m) => m.id === id);
  if (item) {
    item.name = newName;
    item.amount = newAmount;
    if (item.type === "yape") addClientIfMissing(newName);
    saveState();
    editingMovementId = null;
    renderAll();
    showToast("Movimiento actualizado");
  }
};

window.deleteMovement = function (id) {
  if (!confirm("¿Eliminar este movimiento?")) return;
  state.movements = state.movements.filter((m) => m.id !== id);
  saveState();
  renderAll();
  showToast("Movimiento eliminado");
};

window.renameClient = function (index) {
  const current = state.clients[index];
  const updated = prompt("Nuevo nombre para el cliente:", current);
  if (updated && updated.trim()) {
    state.clients[index] = updated.trim();
    state.clients.sort((a, b) => a.localeCompare(b, "es"));
    saveState();
    renderDirectory();
    showToast("Cliente actualizado");
  }
};

window.deleteClient = function (index) {
  const name = state.clients[index];
  if (!confirm(`¿Quitar a "${name}" del directorio de autocompletado?`)) return;
  state.clients.splice(index, 1);
  saveState();
  renderDirectory();
  showToast("Cliente eliminado del directorio");
};

window.deleteHistoryItem = function (id) {
  if (!confirm("¿Eliminar este cierre del historial?")) return;
  state.history = state.history.filter((h) => h.id !== id);
  saveState();
  renderHistory();
  showToast("Registro de historial eliminado");
};

/* ================= AUTOCOMPLETADO POR TECLADO ================= */
const clientInput = document.getElementById("clientInput");
const amountInput = document.getElementById("amountInput");
const acList = document.getElementById("autocompleteList");

function updateAutocomplete() {
  const query = clientInput.value.trim().toLowerCase();
  if (!query) {
    closeAutocomplete();
    return;
  }

  acMatches = state.clients.filter((c) => c.toLowerCase().includes(query));
  if (acMatches.length === 0) {
    closeAutocomplete();
    return;
  }

  acIndex = 0;
  renderAutocomplete();
}

function renderAutocomplete() {
  acList.innerHTML = acMatches
    .map(
      (name, idx) => `
      <li class="autocomplete-item ${idx === acIndex ? "active" : ""}" data-index="${idx}" role="option">
        <span>${escapeHtml(name)}</span>
      </li>
    `
    )
    .join("");
  acList.classList.remove("hidden");
}

function closeAutocomplete() {
  acList.classList.add("hidden");
  acMatches = [];
  acIndex = -1;
}

function selectAutocomplete(index) {
  if (acMatches[index]) {
    clientInput.value = acMatches[index];
    closeAutocomplete();
    amountInput.focus();
  }
}

clientInput.addEventListener("input", updateAutocomplete);

clientInput.addEventListener("keydown", (e) => {
  if (acList.classList.contains("hidden")) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    acIndex = (acIndex + 1) % acMatches.length;
    renderAutocomplete();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    acIndex = (acIndex - 1 + acMatches.length) % acMatches.length;
    renderAutocomplete();
  } else if (e.key === "Tab" || e.key === "Enter") {
    if (acIndex >= 0 && acMatches[acIndex]) {
      e.preventDefault();
      selectAutocomplete(acIndex);
    }
  } else if (e.key === "Escape") {
    closeAutocomplete();
  }
});

acList.addEventListener("mousedown", (e) => {
  const item = e.target.closest(".autocomplete-item");
  if (item) {
    e.preventDefault();
    selectAutocomplete(Number(item.dataset.index));
  }
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".autocomplete-wrap")) {
    closeAutocomplete();
  }
});

/* ================= FORMULARIOS Y EVENTOS ================= */
document.getElementById("yapeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = clientInput.value.trim();
  const amount = parseFloat(amountInput.value);

  if (!name || isNaN(amount) || amount <= 0) {
    showToast("Completa el cliente y un monto válido");
    return;
  }

  state.movements.unshift({
    id: "mov_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    type: "yape",
    name,
    amount,
    date: new Date().toISOString()
  });

  addClientIfMissing(name);
  saveState();
  renderAll();

  clientInput.value = "";
  amountInput.value = "";
  closeAutocomplete();
  clientInput.focus();
  showToast(`Yape de ${name} (${formatSoles(amount)}) agregado`);
});

document.getElementById("addClientForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("newClientInput");
  const name = input.value.trim();
  if (!name) return;

  addClientIfMissing(name);
  saveState();
  renderDirectory();
  input.value = "";
  showToast(`"${name}" guardado en el directorio`);
});

/* Pestañas */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));

    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
  });
});

/* Filtros y búsqueda */
document.getElementById("searchMovements").addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderMovements();
});

document.querySelectorAll(".filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    currentFilter = pill.dataset.filter;
    renderMovements();
  });
});

/* ================= MODALES ================= */
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.add("hidden"));
  pendingImportData = null;
  document.getElementById("importPreviewBox").classList.add("hidden");
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", closeAllModals);
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeAllModals();
  });
});

/* Editar Saldo Anterior */
document.getElementById("btnEditPrevBalance").addEventListener("click", () => {
  document.getElementById("prevBalanceInput").value = state.prevBalance.toFixed(2);
  openModal("modalPrevBalance");
});

document.getElementById("prevBalanceForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const val = parseFloat(document.getElementById("prevBalanceInput").value);
  if (isNaN(val)) return;
  state.prevBalance = val;
  saveState();
  renderAll();
  closeAllModals();
  showToast("Saldo anterior actualizado");
});

/* Registrar Retiro */
document.getElementById("btnAddWithdrawal").addEventListener("click", () => {
  document.getElementById("withdrawalConceptInput").value = "";
  document.getElementById("withdrawalAmountInput").value = "";
  openModal("modalWithdrawal");
});

document.getElementById("withdrawalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const concept = document.getElementById("withdrawalConceptInput").value.trim();
  const amount = parseFloat(document.getElementById("withdrawalAmountInput").value);
  if (!concept || isNaN(amount) || amount <= 0) return;

  state.movements.unshift({
    id: "ret_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    type: "retiro",
    name: concept,
    amount,
    date: new Date().toISOString()
  });

  saveState();
  renderAll();
  closeAllModals();
  showToast(`Retiro de ${formatSoles(amount)} registrado`);
});

/* Cerrar Semana */
const extraWithdrawalInput = document.getElementById("extraWithdrawalInput");

function updateCloseWeekPreview() {
  const { yapesTotal, retirosTotal, currentTotal } = getTotals();
  const extra = Math.max(0, parseFloat(extraWithdrawalInput.value) || 0);
  const finalBalance = currentTotal - extra;

  document.getElementById("cwPrev").textContent = formatSoles(state.prevBalance);
  document.getElementById("cwYapes").textContent = formatSoles(yapesTotal);
  document.getElementById("cwRetiros").textContent = formatSoles(retirosTotal);
  document.getElementById("cwCurrent").textContent = formatSoles(currentTotal);
  document.getElementById("cwNewPrev").textContent = formatSoles(finalBalance);
}

document.getElementById("btnCloseWeek").addEventListener("click", () => {
  extraWithdrawalInput.value = "0";
  updateCloseWeekPreview();
  openModal("modalCloseWeek");
});

extraWithdrawalInput.addEventListener("input", updateCloseWeekPreview);

document.getElementById("closeWeekForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const { yapesTotal, yapesCount, retirosTotal, currentTotal } = getTotals();
  const extra = Math.max(0, parseFloat(extraWithdrawalInput.value) || 0);
  const finalBalance = currentTotal - extra;

  state.history.unshift({
    id: "hist_" + Date.now(),
    closedAt: new Date().toISOString(),
    prevBalance: state.prevBalance,
    yapesTotal,
    yapesCount,
    retirosTotal: retirosTotal + extra,
    finalBalance
  });

  state.prevBalance = finalBalance;
  state.movements = [];
  saveState();
  renderAll();
  closeAllModals();
  showToast("Semana cerrada y archivada en el historial");
});

/* ================= WHATSAPP Y CSV ================= */
document.getElementById("btnWhatsapp").addEventListener("click", async () => {
  const { yapesTotal, yapesCount, retirosTotal, currentTotal } = getTotals();

  const grouped = {};
  for (const m of state.movements) {
    if (m.type === "yape") {
      grouped[m.name] = (grouped[m.name] || 0) + Number(m.amount);
    }
  }

  const clientLines = Object.entries(grouped)
    .sort((a, b) => b[1] - a[1])
    .map(([name, total]) => `• ${name}: ${formatSoles(total)}`)
    .join("\n");

  const text = [
    "☕ *CAFÉ 46 SALES - Resumen Semanal*",
    `📅 Fecha: ${new Date().toLocaleDateString("es-PE")}`,
    "",
    `💰 Saldo Anterior: ${formatSoles(state.prevBalance)}`,
    `✅ Total Yapes (${yapesCount}): + ${formatSoles(yapesTotal)}`,
    `🔻 Retiros / Entregas: − ${formatSoles(retirosTotal)}`,
    `🏆 *SALDO TOTAL ACTUAL: ${formatSoles(currentTotal)}*`,
    clientLines ? `\n👥 *Detalle por Cliente:*\n${clientLines}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(text);
    showToast("Resumen copiado para WhatsApp");
  } catch {
    prompt("Copia el resumen manualmente:", text);
  }
});

document.getElementById("btnCsv").addEventListener("click", () => {
  const headers = ["Fecha", "Tipo", "Cliente / Concepto", "Monto (S/)"];
  const rows = state.movements.map((m) => [
    formatDateTime(m.date),
    m.type === "yape" ? "Yape" : "Retiro",
    `"${String(m.name).replace(/"/g, '""')}"`,
    (m.type === "yape" ? m.amount : -m.amount).toFixed(2)
  ]);

  const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cafe46_yapes_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Archivo CSV descargado");
});

/* ================= RESPALDO (.JSON) ================= */
document.getElementById("btnBackup").addEventListener("click", () => {
  openModal("modalBackup");
});

document.getElementById("btnExportJson").addEventListener("click", () => {
  const payload = {
    app: "CAFE_46_SALES",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cafe46_respaldo_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Respaldo .json descargado");
});

const importInput = document.getElementById("importJsonFile");

document.getElementById("btnSelectJson").addEventListener("click", () => {
  importInput.value = "";
  importInput.click();
});

importInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const data = parsed.data ? parsed.data : parsed;

      if (
        typeof data.prevBalance !== "number" ||
        !Array.isArray(data.movements) ||
        !Array.isArray(data.clients) ||
        !Array.isArray(data.history)
      ) {
        throw new Error("Estructura inválida");
      }

      pendingImportData = data;
      document.getElementById("importPreviewDetails").innerHTML = `
        <li>Saldo anterior: <strong>${formatSoles(data.prevBalance)}</strong></li>
        <li>Movimientos de la semana: <strong>${data.movements.length}</strong></li>
        <li>Clientes en directorio: <strong>${data.clients.length}</strong></li>
        <li>Semanas en historial: <strong>${data.history.length}</strong></li>
      `;
      document.getElementById("importPreviewBox").classList.remove("hidden");
    } catch {
      pendingImportData = null;
      showToast("El archivo no es un respaldo válido de Café 46");
    }
  };
  reader.readAsText(file);
});

document.getElementById("btnCancelImport").addEventListener("click", () => {
  pendingImportData = null;
  document.getElementById("importPreviewBox").classList.add("hidden");
});

document.getElementById("btnConfirmImport").addEventListener("click", () => {
  if (!pendingImportData) return;
  state = {
    prevBalance: Number(pendingImportData.prevBalance) || 0,
    movements: pendingImportData.movements,
    clients: pendingImportData.clients,
    history: pendingImportData.history
  };
  saveState();
  renderAll();
  closeAllModals();
  showToast("Datos restaurados correctamente");
});

/* ================= INICIO ================= */
renderAll();