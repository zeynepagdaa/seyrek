"use strict";

/* =========================================================
   Sabitler & Yardimcilar
   ========================================================= */
const STORAGE_KEY = "seyrekte_ne_yenir_v2";

const ETIKETLER = [
  { slug: "wifi", ad: "Wi-Fi" },
  { slug: "priz", ad: "Priz erişimi" },
  { slug: "sessiz", ad: "Sessiz ortam" },
  { slug: "ferah", ad: "Ferah" },
  { slug: "sigarasiz", ad: "Sigarasız kapalı alan" },
  { slug: "grup", ad: "Grup çalışmasına uygun" },
  { slug: "dis_mekan", ad: "Dış mekan" }
];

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

function createSeedState() {
  return {
    currentUserId: null,
    // Demo uyeler (gercek backend'de sifreler auth servisinde hashlenir)
    profiller: [
      {
        id: "u-admin",
        email: "admin@seyrek.test",
        kullanici_adi: "Editör",
        sifre_demo: "admin123",
        rol: "admin"
      },
      {
        id: "u-ayse",
        email: "ayse@seyrek.test",
        kullanici_adi: "Ayşe",
        sifre_demo: "uye123",
        rol: "user"
      }
    ],
    mekanlar: [
      {
        id: "m-1",
        ad: "Örnek Kahve Evi",
        kategori: "kahve_tatli",
        fiyat_bandi: 2,
        konum_notu: "Seyrek Merkez (örnek kayıt)",
        durum: "yayinda",
        ekleyen_id: "u-admin",
        editor_lezzet: 4,
        editor_ortam: 5,
        editor_ders: 4,
        editor_notu: "Geniş masalar ve düzenli müzik seviyesiyle uzun çalışma bloklarına uygun. (Örnek veri)",
        etiketler: ["wifi", "priz", "sessiz", "sigarasiz"],
        olusturulma_tarihi: "2026-12-10T10:00:00Z"
      },
      {
        id: "m-2",
        ad: "Örnek Ev Yemekleri",
        kategori: "yemek",
        fiyat_bandi: 1,
        konum_notu: "Kampüs Caddesi (örnek kayıt)",
        durum: "yayinda",
        ekleyen_id: "u-admin",
        editor_lezzet: 5,
        editor_ortam: 3,
        editor_ders: 2,
        editor_notu: "Öğle saatlerinde hızlı servis ve doyurucu porsiyonlar; ders çalışmak için pek sakin değil. (Örnek veri)",
        etiketler: ["ferah", "sigarasiz"],
        olusturulma_tarihi: "2026-12-14T12:30:00Z"
      },
      {
        id: "m-3",
        ad: "Örnek Tatlı & Roastery",
        kategori: "kahve_tatli",
        fiyat_bandi: 2,
        konum_notu: "Seyrek Meydan civarı (örnek öneri)",
        durum: "yakinda",
        ekleyen_id: "u-ayse",
        editor_lezzet: null,
        editor_ortam: null,
        editor_ders: null,
        editor_notu: "",
        etiketler: ["wifi", "dis_mekan", "grup"],
        olusturulma_tarihi: "2026-12-26T15:00:00Z"
      }
    ],
    yorumlar: [
      {
        id: "y-1",
        mekan_id: "m-1",
        kullanici_id: "u-ayse",
        lezzet: 4,
        ortam: 5,
        ders_calisma: 5,
        metin: "Arka köşede priz bol, Wi-Fi gün boyu kopmadı.",
        onay_durumu: "onayli",
        olusturulma_tarihi: "2026-12-18T14:20:00Z",
        guncellenme_tarihi: null
      },
      {
        id: "y-2",
        mekan_id: "m-2",
        kullanici_id: "u-ayse",
        lezzet: 5,
        ortam: 3,
        ders_calisma: 1,
        metin: "Yemekler sıcak ve lezzetliydi, sınav dönemi için fazla kalabalık.",
        onay_durumu: "beklemede",
        olusturulma_tarihi: "2026-12-25T13:10:00Z",
        guncellenme_tarihi: null
      },
      {
        id: "y-3",
        mekan_id: "m-3",
        kullanici_id: "u-ayse",
        lezzet: 4,
        ortam: 4,
        ders_calisma: 3,
        metin: "Tatlılar tazeydi, akşamüstü biraz hareketli oluyor.",
        onay_durumu: "onayli",
        olusturulma_tarihi: "2026-12-26T15:01:00Z",
        guncellenme_tarihi: null
      }
    ],
    yorum_oylari: [
      { yorum_id: "y-1", kullanici_id: "u-admin", oy: 1 }
    ],
    favoriler: [
      { kullanici_id: "u-ayse", mekan_id: "m-1" }
    ],
    sikayetler: [
      {
        id: "s-1",
        yorum_id: "y-1",
        sikayet_eden_id: "u-admin",
        neden: "Örnek şikayet kaydı: test amaçlı incelenebilir.",
        durum: "beklemede",
        olusturulma_tarihi: "2026-12-26T18:00:00Z"
      }
    ]
  };
}

let state = loadState();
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

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw);
    return parsed && Array.isArray(parsed.mekanlar) ? parsed : createSeedState();
  } catch {
    return createSeedState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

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

function generateId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getCurrentUser() {
  return state.profiller.find((u) => u.id === state.currentUserId) || null;
}

function isAdmin() {
  const user = getCurrentUser();
  return Boolean(user && user.rol === "admin");
}

function getUserName(userId) {
  return state.profiller.find((u) => u.id === userId)?.kullanici_adi || "Anonim";
}

function getTagLabel(slug) {
  return ETIKETLER.find((t) => t.slug === slug)?.ad || slug;
}

function isFavorite(mekanId) {
  const user = getCurrentUser();
  if (!user) return false;
  return state.favoriler.some((f) => f.kullanici_id === user.id && f.mekan_id === mekanId);
}

function getVoteStats(yorumId) {
  const user = getCurrentUser();
  let likes = 0;
  let dislikes = 0;
  let myVote = 0;

  for (const v of state.yorum_oylari) {
    if (v.yorum_id !== yorumId) continue;
    if (v.oy === 1) likes += 1;
    if (v.oy === -1) dislikes += 1;
    if (user && v.kullanici_id === user.id) myVote = v.oy;
  }
  return { likes, dislikes, myVote };
}

function getCommunityAvg(mekanId) {
  const rows = state.yorumlar.filter((y) => y.mekan_id === mekanId && y.onay_durumu !== "reddedildi");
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
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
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
  const adminBtn = document.getElementById("adminTabBtn");

  adminBtn.classList.toggle("hidden", !isAdmin());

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
    document.getElementById("logoutBtn").addEventListener("click", () => {
      state.currentUserId = null;
      filters.favOnly = false;
      saveState();
      if (activeTab === "admin") activeTab = "rehber";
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
  wrap.innerHTML = ETIKETLER.map((t) => {
    const active = filters.etiketler.has(t.slug) ? "active" : "";
    return `<button type="button" class="chip tag-chip ${active}" data-tag="${escapeHtml(t.slug)}">${escapeHtml(t.ad)}</button>`;
  }).join("");
}

function renderSuggestTagCheckboxes() {
  const wrap = document.getElementById("sugTagsWrap");
  if (wrap.children.length > 0) return;
  wrap.innerHTML = ETIKETLER.map(
    (t) => `
      <label class="checkbox-card">
        <input type="checkbox" name="sugTags" value="${escapeHtml(t.slug)}" />
        <span>${escapeHtml(t.ad)}</span>
      </label>
    `
  ).join("");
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

  const favBtn = document.getElementById("favOnlyBtn");
  favBtn.classList.toggle("active", filters.favOnly);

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

  const tagsHtml = ETIKETLER.map((t) => {
    const has = m.etiketler.includes(t.slug);
    return `<span class="tag-mini">${has ? "✓ " : "— "}${escapeHtml(t.ad)}</span>`;
  }).join("");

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
                  <span class="muted small">${escapeHtml(y.olusturulma_tarihi.slice(0, 10))}${y.guncellenme_tarihi ? " · güncellendi" : ""}</span>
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

  const modalLoginBtn = document.getElementById("modalLoginBtn");
  if (modalLoginBtn) {
    modalLoginBtn.addEventListener("click", () => {
      switchAuthMode("login");
      openModal("authModal");
    });
  }

  const cancelEditBtn = document.getElementById("cancelEditBtn");
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      editingReviewId = null;
      renderVenueModal(m.id);
    });
  }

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
   Islem Fonksiyonlari
   ========================================================= */
function toggleFavorite(mekanId) {
  const user = getCurrentUser();
  if (!user) {
    showToast("Favorilere eklemek için giriş yapmalısın.");
    switchAuthMode("login");
    openModal("authModal");
    return;
  }
  const idx = state.favoriler.findIndex(
    (f) => f.kullanici_id === user.id && f.mekan_id === mekanId
  );
  if (idx >= 0) {
    state.favoriler.splice(idx, 1);
    showToast("Favorilerden çıkarıldı.");
  } else {
    state.favoriler.push({ kullanici_id: user.id, mekan_id: mekanId });
    showToast("Favorilere eklendi.");
  }
  saveState();
  render();
}

function toggleVote(yorumId, oyValue) {
  const user = getCurrentUser();
  if (!user) {
    showToast("Beğenmek veya beğenmemek için giriş yapmalısın.");
    switchAuthMode("login");
    openModal("authModal");
    return;
  }
  const idx = state.yorum_oylari.findIndex(
    (v) => v.yorum_id === yorumId && v.kullanici_id === user.id
  );
  if (idx >= 0) {
    if (state.yorum_oylari[idx].oy === oyValue) {
      state.yorum_oylari.splice(idx, 1);
    } else {
      state.yorum_oylari[idx].oy = oyValue;
    }
  } else {
    state.yorum_oylari.push({ yorum_id: yorumId, kullanici_id: user.id, oy: oyValue });
  }
  saveState();
  renderVenueModal(activeVenueId);
}

function deleteReviewCascade(yorumId) {
  state.yorumlar = state.yorumlar.filter((y) => y.id !== yorumId);
  state.yorum_oylari = state.yorum_oylari.filter((v) => v.yorum_id !== yorumId);
  state.sikayetler = state.sikayetler.filter((s) => s.yorum_id !== yorumId);
}

/* =========================================================
   Event Listeners
   ========================================================= */
document.addEventListener("click", (e) => {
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
    toggleFavorite(favBtn.dataset.favToggle);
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
    toggleVote(voteBtn.dataset.reviewId, Number(voteBtn.dataset.vote));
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
    deleteReviewCascade(delRevBtn.dataset.deleteReview);
    if (editingReviewId === delRevBtn.dataset.deleteReview) editingReviewId = null;
    saveState();
    showToast("Yorum silindi.");
    render();
    return;
  }

  const reportBtn = e.target.closest("[data-report-review]");
  if (reportBtn) {
    if (!getCurrentUser()) {
      switchAuthMode("login");
      openModal("authModal");
      return;
    }
    reportingReviewId = reportBtn.dataset.reportReview;
    openModal("reportModal");
    return;
  }

  // Admin islemleri
  if (isAdmin()) {
    const approveBtn = e.target.closest("[data-admin-approve]");
    if (approveBtn) {
      const rev = state.yorumlar.find((y) => y.id === approveBtn.dataset.adminApprove);
      if (rev) rev.onay_durumu = "onayli";
      saveState();
      showToast("Yorum onaylandı.");
      render();
      return;
    }

    const rejectBtn = e.target.closest("[data-admin-reject]");
    if (rejectBtn) {
      const rev = state.yorumlar.find((y) => y.id === rejectBtn.dataset.adminReject);
      if (rev) rev.onay_durumu = "reddedildi";
      saveState();
      showToast("Yorum reddedildi.");
      render();
      return;
    }

    const adminDelBtn = e.target.closest("[data-admin-delete-review]");
    if (adminDelBtn) {
      if (!confirm("Yorum ve bağlı şikayet/oylar silinecek. Onaylıyor musun?")) return;
      deleteReviewCascade(adminDelBtn.dataset.adminDeleteReview);
      saveState();
      showToast("Yorum kaldırıldı.");
      render();
      return;
    }

    const reportStatusBtn = e.target.closest("[data-report-status]");
    if (reportStatusBtn) {
      const rep = state.sikayetler.find((s) => s.id === reportStatusBtn.dataset.reportId);
      if (rep) rep.durum = reportStatusBtn.dataset.reportStatus;
      saveState();
      showToast("Şikayet durumu güncellendi.");
      render();
      return;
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
  if (!getCurrentUser()) {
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
document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = normalizeEmail(document.getElementById("loginEmail").value);
  const pass = document.getElementById("loginPass").value;
  const errEl = document.getElementById("loginError");

  const user = state.profiller.find((u) => normalizeEmail(u.email) === email);
  if (!user || user.sifre_demo !== pass) {
    errEl.textContent = "E-posta veya şifre hatalı.";
    errEl.classList.remove("hidden");
    return;
  }

  errEl.classList.add("hidden");
  state.currentUserId = user.id;
  saveState();
  closeModal("authModal");
  e.target.reset();
  showToast(`Hoş geldin, ${user.kullanici_adi}!`);
  render();
});

document.getElementById("demoAdminBtn").addEventListener("click", () => {
  state.currentUserId = "u-admin";
  saveState();
  closeModal("authModal");
  showToast("Admin hesabıyla giriş yapıldı.");
  render();
});

document.getElementById("demoUserBtn").addEventListener("click", () => {
  state.currentUserId = "u-ayse";
  saveState();
  closeModal("authModal");
  showToast("Örnek üye hesabıyla giriş yapıldı.");
  render();
});

// Kayit (Kural 5: ayni maille tek hesap)
document.getElementById("registerForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value.trim();
  const email = normalizeEmail(document.getElementById("regEmail").value);
  const pass = document.getElementById("regPass").value;
  const errEl = document.getElementById("regError");

  if (state.profiller.some((u) => normalizeEmail(u.email) === email)) {
    errEl.textContent = "Bu e-posta adresiyle zaten kayıtlı bir hesap var.";
    errEl.classList.remove("hidden");
    return;
  }

  const newUser = {
    id: generateId("u"),
    email,
    kullanici_adi: name,
    sifre_demo: pass,
    rol: "user"
  };

  state.profiller.push(newUser);
  state.currentUserId = newUser.id;
  saveState();
  closeModal("authModal");
  e.target.reset();
  errEl.classList.add("hidden");
  showToast("Hesabın oluşturuldu.");
  render();
});

// Mekan Oner (Kural 1, 2, 3, 4)
document.getElementById("suggestForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  const errEl = document.getElementById("sugError");
  if (!user) {
    errEl.textContent = "Misafir ziyaretçiler mekan öneremez.";
    errEl.classList.remove("hidden");
    return;
  }

  const ad = document.getElementById("sugName").value.trim();
  const duplicate = state.mekanlar.some((m) => normalizeText(m.ad) === normalizeText(ad));
  if (duplicate) {
    errEl.textContent = "Bu isimde bir mekan zaten sistemde bulunuyor.";
    errEl.classList.remove("hidden");
    return;
  }

  const seciliEtiketler = Array.from(
    document.querySelectorAll('input[name="sugTags"]:checked')
  ).map((inp) => inp.value);

  const kategori = document.getElementById("sugCategory").value;
  const fiyat = Number(document.getElementById("sugPrice").value);
  const konum = document.getElementById("sugLocation").value.trim();
  const lezzet = Number(document.getElementById("sugLezzet").value);
  const ortam = Number(document.getElementById("sugOrtam").value);
  const ders = Number(document.getElementById("sugDers").value);
  const note = document.getElementById("sugNote").value.trim();

  const yeniMekanId = generateId("m");
  state.mekanlar.push({
    id: yeniMekanId,
    ad,
    kategori,
    fiyat_bandi: fiyat,
    konum_notu: konum || "Seyrek",
    durum: "yakinda",
    ekleyen_id: user.id,
    editor_lezzet: null,
    editor_ortam: null,
    editor_ders: null,
    editor_notu: "",
    etiketler: seciliEtiketler,
    olusturulma_tarihi: new Date().toISOString()
  });

  // Ilk puan/yorum kaydi ayni kullanicinin bu mekana 1 yorum hakkina islenir
  state.yorumlar.push({
    id: generateId("y"),
    mekan_id: yeniMekanId,
    kullanici_id: user.id,
    lezzet,
    ortam,
    ders_calisma: ders,
    metin: note || null,
    onay_durumu: user.rol === "admin" ? "onayli" : "beklemede",
    olusturulma_tarihi: new Date().toISOString(),
    guncellenme_tarihi: null
  });

  errEl.classList.add("hidden");
  e.target.reset();
  document.getElementById("sugLezzetOut").textContent = "4";
  document.getElementById("sugOrtamOut").textContent = "4";
  document.getElementById("sugDersOut").textContent = "3";
  saveState();
  activeTab = "rehber";
  showToast("Mekan önerisi Yakında İncelenecekler bölümüne eklendi.");
  render();
});

// Yorum Ekle / Guncelle (Kural 6)
document.addEventListener("submit", (e) => {
  if (e.target.id === "reviewForm") {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !activeVenueId) return;

    const payload = {
      mekan_id: activeVenueId,
      lezzet: Number(document.getElementById("revLezzet").value),
      ortam: Number(document.getElementById("revOrtam").value),
      ders_calisma: Number(document.getElementById("revDers").value),
      metin: document.getElementById("revText").value.trim() || null
    };

    const existing = state.yorumlar.find(
      (y) => y.mekan_id === activeVenueId && y.kullanici_id === user.id
    );

    if (editingReviewId && existing && existing.id === editingReviewId) {
      existing.lezzet = payload.lezzet;
      existing.ortam = payload.ortam;
      existing.ders_calisma = payload.ders_calisma;
      existing.metin = payload.metin;
      existing.guncellenme_tarihi = new Date().toISOString();
      existing.onay_durumu = user.rol === "admin" ? "onayli" : "beklemede";
      editingReviewId = null;
      saveState();
      showToast(user.rol === "admin" ? "Yorum güncellendi." : "Güncelleme onaya gönderildi.");
      render();
      return;
    }

    if (existing) {
      pendingReviewPayload = payload;
      openModal("dupReviewModal");
      return;
    }

    state.yorumlar.push({
      id: generateId("y"),
      mekan_id: payload.mekan_id,
      kullanici_id: user.id,
      lezzet: payload.lezzet,
      ortam: payload.ortam,
      ders_calisma: payload.ders_calisma,
      metin: payload.metin,
      onay_durumu: user.rol === "admin" ? "onayli" : "beklemede",
      olusturulma_tarihi: new Date().toISOString(),
      guncellenme_tarihi: null
    });
    saveState();
    showToast(user.rol === "admin" ? "Yorum yayınlandı." : "Yorum onay sırasına alındı.");
    render();
    return;
  }

  // Admin mekan guncelleme
  if (e.target.dataset.venueEdit && isAdmin()) {
    e.preventDefault();
    const m = state.mekanlar.find((x) => x.id === e.target.dataset.venueEdit);
    if (!m) return;
    const fd = new FormData(e.target);
    const nextDurum = fd.get("durum");
    const l = fd.get("editor_lezzet");
    const o = fd.get("editor_ortam");
    const d = fd.get("editor_ders");

    if (nextDurum === "yayinda" && (!l || !o || !d)) {
      showToast("Yayına almak için 3 editör puanını da (1-5) gir.");
      return;
    }

    m.durum = nextDurum;
    m.fiyat_bandi = Number(fd.get("fiyat_bandi"));
    m.editor_lezzet = l ? Number(l) : null;
    m.editor_ortam = o ? Number(o) : null;
    m.editor_ders = d ? Number(d) : null;
    m.editor_notu = String(fd.get("editor_notu") || "").trim();

    saveState();
    showToast("Mekan güncellendi.");
    render();
  }
});

// 2. yorum uyari modali aksiyonlari
document.getElementById("dupUpdateBtn").addEventListener("click", () => {
  const user = getCurrentUser();
  if (!user || !pendingReviewPayload) return;
  const existing = state.yorumlar.find(
    (y) => y.mekan_id === pendingReviewPayload.mekan_id && y.kullanici_id === user.id
  );
  if (existing) {
    existing.lezzet = pendingReviewPayload.lezzet;
    existing.ortam = pendingReviewPayload.ortam;
    existing.ders_calisma = pendingReviewPayload.ders_calisma;
    existing.metin = pendingReviewPayload.metin;
    existing.guncellenme_tarihi = new Date().toISOString();
    existing.onay_durumu = user.rol === "admin" ? "onayli" : "beklemede";
    saveState();
    showToast("Mevcut yorumun güncellendi.");
  }
  closeModal("dupReviewModal");
  render();
});

document.getElementById("dupReplaceBtn").addEventListener("click", () => {
  const user = getCurrentUser();
  if (!user || !pendingReviewPayload) return;
  const existing = state.yorumlar.find(
    (y) => y.mekan_id === pendingReviewPayload.mekan_id && y.kullanici_id === user.id
  );
  if (existing) deleteReviewCascade(existing.id);
  state.yorumlar.push({
    id: generateId("y"),
    mekan_id: pendingReviewPayload.mekan_id,
    kullanici_id: user.id,
    lezzet: pendingReviewPayload.lezzet,
    ortam: pendingReviewPayload.ortam,
    ders_calisma: pendingReviewPayload.ders_calisma,
    metin: pendingReviewPayload.metin,
    onay_durumu: user.rol === "admin" ? "onayli" : "beklemede",
    olusturulma_tarihi: new Date().toISOString(),
    guncellenme_tarihi: null
  });
  saveState();
  closeModal("dupReviewModal");
  showToast("Eski yorum silindi, yeni yorum gönderildi.");
  render();
});

document.getElementById("dupCancelBtn").addEventListener("click", () => {
  closeModal("dupReviewModal");
});

// Sikayet gonderme
document.getElementById("reportForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  const errEl = document.getElementById("reportError");
  if (!user || !reportingReviewId) return;

  const already = state.sikayetler.some(
    (s) => s.yorum_id === reportingReviewId && s.sikayet_eden_id === user.id
  );
  if (already) {
    errEl.textContent = "Bu yorumu daha önce zaten şikayet ettin.";
    errEl.classList.remove("hidden");
    return;
  }

  state.sikayetler.push({
    id: generateId("s"),
    yorum_id: reportingReviewId,
    sikayet_eden_id: user.id,
    neden: document.getElementById("reportReason").value.trim(),
    durum: "beklemede",
    olusturulma_tarihi: new Date().toISOString()
  });

  saveState();
  closeModal("reportModal");
  showToast("Şikayetin admin kuyruğuna iletildi.");
  render();
});

// Admin disari aktarma ve sifirlama
document.getElementById("adminExportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "seyrekte-ne-yenir-yedek.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("adminResetBtn").addEventListener("click", () => {
  if (!confirm("Tüm demo veriler sıfırlanıp başlangıç haline dönecek. Emin misin?")) return;
  localStorage.removeItem(STORAGE_KEY);
  state = createSeedState();
  saveState();
  showToast("Demo veriler sıfırlandı.");
  render();
});

// Baslangic
bindRangeOutputs([
  ["sugLezzet", "sugLezzetOut"],
  ["sugOrtam", "sugOrtamOut"],
  ["sugDers", "sugDersOut"]
]);
render();