"use strict";

/* =========================================================
   Yapilandirma & Sabitler
   ========================================================= */
const KATEGORI_ETIKET = {
  yemek: "Yemek",
  kahve_tatli: "Kahve & Tatlı"
};

const FIYAT_ETIKET = {
  1: "₺",
  2: "₺₺",
  3: "₺₺₺"
};

const DURUM_ETIKET = {
  yakinda: "Yakında",
  yayinda: "Yayında",
  gizli: "Gizli"
};

const FALLBACK_ETIKETLER = [
  { id: 1, slug: "wifi", ad: "Wi-Fi" },
  { id: 2, slug: "priz", ad: "Priz erişimi" },
  { id: 3, slug: "sessiz", ad: "Sessiz ortam" },
  { id: 4, slug: "ferah", ad: "Ferah" },
  { id: 5, slug: "sigarasiz", ad: "Sigarasız kapalı alan" },
  { id: 6, slug: "grup", ad: "Grup çalışmasına uygun" },
  { id: 7, slug: "dis_mekan", ad: "Dış mekan" }
];

let db = null;
let currentProfile = null;
let nameMap = new Map();

const state = {
  etiketler: [...FALLBACK_ETIKETLER],
  mekanlar: [],
  yorumlar: [],
  yorum_oylari: [],
  favoriler: [],
  sikayetler: []
};

let activeTab = "rehber";
let activeVenueId = null;
let editingReviewId = null;
let pendingReviewPayload = null;
let reportingReviewId = null;
let toastTimer = null;

const filters = {
  search: "",
  kategori: "hepsi",
  fiyat: "hepsi",
  favOnly: false,
  etiketler: new Set()
};

/* =========================================================
   Yardimci Fonksiyonlar
   ========================================================= */
function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function normalizeText(text) {
  return String(text || "").trim().toLocaleLowerCase("tr-TR");
}

function getCurrentUser() {
  return currentProfile;
}

function isAdmin() {
  return Boolean(currentProfile && currentProfile.rol === "admin");
}

function getUserName(userId) {
  if (currentProfile && currentProfile.id === userId) return currentProfile.kullanici_adi;
  return nameMap.get(userId) || "Üye";
}

function getTagLabel(slug) {
  return state.etiketler.find((t) => t.slug === slug)?.ad || slug;
}

function isFavorite(mekanId) {
  if (!currentProfile) return false;
  return state.favoriler.some(
    (f) => f.kullanici_id === currentProfile.id && f.mekan_id === mekanId
  );
}

function getVoteStats(yorumId) {
  let likes = 0;
  let dislikes = 0;
  let myVote = 0;

  for (const v of state.yorum_oylari) {
    if (v.yorum_id !== yorumId) continue;
    if (v.oy === 1) likes += 1;
    if (v.oy === -1) dislikes += 1;
    if (currentProfile && v.kullanici_id === currentProfile.id) myVote = v.oy;
  }
  return { likes, dislikes, myVote };
}

function getCommunityAvg(mekanId) {
  const rows = state.yorumlar.filter(
    (y) => y.mekan_id === mekanId && y.onay_durumu !== "reddedildi"
  );
  if (rows.length === 0) return null;
  const sum = rows.reduce(
    (acc, r) => ({
      lezzet: acc.lezzet + r.lezzet,
      ortam: acc.ortam + r.ortam,
      ders: acc.ders + r.ders_calisma
    }),
    { lezzet: 0, ortam: 0, ders: 0 }
  );
  return {
    count: rows.length,
    lezzet: +(sum.lezzet / rows.length).toFixed(1),
    ortam: +(sum.ortam / rows.length).toFixed(1),
    ders: +(sum.ders / rows.length).toFixed(1)
  };
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
}

async function withBusy(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } finally {
    if (btn) btn.disabled = false;
  }
}

function translateAuthError(error) {
  const msg = String(error?.message || "").toLowerCase();
  if (msg.includes("invalid login credentials")) return "E-posta veya şifre hatalı.";
  if (msg.includes("email not confirmed")) return "Giriş yapmadan önce e-postanı doğrulamalısın.";
  if (msg.includes("already registered")) return "Bu e-posta adresiyle zaten kayıtlı bir hesap var.";
  if (msg.includes("password should be")) return "Şifre en az 6 karakter olmalı.";
  return error?.message || "Beklenmeyen bir hata oluştu.";
}

/* =========================================================
   Veri Cekme (Supabase)
   ========================================================= */
async function loadProfile(userId) {
  if (!userId) {
    currentProfile = null;
    return;
  }
  const { data, error } = await db
    .from("profiller")
    .select("id, email, kullanici_adi, rol")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Profil okunamadi:", error);
    currentProfile = null;
    return;
  }
  currentProfile = data;
}

async function loadAllData() {
  if (!db) return;

  const [tagRes, venueRes, vtRes, revRes, voteRes] = await Promise.all([
    db.from("etiketler").select("id, slug, ad").order("id"),
    db.from("mekanlar").select("*").order("olusturulma_tarihi", { ascending: false }),
    db.from("mekan_etiketleri").select("mekan_id, etiket_id"),
    db.from("yorumlar").select("*").order("olusturulma_tarihi", { ascending: false }),
    db.from("yorum_oylari").select("yorum_id, kullanici_id, oy")
  ]);

  if (tagRes.error || venueRes.error || vtRes.error || revRes.error || voteRes.error) {
    const firstErr = tagRes.error || venueRes.error || vtRes.error || revRes.error || voteRes.error;
    console.error("Veri yukleme hatasi:", firstErr);
    showToast("Veriler alınırken bir hata oluştu.");
    return;
  }

  state.etiketler = tagRes.data?.length ? tagRes.data : [...FALLBACK_ETIKETLER];
  const tagById = new Map(state.etiketler.map((t) => [t.id, t.slug]));
  const tagsByVenue = new Map();

  for (const row of vtRes.data || []) {
    const slug = tagById.get(row.etiket_id);
    if (!slug) continue;
    if (!tagsByVenue.has(row.mekan_id)) tagsByVenue.set(row.mekan_id, []);
    tagsByVenue.get(row.mekan_id).push(slug);
  }

  state.mekanlar = (venueRes.data || []).map((m) => ({
    ...m,
    etiketler: tagsByVenue.get(m.id) || []
  }));
  state.yorumlar = revRes.data || [];
  state.yorum_oylari = voteRes.data || [];

  if (currentProfile) {
    const favRes = await db
      .from("favoriler")
      .select("kullanici_id, mekan_id")
      .eq("kullanici_id", currentProfile.id);
    state.favoriler = favRes.error ? [] : favRes.data || [];
  } else {
    state.favoriler = [];
  }

  if (isAdmin()) {
    const repRes = await db
      .from("sikayetler")
      .select("*")
      .order("olusturulma_tarihi", { ascending: false });
    state.sikayetler = repRes.error ? [] : repRes.data || [];
  } else {
    state.sikayetler = [];
  }

  // Gorunen adlari e-posta sizdirmadan RPC uzerinden topla
  const ids = new Set();
  for (const m of state.mekanlar) if (m.ekleyen_id) ids.add(m.ekleyen_id);
  for (const y of state.yorumlar) if (y.kullanici_id) ids.add(y.kullanici_id);
  for (const s of state.sikayetler) if (s.sikayet_eden_id) ids.add(s.sikayet_eden_id);

  nameMap = new Map();
  if (ids.size > 0) {
    const namesRes = await db.rpc("kullanici_adlari_getir", { p_ids: Array.from(ids) });
    if (!namesRes.error && namesRes.data) {
      for (const row of namesRes.data) {
        nameMap.set(row.id, row.kullanici_adi);
      }
    }
  }
}

async function syncAndRender() {
  const { data } = await db.auth.getSession();
  const userId = data?.session?.user?.id || null;
  await loadProfile(userId);
  await loadAllData();
  render();
}

/* =========================================================
   Modallar
   ========================================================= */
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  if (id === "venueModal") {
    activeVenueId = null;
    editingReviewId = null;
  }
  if (id === "dupReviewModal") {
    pendingReviewPayload = null;
  }
  if (id === "reportModal") {
    reportingReviewId = null;
    document.getElementById("reportForm").reset();
    document.getElementById("reportError").classList.add("hidden");
  }
}

function switchAuthMode(mode) {
  document.querySelectorAll(".auth-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.authMode === mode);
  });
  document.getElementById("loginForm").classList.toggle("hidden", mode !== "login");
  document.getElementById("registerForm").classList.toggle("hidden", mode !== "register");
  document.getElementById("authModalTitle").textContent =
    mode === "login" ? "Hesabına Giriş Yap" : "Hesap Oluştur";
  document.getElementById("loginError").classList.add("hidden");
  document.getElementById("regError").classList.add("hidden");
}

/* =========================================================
   Render Fonksiyonlari
   ========================================================= */
function renderHeader() {
  const area = document.getElementById("authArea");
  const user = getCurrentUser();
  document.getElementById("adminTabBtn").classList.toggle("hidden", !isAdmin());

  if (!user) {
    area.innerHTML = `
      <span class="guest-banner">Misafir modundasınız — Öneri, yorum ve puan için giriş yapın</span>
      <button type="button" class="btn btn-primary btn-sm" id="openAuthBtn">Giriş Yap / Kayıt Ol</button>
    `;
    document.getElementById("openAuthBtn").addEventListener("click", () => {
      switchAuthMode("login");
      openModal("authModal");
    });
  } else {
    area.innerHTML = `
      <span class="user-pill">
        <span>${escapeHtml(user.kullanici_adi)}</span>
        ${user.rol === "admin" ? '<span class="role-badge">Admin</span>' : ""}
      </span>
      <button type="button" class="btn btn-secondary btn-sm" id="logoutBtn">Çıkış</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", async () => {
      await db.auth.signOut();
      currentProfile = null;
      filters.favOnly = false;
      activeTab = "rehber";
      await loadAllData();
      showToast("Çıkış yapıldı.");
      render();
    });
  }
}

function renderTabs() {
  if (activeTab === "admin" && !isAdmin()) activeTab = "rehber";
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === activeTab);
  });
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById(`view-${activeTab}`).classList.remove("hidden");
}

function renderTagFilters() {
  const wrap = document.getElementById("tagFilterWrap");
  wrap.innerHTML = state.etiketler
    .map((t) => {
      const active = filters.etiketler.has(t.slug) ? "active" : "";
      return `<button type="button" class="chip tag-chip ${active}" data-tag="${escapeHtml(t.slug)}">${escapeHtml(t.ad)}</button>`;
    })
    .join("");
}

function renderSuggestTagCheckboxes() {
  const wrap = document.getElementById("sugTagsWrap");
  const prevChecked = new Set(
    Array.from(wrap.querySelectorAll('input[name="sugTags"]:checked')).map((i) => i.value)
  );
  wrap.innerHTML = state.etiketler
    .map(
      (t) => `
        <label class="checkbox-card">
          <input type="checkbox" name="sugTags" value="${escapeHtml(t.slug)}" ${prevChecked.has(t.slug) ? "checked" : ""} />
          <span>${escapeHtml(t.ad)}</span>
        </label>
      `
    )
    .join("");
}

function scoreBarHtml(label, value, extraClass = "") {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return `
    <div class="score-row">
      <span>${escapeHtml(label)}</span>
      <div class="score-track">
        <div class="score-fill ${extraClass}" style="width: ${pct}%"></div>
      </div>
      <strong>${value}</strong>
    </div>
  `;
}

function venueMatchesFilters(m) {
  if (filters.kategori !== "hepsi" && m.kategori !== filters.kategori) return false;
  if (filters.fiyat !== "hepsi" && String(m.fiyat_bandi) !== filters.fiyat) return false;
  if (filters.favOnly && !isFavorite(m.id)) return false;

  if (filters.search) {
    const q = normalizeText(filters.search);
    const haystack = normalizeText(`${m.ad} ${m.konum_notu}`);
    if (!haystack.includes(q)) return false;
  }

  for (const tag of filters.etiketler) {
    if (!m.etiketler.includes(tag)) return false;
  }
  return true;
}

function renderVenueCard(m) {
  const fav = isFavorite(m.id);
  const user = getCurrentUser();
  const visibleReviewsCount = state.yorumlar.filter(
    (y) =>
      y.mekan_id === m.id &&
      (y.onay_durumu === "onayli" || (user && y.kullanici_id === user.id) || isAdmin())
  ).length;

  let scoresBlock = "";
  if (m.durum === "yayinda" && m.editor_lezzet != null) {
    scoresBlock = `
      <div class="score-list">
        ${scoreBarHtml("Lezzet", m.editor_lezzet)}
        ${scoreBarHtml("Ortam", m.editor_ortam, "ortam")}
        ${scoreBarHtml("Ders", m.editor_ders, "ders")}
      </div>
    `;
  } else {
    const avg = getCommunityAvg(m.id);
    if (avg) {
      scoresBlock = `
        <p class="small muted">Henüz editör puanı yok · Üye ön puan ort. (${avg.count} kişi):</p>
        <div class="score-list">
          ${scoreBarHtml("Lezzet", avg.lezzet)}
          ${scoreBarHtml("Ortam", avg.ortam, "ortam")}
          ${scoreBarHtml("Ders", avg.ders, "ders")}
        </div>
      `;
    } else {
      scoresBlock = `<p class="small muted">Henüz puan verilmedi.</p>`;
    }
  }

  const tagsHtml = m.etiketler
    .slice(0, 4)
    .map((slug) => `<span class="tag-mini">${escapeHtml(getTagLabel(slug))}</span>`)
    .join("");

  return `
    <article class="venue-card" data-open-venue="${escapeHtml(m.id)}">
      <div class="card-top">
        <div class="card-badges">
          <span class="badge badge-cat">${escapeHtml(KATEGORI_ETIKET[m.kategori])}</span>
          <span class="badge">${escapeHtml(FIYAT_ETIKET[m.fiyat_bandi])}</span>
          ${m.durum === "yakinda" ? '<span class="badge badge-upcoming">Yakında</span>' : ""}
        </div>
        <button
          type="button"
          class="fav-btn ${fav ? "is-fav" : ""}"
          data-fav-toggle="${escapeHtml(m.id)}"
          title="${fav ? "Favorilerden çıkar" : "Favorilere ekle"}"
          aria-label="Favori durumu"
        >${fav ? "♥" : "♡"}</button>
      </div>

      <div>
        <h3>${escapeHtml(m.ad)}</h3>
        <p class="venue-loc">${escapeHtml(m.konum_notu || "Seyrek")}</p>
      </div>

      ${scoresBlock}

      <div class="tag-mini-list">${tagsHtml}</div>

      <div class="card-footer">
        <span>${visibleReviewsCount} yorum</span>
        <span>Detay &amp; Yorumlar →</span>
      </div>
    </article>
  `;
}

function renderRehber() {
  renderTagFilters();
  document.getElementById("favOnlyBtn").classList.toggle("active", filters.favOnly);

  const published = state.mekanlar.filter((m) => m.durum === "yayinda" && venueMatchesFilters(m));
  const upcoming = state.mekanlar.filter((m) => m.durum === "yakinda" && venueMatchesFilters(m));

  document.getElementById("publishedCount").textContent = String(published.length);
  document.getElementById("upcomingCount").textContent = String(upcoming.length);

  document.getElementById("publishedGrid").innerHTML = published.length
    ? published.map(renderVenueCard).join("")
    : `<div class="empty-state">Filtrelere uyan yayındaki mekan bulunamadı.</div>`;

  document.getElementById("upcomingGrid").innerHTML = upcoming.length
    ? upcoming.map(renderVenueCard).join("")
    : `<div class="empty-state">Bu filtrede yakında incelenecek mekan yok.</div>`;
}

function renderSuggestView() {
  renderSuggestTagCheckboxes();
  const loggedIn = Boolean(getCurrentUser());
  document.getElementById("suggestGuestGate").classList.toggle("hidden", loggedIn);
  document.getElementById("suggestForm").classList.toggle("hidden", !loggedIn);
}

function renderVenueModal(mekanId) {
  const m = state.mekanlar.find((x) => x.id === mekanId);
  if (!m) return;

  const user = getCurrentUser();
  const fav = isFavorite(m.id);
  const avg = getCommunityAvg(m.id);

  const visibleReviews = state.yorumlar.filter(
    (y) =>
      y.mekan_id === m.id &&
      (y.onay_durumu === "onayli" || (user && y.kullanici_id === user.id) || isAdmin())
  );

  const existingMyReview = user
    ? state.yorumlar.find((y) => y.mekan_id === m.id && y.kullanici_id === user.id)
    : null;
  const editingObj = editingReviewId
    ? state.yorumlar.find((y) => y.id === editingReviewId)
    : null;

  const tagsHtml = state.etiketler
    .map((t) => {
      const has = m.etiketler.includes(t.slug);
      return `<span class="tag-mini">${has ? "✓ " : "— "}${escapeHtml(t.ad)}</span>`;
    })
    .join("");

  const reviewsHtml = visibleReviews.length
    ? visibleReviews
        .map((y) => {
          const stats = getVoteStats(y.id);
          const canManage = isAdmin() || (user && y.kullanici_id === user.id);
          const isMine = user && y.kullanici_id === user.id;
          return `
            <div class="review-card">
              <div class="review-head">
                <strong>${escapeHtml(getUserName(y.kullanici_id))}${isMine ? " (Sen)" : ""}</strong>
                <div>
                  ${y.onay_durumu === "beklemede" ? '<span class="badge badge-pending">Onay bekliyor</span>' : ""}
                  ${y.onay_durumu === "reddedildi" ? '<span class="badge badge-upcoming">Reddedildi</span>' : ""}
                  <span class="muted small">${escapeHtml(String(y.olusturulma_tarihi).slice(0, 10))}${y.guncellenme_tarihi ? " · güncellendi" : ""}</span>
                </div>
              </div>
              <div class="review-scores">
                Lezzet: <strong>${y.lezzet}/5</strong> · Ortam: <strong>${y.ortam}/5</strong> · Ders: <strong>${y.ders_calisma}/5</strong>
              </div>
              <p>${y.metin ? escapeHtml(y.metin) : '<span class="muted small">Yalnızca puan verildi.</span>'}</p>
              <div class="review-actions">
                <button type="button" class="vote-btn ${stats.myVote === 1 ? "active-like" : ""}" data-vote="1" data-review-id="${escapeHtml(y.id)}">
                  👍 ${stats.likes}
                </button>
                <button type="button" class="vote-btn ${stats.myVote === -1 ? "active-dislike" : ""}" data-vote="-1" data-review-id="${escapeHtml(y.id)}">
                  👎 ${stats.dislikes}
                </button>
                ${isMine ? `<button type="button" class="btn btn-secondary btn-sm" data-edit-review="${escapeHtml(y.id)}">Düzenle</button>` : ""}
                ${user && !isMine ? `<button type="button" class="btn btn-secondary btn-sm" data-report-review="${escapeHtml(y.id)}">Şikayet Et</button>` : ""}
                ${canManage ? `<button type="button" class="btn btn-danger btn-sm" data-delete-review="${escapeHtml(y.id)}">Sil</button>` : ""}
              </div>
            </div>
          `;
        })
        .join("")
    : `<p class="muted small">Henüz onaylı yorum yok.</p>`;

  let formHtml = "";
  if (!user) {
    formHtml = `
      <div class="gate-box">
        <p><strong>Yorum yapmak ve puan vermek için giriş yapmalısın.</strong></p>
        <button type="button" class="btn btn-primary btn-sm" id="modalLoginBtn">Giriş Yap / Kayıt Ol</button>
      </div>
    `;
  } else {
    const defLezzet = editingObj ? editingObj.lezzet : 4;
    const defOrtam = editingObj ? editingObj.ortam : 4;
    const defDers = editingObj ? editingObj.ders_calisma : 3;
    const defMetin = editingObj ? editingObj.metin || "" : "";

    formHtml = `
      <form id="reviewForm" class="stack-form">
        ${
          editingObj
            ? `<div class="edit-banner">
                 <span>Mevcut yorumunu güncelliyorsun (beğeniler korunur).</span>
                 <button type="button" class="btn btn-secondary btn-sm" id="cancelEditBtn">İptal</button>
               </div>`
            : existingMyReview
              ? `<p class="muted small">Bu mekana zaten yorumun var. Yeni bir yorum gönderirsen onay uyarısı çıkacaktır.</p>`
              : ""
        }
        <div class="score-inputs-grid">
          <div class="field">
            <label for="revLezzet">Lezzet: <output id="revLezzetOut" class="score-val">${defLezzet}</output>/5</label>
            <input type="range" id="revLezzet" min="1" max="5" step="1" value="${defLezzet}" />
          </div>
          <div class="field">
            <label for="revOrtam">Ortam: <output id="revOrtamOut" class="score-val">${defOrtam}</output>/5</label>
            <input type="range" id="revOrtam" min="1" max="5" step="1" value="${defOrtam}" />
          </div>
          <div class="field">
            <label for="revDers">Ders: <output id="revDersOut" class="score-val">${defDers}</output>/5</label>
            <input type="range" id="revDers" min="1" max="5" step="1" value="${defDers}" />
          </div>
        </div>
        <div class="field">
          <label for="revText">Yorumun</label>
          <textarea id="revText" class="textarea" rows="3" maxlength="500" placeholder="Deneyimini kısa ve net yaz...">${escapeHtml(defMetin)}</textarea>
        </div>
        <button type="submit" class="btn btn-primary">
          ${editingObj ? "Yorumu Güncelle" : "Yorumu Gönder"}
        </button>
      </form>
    `;
  }

  document.getElementById("modalContent").innerHTML = `
    <div class="detail-head">
      <div>
        <div class="card-badges" style="margin-bottom: 0.4rem;">
          <span class="badge badge-cat">${escapeHtml(KATEGORI_ETIKET[m.kategori])}</span>
          <span class="badge">${escapeHtml(FIYAT_ETIKET[m.fiyat_bandi])}</span>
          <span class="badge ${m.durum === "yakinda" ? "badge-upcoming" : ""}">${escapeHtml(DURUM_ETIKET[m.durum])}</span>
        </div>
        <h2 id="venueModalTitle">${escapeHtml(m.ad)}</h2>
        <p class="venue-loc">${escapeHtml(m.konum_notu || "Seyrek")} · Ekleyen: ${escapeHtml(getUserName(m.ekleyen_id))}</p>
      </div>
      <button type="button" class="fav-btn ${fav ? "is-fav" : ""}" data-fav-toggle="${escapeHtml(m.id)}" title="Favori">
        ${fav ? "♥" : "♡"}
      </button>
    </div>

    ${
      m.durum === "yayinda" && m.editor_lezzet != null
        ? `<div class="score-list">
             ${scoreBarHtml("Lezzet", m.editor_lezzet)}
             ${scoreBarHtml("Ortam", m.editor_ortam, "ortam")}
             ${scoreBarHtml("Ders", m.editor_ders, "ders")}
           </div>`
        : avg
          ? `<p class="small muted" style="margin-bottom:0.4rem;">Editör incelemesi bekleniyor · Üye ön puan ortalaması (${avg.count} kişi):</p>
             <div class="score-list">
               ${scoreBarHtml("Lezzet", avg.lezzet)}
               ${scoreBarHtml("Ortam", avg.ortam, "ortam")}
               ${scoreBarHtml("Ders", avg.ders, "ders")}
             </div>`
          : `<p class="muted small">Henüz editör puanı girilmedi.</p>`
    }

    ${m.editor_notu ? `<div class="editor-note-box"><strong>Editör Notu:</strong> ${escapeHtml(m.editor_notu)}</div>` : ""}

    <div class="tag-mini-list" style="margin: 0.9rem 0 1.25rem;">${tagsHtml}</div>

    <h3 style="margin-bottom: 0.65rem;">Kullanıcı Yorumları (${visibleReviews.length})</h3>
    ${reviewsHtml}

    <h3 style="margin: 1.2rem 0 0.6rem;">${editingObj ? "Yorumu Güncelle" : "Yorum &amp; Puan Ekle"}</h3>
    ${formHtml}
  `;

  document.getElementById("modalLoginBtn")?.addEventListener("click", () => {
    switchAuthMode("login");
    openModal("authModal");
  });

  document.getElementById("cancelEditBtn")?.addEventListener("click", () => {
    editingReviewId = null;
    renderVenueModal(m.id);
  });

  bindRangeOutputs([
    ["revLezzet", "revLezzetOut"],
    ["revOrtam", "revOrtamOut"],
    ["revDers", "revDersOut"]
  ]);
}

function renderAdminView() {
  if (!isAdmin()) return;

  const pendingReviews = state.yorumlar.filter((y) => y.onay_durumu === "beklemede");
  const openReports = state.sikayetler.filter((s) => s.durum === "beklemede");
  const publishedCount = state.mekanlar.filter((m) => m.durum === "yayinda").length;
  const upcomingCount = state.mekanlar.filter((m) => m.durum === "yakinda").length;

  document.getElementById("adminStats").innerHTML = `
    <div class="stat-card"><div class="stat-num">${publishedCount}</div><div class="small muted">Yayında</div></div>
    <div class="stat-card"><div class="stat-num">${upcomingCount}</div><div class="small muted">Yakında</div></div>
    <div class="stat-card"><div class="stat-num">${pendingReviews.length}</div><div class="small muted">Bekleyen Yorum</div></div>
    <div class="stat-card"><div class="stat-num">${openReports.length}</div><div class="small muted">Açık Şikayet</div></div>
  `;

  document.getElementById("adminPendingReviews").innerHTML = pendingReviews.length
    ? pendingReviews
        .map((y) => {
          const mekan = state.mekanlar.find((m) => m.id === y.mekan_id);
          return `
            <div class="admin-item">
              <div class="review-head">
                <strong>${escapeHtml(mekan?.ad || "Mekan")} — ${escapeHtml(getUserName(y.kullanici_id))}</strong>
                <span class="small muted">L:${y.lezzet} O:${y.ortam} D:${y.ders_calisma}</span>
              </div>
              <p>${y.metin ? escapeHtml(y.metin) : "<em>(Yalnızca puan verildi)</em>"}</p>
              <div class="btn-row">
                <button type="button" class="btn btn-sage btn-sm" data-admin-approve="${escapeHtml(y.id)}">Onayla</button>
                <button type="button" class="btn btn-secondary btn-sm" data-admin-reject="${escapeHtml(y.id)}">Reddet</button>
                <button type="button" class="btn btn-danger btn-sm" data-admin-delete-review="${escapeHtml(y.id)}">Sil</button>
              </div>
            </div>
          `;
        })
        .join("")
    : `<div class="empty-state">Onay bekleyen yorum yok.</div>`;

  document.getElementById("adminReportsList").innerHTML = state.sikayetler.length
    ? state.sikayetler
        .map((s) => {
          const rev = state.yorumlar.find((y) => y.id === s.yorum_id);
          return `
            <div class="admin-item">
              <div class="review-head">
                <strong>Şikayet eden: ${escapeHtml(getUserName(s.sikayet_eden_id))}</strong>
                <span class="badge">${escapeHtml(s.durum)}</span>
              </div>
              <p><strong>Neden:</strong> ${escapeHtml(s.neden)}</p>
              <p class="small muted">İlgili yorum: ${rev ? escapeHtml(rev.metin || "(sadece puan)") : "Silinmiş"}</p>
              ${
                s.durum === "beklemede"
                  ? `<div class="btn-row">
                       <button type="button" class="btn btn-sage btn-sm" data-report-status="incelendi" data-report-id="${escapeHtml(s.id)}">İncelendi olarak işaretle</button>
                       <button type="button" class="btn btn-secondary btn-sm" data-report-status="reddedildi" data-report-id="${escapeHtml(s.id)}">Reddet</button>
                       ${rev ? `<button type="button" class="btn btn-danger btn-sm" data-admin-delete-review="${escapeHtml(rev.id)}">Yorumu Sil</button>` : ""}
                     </div>`
                  : ""
              }
            </div>
          `;
        })
        .join("")
    : `<div class="empty-state">Şikayet bulunmuyor.</div>`;

  document.getElementById("adminVenuesList").innerHTML = state.mekanlar
    .map(
      (m) => `
        <details class="admin-item">
          <summary>
            <span>${escapeHtml(m.ad)} <span class="small muted">(${escapeHtml(KATEGORI_ETIKET[m.kategori])})</span></span>
            <span class="badge ${m.durum === "yakinda" ? "badge-upcoming" : ""}">${escapeHtml(DURUM_ETIKET[m.durum])}</span>
          </summary>
          <form class="stack-form" style="margin-top:0.6rem;" data-venue-edit="${escapeHtml(m.id)}">
            <div class="form-grid-2">
              <label class="field">Durum
                <select name="durum" class="select" style="width:100%;">
                  <option value="yakinda" ${m.durum === "yakinda" ? "selected" : ""}>Yakında</option>
                  <option value="yayinda" ${m.durum === "yayinda" ? "selected" : ""}>Yayında</option>
                  <option value="gizli" ${m.durum === "gizli" ? "selected" : ""}>Gizli (Kaldır)</option>
                </select>
              </label>
              <label class="field">Fiyat Bandı
                <select name="fiyat_bandi" class="select" style="width:100%;">
                  <option value="1" ${m.fiyat_bandi === 1 ? "selected" : ""}>₺</option>
                  <option value="2" ${m.fiyat_bandi === 2 ? "selected" : ""}>₺₺</option>
                  <option value="3" ${m.fiyat_bandi === 3 ? "selected" : ""}>₺₺₺</option>
                </select>
              </label>
            </div>
            <div class="score-inputs-grid">
              <label class="field">Editör Lezzet
                <input type="number" name="editor_lezzet" class="input" min="1" max="5" value="${m.editor_lezzet ?? ""}" placeholder="1-5" />
              </label>
              <label class="field">Editör Ortam
                <input type="number" name="editor_ortam" class="input" min="1" max="5" value="${m.editor_ortam ?? ""}" placeholder="1-5" />
              </label>
              <label class="field">Editör Ders
                <input type="number" name="editor_ders" class="input" min="1" max="5" value="${m.editor_ders ?? ""}" placeholder="1-5" />
              </label>
            </div>
            <label class="field">Editör Notu
              <textarea name="editor_notu" class="textarea" rows="2">${escapeHtml(m.editor_notu || "")}</textarea>
            </label>
            <button type="submit" class="btn btn-primary btn-sm" style="align-self:flex-start;">Değişiklikleri Kaydet</button>
          </form>
        </details>
      `
    )
    .join("");
}

function bindRangeOutputs(pairs) {
  for (const [inputId, outputId] of pairs) {
    const inp = document.getElementById(inputId);
    const out = document.getElementById(outputId);
    if (!inp || !out) continue;
    inp.addEventListener("input", () => {
      out.textContent = inp.value;
    });
  }
}

function render() {
  renderHeader();
  renderTabs();
  renderRehber();
  renderSuggestView();
  if (activeTab === "admin") renderAdminView();
  if (activeVenueId) renderVenueModal(activeVenueId);
}

/* =========================================================
   Veritabani Yazma Islemleri
   ========================================================= */
async function toggleFavorite(mekanId) {
  if (!currentProfile) {
    showToast("Favorilere eklemek için giriş yapmalısın.");
    switchAuthMode("login");
    openModal("authModal");
    return;
  }

  const existing = state.favoriler.some(
    (f) => f.kullanici_id === currentProfile.id && f.mekan_id === mekanId
  );

  const { error } = existing
    ? await db
        .from("favoriler")
        .delete()
        .eq("kullanici_id", currentProfile.id)
        .eq("mekan_id", mekanId)
    : await db
        .from("favoriler")
        .insert({ kullanici_id: currentProfile.id, mekan_id: mekanId });

  if (error) {
    console.error("Favori hatasi:", error);
    showToast("Favori güncellenemedi.");
    return;
  }

  if (existing) {
    state.favoriler = state.favoriler.filter(
      (f) => !(f.kullanici_id === currentProfile.id && f.mekan_id === mekanId)
    );
    showToast("Favorilerden çıkarıldı.");
  } else {
    state.favoriler.push({ kullanici_id: currentProfile.id, mekan_id: mekanId });
    showToast("Favorilere eklendi.");
  }
  render();
}

async function toggleVote(yorumId, oyValue) {
  if (!currentProfile) {
    showToast("Beğenmek veya beğenmemek için giriş yapmalısın.");
    switchAuthMode("login");
    openModal("authModal");
    return;
  }

  const existing = state.yorum_oylari.find(
    (v) => v.yorum_id === yorumId && v.kullanici_id === currentProfile.id
  );

  const { error } =
    existing && existing.oy === oyValue
      ? await db
          .from("yorum_oylari")
          .delete()
          .eq("yorum_id", yorumId)
          .eq("kullanici_id", currentProfile.id)
      : await db
          .from("yorum_oylari")
          .upsert(
            { yorum_id: yorumId, kullanici_id: currentProfile.id, oy: oyValue },
            { onConflict: "yorum_id,kullanici_id" }
          );

  if (error) {
    console.error("Oy hatasi:", error);
    showToast("Oy kaydedilemedi.");
    return;
  }

  if (existing && existing.oy === oyValue) {
    state.yorum_oylari = state.yorum_oylari.filter(
      (v) => !(v.yorum_id === yorumId && v.kullanici_id === currentProfile.id)
    );
  } else if (existing) {
    existing.oy = oyValue;
  } else {
    state.yorum_oylari.push({
      yorum_id: yorumId,
      kullanici_id: currentProfile.id,
      oy: oyValue
    });
  }
  renderVenueModal(activeVenueId);
}

async function deleteReview(yorumId) {
  const { error } = await db.from("yorumlar").delete().eq("id", yorumId);
  if (error) {
    console.error("Yorum silme hatasi:", error);
    showToast("Yorum silinemedi.");
    return;
  }
  if (editingReviewId === yorumId) editingReviewId = null;
  await loadAllData();
  showToast("Yorum silindi.");
  render();
}

/* =========================================================
   Event Listeners
   ========================================================= */
document.addEventListener("click", async (e) => {
  const closeBtn = e.target.closest("[data-close-modal]");
  if (closeBtn) {
    closeModal(closeBtn.dataset.closeModal);
    return;
  }

  const tabBtn = e.target.closest(".tab-btn");
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    render();
    return;
  }

  const authModeBtn = e.target.closest(".auth-tab-btn");
  if (authModeBtn) {
    switchAuthMode(authModeBtn.dataset.authMode);
    return;
  }

  const catBtn = e.target.closest(".cat-chip");
  if (catBtn) {
    filters.kategori = catBtn.dataset.cat;
    document.querySelectorAll(".cat-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.cat === filters.kategori);
    });
    renderRehber();
    return;
  }

  const tagBtn = e.target.closest(".tag-chip");
  if (tagBtn) {
    const slug = tagBtn.dataset.tag;
    if (filters.etiketler.has(slug)) filters.etiketler.delete(slug);
    else filters.etiketler.add(slug);
    renderRehber();
    return;
  }

  const favBtn = e.target.closest("[data-fav-toggle]");
  if (favBtn) {
    e.stopPropagation();
    await withBusy(favBtn, () => toggleFavorite(favBtn.dataset.favToggle));
    return;
  }

  const openVenueCard = e.target.closest("[data-open-venue]");
  if (openVenueCard) {
    activeVenueId = openVenueCard.dataset.openVenue;
    editingReviewId = null;
    renderVenueModal(activeVenueId);
    openModal("venueModal");
    return;
  }

  const voteBtn = e.target.closest("[data-vote]");
  if (voteBtn) {
    await withBusy(voteBtn, () =>
      toggleVote(voteBtn.dataset.reviewId, Number(voteBtn.dataset.vote))
    );
    return;
  }

  const editRevBtn = e.target.closest("[data-edit-review]");
  if (editRevBtn) {
    editingReviewId = editRevBtn.dataset.editReview;
    renderVenueModal(activeVenueId);
    document.getElementById("revText")?.focus();
    return;
  }

  const delRevBtn = e.target.closest("[data-delete-review]");
  if (delRevBtn) {
    if (!confirm("Bu yorumu silmek istiyor musun?")) return;
    await withBusy(delRevBtn, () => deleteReview(delRevBtn.dataset.deleteReview));
    return;
  }

  const reportBtn = e.target.closest("[data-report-review]");
  if (reportBtn) {
    if (!currentProfile) {
      switchAuthMode("login");
      openModal("authModal");
      return;
    }
    reportingReviewId = reportBtn.dataset.reportReview;
    openModal("reportModal");
    return;
  }

  if (isAdmin()) {
    const approveBtn = e.target.closest("[data-admin-approve]");
    if (approveBtn) {
      await withBusy(approveBtn, async () => {
        const { error } = await db
          .from("yorumlar")
          .update({ onay_durumu: "onayli" })
          .eq("id", approveBtn.dataset.adminApprove);
        if (error) {
          showToast("Onaylama başarısız.");
          return;
        }
        await loadAllData();
        showToast("Yorum onaylandı.");
        render();
      });
      return;
    }

    const rejectBtn = e.target.closest("[data-admin-reject]");
    if (rejectBtn) {
      await withBusy(rejectBtn, async () => {
        const { error } = await db
          .from("yorumlar")
          .update({ onay_durumu: "reddedildi" })
          .eq("id", rejectBtn.dataset.adminReject);
        if (error) {
          showToast("Reddetme başarısız.");
          return;
        }
        await loadAllData();
        showToast("Yorum reddedildi.");
        render();
      });
      return;
    }

    const adminDelBtn = e.target.closest("[data-admin-delete-review]");
    if (adminDelBtn) {
      if (!confirm("Yorum ve bağlı şikayet/oylar silinecek. Onaylıyor musun?")) return;
      await withBusy(adminDelBtn, () => deleteReview(adminDelBtn.dataset.adminDeleteReview));
      return;
    }

    const reportStatusBtn = e.target.closest("[data-report-status]");
    if (reportStatusBtn) {
      await withBusy(reportStatusBtn, async () => {
        const { error } = await db
          .from("sikayetler")
          .update({ durum: reportStatusBtn.dataset.reportStatus })
          .eq("id", reportStatusBtn.dataset.reportId);
        if (error) {
          showToast("Şikayet güncellenemedi.");
          return;
        }
        await loadAllData();
        showToast("Şikayet durumu güncellendi.");
        render();
      });
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  for (const id of ["reportModal", "dupReviewModal", "authModal", "venueModal"]) {
    if (!document.getElementById(id).classList.contains("hidden")) {
      closeModal(id);
      break;
    }
  }
});

document.getElementById("searchInput").addEventListener("input", (e) => {
  filters.search = e.target.value;
  renderRehber();
});

document.getElementById("priceFilter").addEventListener("change", (e) => {
  filters.fiyat = e.target.value;
  renderRehber();
});

document.getElementById("favOnlyBtn").addEventListener("click", () => {
  if (!currentProfile) {
    showToast("Favorilerini görmek için giriş yapmalısın.");
    switchAuthMode("login");
    openModal("authModal");
    return;
  }
  filters.favOnly = !filters.favOnly;
  renderRehber();
});

document.getElementById("gateLoginBtn").addEventListener("click", () => {
  switchAuthMode("login");
  openModal("authModal");
});

// Giris
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const email = normalizeEmail(document.getElementById("loginEmail").value);
  const password = document.getElementById("loginPass").value;
  const errEl = document.getElementById("loginError");

  await withBusy(submitBtn, async () => {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      errEl.textContent = translateAuthError(error);
      errEl.classList.remove("hidden");
      return;
    }
    errEl.classList.add("hidden");
    await loadProfile(data.user.id);
    await loadAllData();
    closeModal("authModal");
    e.target.reset();
    showToast(`Hoş geldin, ${currentProfile?.kullanici_adi || "Üye"}!`);
    render();
  });
});

// Kayit (Kural 5: ayni maille tek hesap)
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const name = document.getElementById("regName").value.trim();
  const email = normalizeEmail(document.getElementById("regEmail").value);
  const password = document.getElementById("regPass").value;
  const errEl = document.getElementById("regError");

  await withBusy(submitBtn, async () => {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: { data: { kullanici_adi: name } }
    });

    if (error) {
      errEl.textContent = translateAuthError(error);
      errEl.classList.remove("hidden");
      return;
    }

    // E-posta dogrulama acikken Supabase mevcut mail icin identities: [] donebilir
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      errEl.textContent = "Bu e-posta adresiyle zaten kayıtlı bir hesap var.";
      errEl.classList.remove("hidden");
      return;
    }

    errEl.classList.add("hidden");
    e.target.reset();
    closeModal("authModal");

    if (data.session) {
      await loadProfile(data.user.id);
      await loadAllData();
      showToast("Hesabın oluşturuldu.");
      render();
    } else {
      showToast("Doğrulama bağlantısı e-posta adresine gönderildi.");
    }
  });
});

// Mekan Oner (Kural 1, 2, 3, 4 - atomik RPC)
document.getElementById("suggestForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const errEl = document.getElementById("sugError");
  if (!currentProfile) {
    errEl.textContent = "Misafir ziyaretçiler mekan öneremez.";
    errEl.classList.remove("hidden");
    return;
  }

  const seciliEtiketler = Array.from(
    document.querySelectorAll('input[name="sugTags"]:checked')
  ).map((inp) => inp.value);

  await withBusy(submitBtn, async () => {
    const { error } = await db.rpc("mekan_oner", {
      p_ad: document.getElementById("sugName").value.trim(),
      p_kategori: document.getElementById("sugCategory").value,
      p_fiyat_bandi: Number(document.getElementById("sugPrice").value),
      p_konum_notu: document.getElementById("sugLocation").value.trim(),
      p_lezzet: Number(document.getElementById("sugLezzet").value),
      p_ortam: Number(document.getElementById("sugOrtam").value),
      p_ders: Number(document.getElementById("sugDers").value),
      p_metin: document.getElementById("sugNote").value.trim(),
      p_etiket_sluglari: seciliEtiketler
    });

    if (error) {
      errEl.textContent =
        error.code === "23505"
          ? "Bu isimde bir mekan zaten sistemde bulunuyor."
          : error.message || "Öneri kaydedilemedi.";
      errEl.classList.remove("hidden");
      return;
    }

    errEl.classList.add("hidden");
    e.target.reset();
    document.getElementById("sugLezzetOut").textContent = "4";
    document.getElementById("sugOrtamOut").textContent = "4";
    document.getElementById("sugDersOut").textContent = "3";
    activeTab = "rehber";
    await loadAllData();
    showToast("Mekan önerisi Yakında İncelenecekler bölümüne eklendi.");
    render();
  });
});

// Yorum Ekle / Guncelle (Kural 6) & Admin Mekan Duzenleme
document.addEventListener("submit", async (e) => {
  if (e.target.id === "reviewForm") {
    e.preventDefault();
    if (!currentProfile || !activeVenueId) return;
    const submitBtn = e.target.querySelector('button[type="submit"]');

    const payload = {
      mekan_id: activeVenueId,
      lezzet: Number(document.getElementById("revLezzet").value),
      ortam: Number(document.getElementById("revOrtam").value),
      ders_calisma: Number(document.getElementById("revDers").value),
      metin: document.getElementById("revText").value.trim() || null
    };

    const existing = state.yorumlar.find(
      (y) => y.mekan_id === activeVenueId && y.kullanici_id === currentProfile.id
    );

    if (editingReviewId && existing && existing.id === editingReviewId) {
      await withBusy(submitBtn, async () => {
        const { error } = await db
          .from("yorumlar")
          .update({
            lezzet: payload.lezzet,
            ortam: payload.ortam,
            ders_calisma: payload.ders_calisma,
            metin: payload.metin,
            guncellenme_tarihi: new Date().toISOString(),
            onay_durumu: isAdmin() ? "onayli" : "beklemede"
          })
          .eq("id", editingReviewId);

        if (error) {
          showToast("Yorum güncellenemedi.");
          return;
        }
        editingReviewId = null;
        await loadAllData();
        showToast(isAdmin() ? "Yorum güncellendi." : "Güncelleme onaya gönderildi.");
        render();
      });
      return;
    }

    if (existing) {
      pendingReviewPayload = payload;
      openModal("dupReviewModal");
      return;
    }

    await withBusy(submitBtn, async () => {
      const { error } = await db.from("yorumlar").insert({
        mekan_id: payload.mekan_id,
        kullanici_id: currentProfile.id,
        lezzet: payload.lezzet,
        ortam: payload.ortam,
        ders_calisma: payload.ders_calisma,
        metin: payload.metin,
        onay_durumu: isAdmin() ? "onayli" : "beklemede"
      });

      if (error) {
        if (error.code === "23505") {
          pendingReviewPayload = payload;
          openModal("dupReviewModal");
          return;
        }
        showToast("Yorum gönderilemedi.");
        return;
      }

      await loadAllData();
      showToast(isAdmin() ? "Yorum yayınlandı." : "Yorum onay sırasına alındı.");
      render();
    });
    return;
  }

  if (e.target.dataset.venueEdit && isAdmin()) {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const fd = new FormData(e.target);
    const nextDurum = fd.get("durum");
    const l = fd.get("editor_lezzet");
    const o = fd.get("editor_ortam");
    const d = fd.get("editor_ders");

    if (nextDurum === "yayinda" && (!l || !o || !d)) {
      showToast("Yayına almak için 3 editör puanını da (1-5) gir.");
      return;
    }

    await withBusy(submitBtn, async () => {
      const { error } = await db
        .from("mekanlar")
        .update({
          durum: nextDurum,
          fiyat_bandi: Number(fd.get("fiyat_bandi")),
          editor_lezzet: l ? Number(l) : null,
          editor_ortam: o ? Number(o) : null,
          editor_ders: d ? Number(d) : null,
          editor_notu: String(fd.get("editor_notu") || "").trim() || null
        })
        .eq("id", e.target.dataset.venueEdit);

      if (error) {
        showToast("Mekan güncellenemedi.");
        return;
      }
      await loadAllData();
      showToast("Mekan güncellendi.");
      render();
    });
  }
});

// 2. yorum uyari modali aksiyonlari
document.getElementById("dupUpdateBtn").addEventListener("click", async (e) => {
  if (!currentProfile || !pendingReviewPayload) return;
  const existing = state.yorumlar.find(
    (y) =>
      y.mekan_id === pendingReviewPayload.mekan_id &&
      y.kullanici_id === currentProfile.id
  );
  if (!existing) return;

  await withBusy(e.currentTarget, async () => {
    const { error } = await db
      .from("yorumlar")
      .update({
        lezzet: pendingReviewPayload.lezzet,
        ortam: pendingReviewPayload.ortam,
        ders_calisma: pendingReviewPayload.ders_calisma,
        metin: pendingReviewPayload.metin,
        guncellenme_tarihi: new Date().toISOString(),
        onay_durumu: isAdmin() ? "onayli" : "beklemede"
      })
      .eq("id", existing.id);

    if (error) {
      showToast("Yorum güncellenemedi.");
      return;
    }
    closeModal("dupReviewModal");
    await loadAllData();
    showToast("Mevcut yorumun güncellendi.");
    render();
  });
});

document.getElementById("dupReplaceBtn").addEventListener("click", async (e) => {
  if (!currentProfile || !pendingReviewPayload) return;

  await withBusy(e.currentTarget, async () => {
    const { error } = await db.rpc("yorum_degistir", {
      p_mekan_id: pendingReviewPayload.mekan_id,
      p_lezzet: pendingReviewPayload.lezzet,
      p_ortam: pendingReviewPayload.ortam,
      p_ders: pendingReviewPayload.ders_calisma,
      p_metin: pendingReviewPayload.metin
    });

    if (error) {
      showToast("Yorum değiştirilemedi.");
      return;
    }
    closeModal("dupReviewModal");
    await loadAllData();
    showToast("Eski yorum silindi, yeni yorum gönderildi.");
    render();
  });
});

document.getElementById("dupCancelBtn").addEventListener("click", () => {
  closeModal("dupReviewModal");
});

// Sikayet gonderme
document.getElementById("reportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const errEl = document.getElementById("reportError");
  if (!currentProfile || !reportingReviewId) return;

  await withBusy(submitBtn, async () => {
    const { error } = await db.from("sikayetler").insert({
      yorum_id: reportingReviewId,
      sikayet_eden_id: currentProfile.id,
      neden: document.getElementById("reportReason").value.trim()
    });

    if (error) {
      errEl.textContent =
        error.code === "23505"
          ? "Bu yorumu daha önce zaten şikayet ettin."
          : "Şikayet gönderilemedi.";
      errEl.classList.remove("hidden");
      return;
    }

    closeModal("reportModal");
    await loadAllData();
    showToast("Şikayetin admin kuyruğuna iletildi.");
    render();
  });
});

// Admin disari aktarma ve verileri yenileme
document.getElementById("adminExportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "seyrekte-ne-yenir-yedek.json";
  a.click();
  URL.revokeObjectURL(url);
});

const refreshBtn = document.getElementById("adminResetBtn");
if (refreshBtn) {
  refreshBtn.textContent = "Verileri Yenile";
  refreshBtn.classList.remove("btn-danger");
  refreshBtn.classList.add("btn-secondary");
  refreshBtn.addEventListener("click", async () => {
    await withBusy(refreshBtn, async () => {
      await loadAllData();
      showToast("Veriler veritabanından yenilendi.");
      render();
    });
  });
}

/* =========================================================
   Baslangic
   ========================================================= */
async function init() {
  bindRangeOutputs([
    ["sugLezzet", "sugLezzetOut"],
    ["sugOrtam", "sugOrtamOut"],
    ["sugDers", "sugDersOut"]
  ]);

  const cfg = window.APP_CONFIG;
  if (
    !cfg ||
    !cfg.SUPABASE_URL ||
    !cfg.SUPABASE_ANON_KEY ||
    cfg.SUPABASE_URL.includes("BURAYA_") ||
    cfg.SUPABASE_ANON_KEY.includes("BURAYA_")
  ) {
    renderHeader();
    renderTabs();
    document.getElementById("publishedGrid").innerHTML =
      `<div class="empty-state">Önce <code>js/config.js</code> içine Supabase Project URL ve anon anahtarını gir.</div>`;
    return;
  }

  db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  await syncAndRender();

  db.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") return;
    if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
      // Auth lock cakismasini onlemek icin bir sonraki tick'te yukle
      setTimeout(async () => {
        await loadProfile(session?.user?.id || null);
        await loadAllData();
        render();
      }, 0);
    }
  });
}

init();