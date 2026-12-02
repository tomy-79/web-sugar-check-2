// 2. STATE APLIKASI, PENYIMPANAN LOCALSTORAGE & AUDIO ALERT (WEB AUDIO API)
// =========================================================================
function getDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOffsetDateKey(daysOffset) {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysOffset);
  return getDateKey(dt);
}

function formatDateIndonesian(dateKey) {
  const today = getDateKey();
  const yesterday = getOffsetDateKey(-1);
  if (dateKey === today) return `Hari Ini (${dateKey})`;
  if (dateKey === yesterday) return `Kemarin (${dateKey})`;
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch (err) {
    return dateKey;
  }
}

function createInitialDailyHistory() {
  const today = getDateKey();
  const yesterday = getOffsetDateKey(-1);
  const twoDaysAgo = getOffsetDateKey(-2);
  return {
    [today]: [
      buildLogEntryFromProduct(getProductById('ultra-milk-full-cream'), '08:15', 101)
    ],
    [yesterday]: [
      buildLogEntryFromProduct(getProductById('teh-pucuk-melati'), '12:30', 102),
      buildLogEntryFromProduct(getProductById('hydro-coco-250'), '16:10', 103)
    ],
    [twoDaysAgo]: [
      buildLogEntryFromProduct(getProductById('nescafe-ice-black-zero'), '09:00', 104),
      buildLogEntryFromProduct(getProductById('vsoy-unsweetened'), '14:20', 105)
    ]
  };
}

function buildLogEntryFromProduct(p, timeStr, customLogId) {
  if (!p) return null;
  return {
    logId: customLogId || Date.now() + Math.floor(Math.random() * 1000),
    productId: p.id || null,
    name: p.name,
    brand: p.brand || 'Produk Kemasan',
    category: p.category || 'Minuman Kemasan',
    size: p.size || '1 Kemasan',
    sugarPerPack: Number(p.sugarPerPack) || 0,
    naturalSugar: Number(p.naturalSugar) || 0,
    addedSugar: Number(p.addedSugar) || 0,
    servingsPerPack: Number(p.servingsPerPack) || 1,
    sugarPerServing: Number(p.sugarPerServing) || Number(p.sugarPerPack) || 0,
    calories: Number(p.calories) || 0,
    fat: Number(p.fat) || 0,
    satFat: Number(p.satFat) || 0,
    carbs: Number(p.carbs) || 0,
    protein: Number(p.protein) || 0,
    sodium: Number(p.sodium) || 0,
    colorBg: p.colorBg || '#F4F7F5',
    colorAccent: p.colorAccent || '#0B3B36',
    bottleType: p.bottleType || 'bottle',
    imageUrl: p.imageUrl || null,
    time: timeStr || getCurrentTimeStr()
  };
}

const appState = {
  isLoggedIn: false,
  authTab: 'login',
  pendingRedirect: null,
  pendingLogItem: null,
  pendingAuthPhoto: null,
  currentPage: 'home',
  soundEnabled: true,
  privateEditOpen: false,
  profilTab: 'catatan',
  user: {
    name: 'Marceline',
    handle: '@marceceel',
    email: 'marceline@kampus.ac.id',
    phone: '0812-3456-7890',
    birthday: '2008-05-14',
    age: 18,
    ageCategory: 'Remaja (13–25 thn)',
    photoUrl: null
  },
  profileQuiz: {
    ageGroup: 'remaja',
    activity: 'cukup',
    goal: 'umum',
    dailyLimit: 50,
    isManual: false
  },
  searchQuery: '',
  selectedPackaging: 'Semua',
  selectedCategory: 'Semua',
  selectedSugarLevel: 'Semua',
  compareIds: [],
  recentlyViewedIds: ['ultra-milk-full-cream', 'teh-pucuk-melati', 'ito-en-oiocha', 'nescafe-ice-black-zero'],
  selectedDateKey: getDateKey(),
  dailyHistory: {},
  chatMessages: [],
  lastScanRegistry: {},
  // Scanner state
  scanMode: 'live',
  cameraRunning: false,
  cameraFacing: 'environment',
  html5QrInstance: null,
  lastBarcodeTime: 0,
  manualPhotoDataUrl: null,
  manualPhotoBarcode: null
};

let lenisInstance = null;
const prefersReducedMotion = Boolean(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

function escapeHtml(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCurrentTimeStr() {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

// Web Audio API Alarm: Volume 75%-85% (0.80) dengan DynamicsCompressor, Durasi Tepat 1,5 Detik
let sharedAudioCtx = null;
function getUnlockedAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playSugarLimitAlarm() {
  if (!appState.soundEnabled) return;
  try {
    const ctx = getUnlockedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    // Master gain di 0.80 (80%, dalam rentang 70%-85%) + compressor agar nyaring tanpa pecah
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.15, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.80, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Pola 4 nada peringatan tegas dengan total durasi tepat 1,50 detik (0.00s s/d 1.50s)
    const now = ctx.currentTime;
    const notes = [
      { freq: 659.25, harm: 1318.50, start: 0.00, dur: 0.28 },  // E5
      { freq: 880.00, harm: 1760.00, start: 0.32, dur: 0.28 },  // A5
      { freq: 783.99, harm: 1567.98, start: 0.64, dur: 0.28 },  // G5
      { freq: 1046.50, harm: 2093.00, start: 0.96, dur: 0.54 }  // C6 -> selesai tepat di 1.50s
    ];

    notes.forEach(n => {
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const noteGain = ctx.createGain();

      oscMain.type = 'triangle';
      oscHarm.type = 'sine';
      oscMain.frequency.setValueAtTime(n.freq, now + n.start);
      oscHarm.frequency.setValueAtTime(n.harm, now + n.start);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.32, now + n.start);

      noteGain.gain.setValueAtTime(0.001, now + n.start);
      noteGain.gain.linearRampToValueAtTime(0.85, now + n.start + 0.025);
      noteGain.gain.setValueAtTime(0.78, now + n.start + Math.max(n.dur - 0.08, 0.04));
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);

      oscMain.connect(noteGain);
      oscHarm.connect(harmGain);
      harmGain.connect(noteGain);
      noteGain.connect(masterGain);

      oscMain.start(now + n.start);
      oscHarm.start(now + n.start);
      oscMain.stop(now + n.start + n.dur + 0.01);
      oscHarm.stop(now + n.start + n.dur + 0.01);
    });
  } catch (err) {
    // Abaikan jika browser membatasi audio
  }
}

function toggleSoundAlert() {
  appState.soundEnabled = !appState.soundEnabled;
  saveSession();
  updateSoundToggleUI();
  showToast(appState.soundEnabled ? 'Notifikasi suara batas gula aktif.' : 'Notifikasi suara dimatikan (mute).', 'info');
}

function updateSoundToggleUI() {
  const onIcon = document.getElementById('icon-sound-on');
  const offIcon = document.getElementById('icon-sound-off');
  const btn = document.getElementById('btn-sound-toggle');
  if (onIcon && offIcon && btn) {
    onIcon.classList.toggle('hidden', !appState.soundEnabled);
    offIcon.classList.toggle('hidden', appState.soundEnabled);
    btn.title = appState.soundEnabled ? 'Suara Peringatan Batas Gula Aktif' : 'Suara Peringatan Dimatikan';
  }
  const badge = document.getElementById('profil-sound-status-badge');
  const profilBtn = document.getElementById('btn-profil-sound-toggle');
  if (badge) {
    badge.textContent = appState.soundEnabled ? 'Aktif' : 'Dimatikan';
    badge.className = appState.soundEnabled
      ? 'px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0'
      : 'px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold shrink-0';
  }
  if (profilBtn) {
    profilBtn.textContent = appState.soundEnabled ? 'Matikan Suara Notifikasi' : 'Aktifkan Suara Notifikasi';
  }
}

function testOverLimitWarning() {
  playSugarLimitAlarm();
  openWaterAlertModal(Math.max(getDayTotalSugar(getDateKey()), 50));
}

function saveSession() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      isLoggedIn: appState.isLoggedIn,
      user: appState.user,
      dailyHistory: appState.dailyHistory,
      profileQuiz: appState.profileQuiz,
      soundEnabled: appState.soundEnabled
    }));
  } catch (err) {
    // Fallback jika kuota penuh (misal foto terlalu besar)
  }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      appState.dailyHistory = createInitialDailyHistory();
      return;
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.isLoggedIn === 'boolean') {
      appState.isLoggedIn = parsed.isLoggedIn;
      if (parsed.user) appState.user = Object.assign({}, appState.user, parsed.user);
      if (parsed.profileQuiz) appState.profileQuiz = Object.assign({}, appState.profileQuiz, parsed.profileQuiz);
      if (typeof parsed.soundEnabled === 'boolean') appState.soundEnabled = parsed.soundEnabled;
      if (parsed.dailyHistory && typeof parsed.dailyHistory === 'object') {
        appState.dailyHistory = parsed.dailyHistory;
      } else {
        appState.dailyHistory = createInitialDailyHistory();
      }
    } else {
      appState.dailyHistory = createInitialDailyHistory();
    }
  } catch (err) {
    appState.dailyHistory = createInitialDailyHistory();
  }
}

// =========================================================================
// 3. MOTION ENGINE (LENIS + GSAP + SCROLLTRIGGER YANG AMAN)
// =========================================================================
function initSmoothScrollAndGSAP() {
  try {
    if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollTrigger);
    }
    // Gunakan native browser scroll agar klik tombol, modal, & trackpad selalu responsif 100%
    lenisInstance = null;
  } catch (err) {
    lenisInstance = null;
  }
}

function pauseSmoothScroll() {
  try {
    if (lenisInstance && typeof lenisInstance.stop === 'function') lenisInstance.stop();
  } catch (err) {}
}

function resumeSmoothScroll() {
  try {
    const modals = ['product-modal', 'auth-guard-modal', 'water-alert-modal'];
    const allHidden = modals.every(id => {
      const el = document.getElementById(id);
      return !el || el.classList.contains('hidden');
    });
    if (allHidden) {
      if (appState.currentPage === 'chat') {
        document.body.style.overflow = 'hidden';
        if (lenisInstance && typeof lenisInstance.stop === 'function') lenisInstance.stop();
      } else {
        document.body.style.overflow = '';
        if (lenisInstance && typeof lenisInstance.start === 'function') lenisInstance.start();
      }
    }
  } catch (err) {}
}

function prepareSplitWords(scope) {
  if (!scope) return;
  scope.querySelectorAll('.split-words').forEach(el => {
    if (el.dataset.splitDone === 'true') return;
    const rawText = el.textContent.trim().replace(/\s+/g, ' ');
    if (!rawText) return;
    el.innerHTML = rawText.split(' ')
      .map(w => `<span class="word-mask"><span class="split-word">${escapeHtml(w)}</span></span>`)
      .join(' ');
    el.dataset.splitDone = 'true';
  });
}

function animatePageEntrance(pageId) {
  try {
    const section = document.getElementById(`page-${pageId}`);
    if (!section) return;
    prepareSplitWords(section);
    if (typeof window.gsap === 'undefined' || prefersReducedMotion) return;

    if (typeof window.ScrollTrigger !== 'undefined') {
      window.ScrollTrigger.getAll().forEach(st => st.kill());
    }

    const targets = section.querySelectorAll(
      '.split-word, .anim-login-card, .anim-login-feature, .anim-hero-meta, .anim-hero-spotlight, .anim-home-ribbon, .anim-cat-card, .anim-showcase-card, .anim-lowsugar-card, .anim-product-card, .anim-scan-panel, .anim-chat-shell, .anim-profil-panel'
    );
    window.gsap.killTweensOf(targets);
    window.gsap.set(targets, { clearProps: 'all' });

    section.querySelectorAll('.split-words').forEach((heading, idx) => {
      const words = heading.querySelectorAll('.split-word');
      if (!words.length) return;
      const inViewNow = heading.tagName === 'H1' || idx === 0 || heading.getBoundingClientRect().top < window.innerHeight * 0.95;
      if (inViewNow || typeof window.ScrollTrigger === 'undefined') {
        window.gsap.from(words, { yPercent: 105, opacity: 0, stagger: 0.038, duration: 0.62, ease: 'power3.out', clearProps: 'all' });
      } else {
        window.gsap.from(words, {
          yPercent: 105, opacity: 0, stagger: 0.038, duration: 0.62, ease: 'power3.out', clearProps: 'all',
          scrollTrigger: { trigger: heading, start: 'top 94%', once: true }
        });
      }
    });

    if (pageId === 'home') {
      const heroMeta = section.querySelectorAll('.anim-hero-meta');
      const heroSpot = section.querySelector('.anim-hero-spotlight');
      const ribbon = section.querySelector('.anim-home-ribbon');
      if (heroMeta.length) window.gsap.from(heroMeta, { y: 14, opacity: 0, stagger: 0.07, duration: 0.52, delay: 0.08, ease: 'power3.out', clearProps: 'all' });
      if (heroSpot) window.gsap.from(heroSpot, { y: 18, opacity: 0, scale: 0.985, duration: 0.6, delay: 0.12, ease: 'power3.out', clearProps: 'all' });
      if (ribbon) window.gsap.from(ribbon, { y: 12, opacity: 0, duration: 0.45, delay: 0.16, ease: 'power3.out', clearProps: 'all' });
      [['.anim-cat-card', '.anim-cats-grid'], ['.anim-lowsugar-card', '.anim-lowsugar-grid']].forEach(([itemSel, grpSel]) => {
        const items = section.querySelectorAll(itemSel);
        const grp = section.querySelector(grpSel);
        if (!items.length || !grp) return;
        const inView = grp.getBoundingClientRect().top < window.innerHeight * 0.96;
        if (inView || typeof window.ScrollTrigger === 'undefined') {
          window.gsap.from(items, { y: 16, opacity: 0, stagger: 0.04, duration: 0.48, delay: 0.12, ease: 'power3.out', clearProps: 'all' });
        } else {
          window.gsap.from(items, {
            y: 16, opacity: 0, stagger: 0.04, duration: 0.48, ease: 'power3.out', clearProps: 'all',
            scrollTrigger: { trigger: grp, start: 'top 94%', once: true }
          });
        }
      });
      section.querySelectorAll('.anim-showcase-card').forEach(card => {
        const inView = card.getBoundingClientRect().top < window.innerHeight * 0.96;
        if (inView || typeof window.ScrollTrigger === 'undefined') {
          window.gsap.from(card, { y: 18, opacity: 0, duration: 0.52, ease: 'power3.out', clearProps: 'all' });
        } else {
          window.gsap.from(card, {
            y: 18, opacity: 0, duration: 0.52, ease: 'power3.out', clearProps: 'all',
            scrollTrigger: { trigger: card, start: 'top 94%', once: true }
          });
        }
      });
    } else if (pageId === 'produk') {
      animateProductCards();
    } else if (pageId === 'scan') {
      const panels = section.querySelectorAll('.anim-scan-panel');
      if (panels.length) window.gsap.from(panels, { y: 16, opacity: 0, stagger: 0.07, duration: 0.5, ease: 'power3.out', clearProps: 'all' });
    } else if (pageId === 'chat') {
      const shell = section.querySelector('.anim-chat-shell');
      if (shell) window.gsap.from(shell, { y: 14, opacity: 0, duration: 0.45, ease: 'power3.out', clearProps: 'all' });
    } else if (pageId === 'profil') {
      const panels = section.querySelectorAll('.anim-profil-panel');
      if (panels.length) window.gsap.from(panels, { y: 16, opacity: 0, stagger: 0.07, duration: 0.5, ease: 'power3.out', clearProps: 'all' });
      renderDailyTracker();
    }

    if (typeof window.ScrollTrigger !== 'undefined') {
      requestAnimationFrame(() => { try { window.ScrollTrigger.refresh(); } catch (err) {} });
    }
  } catch (err) {}
}

function animateProductCards() {
  try {
    const grid = document.getElementById('product-grid');
    if (!grid) return;
    const cards = grid.querySelectorAll('.anim-product-card');
    if (typeof window.gsap === 'undefined' || prefersReducedMotion) return;
    window.gsap.killTweensOf(cards);
    window.gsap.set(cards, { clearProps: 'all' });
    if (cards.length) {
      window.gsap.from(cards, { y: 18, opacity: 0, stagger: { amount: Math.min(cards.length * 0.025, 0.4) }, duration: 0.45, ease: 'power3.out', clearProps: 'all' });
    }
  } catch (err) {}
}

function animateModalOpen(cardEl) {
  if (!cardEl || typeof window.gsap === 'undefined' || prefersReducedMotion) return;
  try {
    window.gsap.fromTo(cardEl, { scale: 0.96, y: 14, opacity: 0 }, { scale: 1, y: 0, opacity: 1, duration: 0.28, ease: 'power3.out', clearProps: 'all' });
  } catch (err) {}
}

// =========================================================================
// 4. HELPER VISUAL, TRAFFIC LIGHT (HIJAU, KUNING, MERAH) & SVG
// =========================================================================
function getSugarStatus(grams) {
  const g = Number(grams) || 0;
  if (g <= 5) {
    return {
      label: 'Hijau — Rendah Gula',
      shortLabel: 'Rendah',
      colorName: 'Hijau',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      darkBadgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      barClass: 'bg-[#059669]',
      textClass: 'text-[#059669]',
      dotClass: 'bg-[#059669]'
    };
  } else if (g <= 15) {
    return {
      label: 'Kuning — Gula Sedang',
      shortLabel: 'Sedang',
      colorName: 'Kuning',
      badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-300',
      darkBadgeClass: 'bg-yellow-400/20 text-yellow-200 border-yellow-300/35',
      barClass: 'bg-[#EAB308]',
      textClass: 'text-[#CA8A04]',
      dotClass: 'bg-[#EAB308]'
    };
  } else {
    return {
      label: 'Merah — Tinggi Gula',
      shortLabel: 'Tinggi',
      colorName: 'Merah',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
      darkBadgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
      barClass: 'bg-[#DC2626]',
      textClass: 'text-[#DC2626]',
      dotClass: 'bg-[#DC2626]'
    };
  }
}

function toTeaspoons(grams) {
  const val = (Number(grams) || 0) / GRAM_PER_TSP;
  return Number.isInteger(val) ? val.toString() : val.toFixed(1).replace('.', ',');
}


function getUserDailyLimit() {
  const val = Number(appState.profileQuiz && appState.profileQuiz.dailyLimit);
  return val >= 5 ? val : DEFAULT_DAILY_LIMIT_GRAM;
}

function calculateAgeFromDOB(dobStr) {
  if (!dobStr) return 20;
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return 20;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return Math.max(0, age);
}

function getHarmonizedAgeInfo(age) {
  if (age <= 20) return { group: 'remaja', label: 'Remaja (13–20 thn)' };
  if (age < 50) return { group: 'dewasa', label: (age >= 30 && age <= 40) ? 'Dewasa Produktif (30–40 thn)' : 'Dewasa (21–49 thn)' };
  return { group: 'lansia', label: 'Lansia (50+ thn)' };
}

function computeRecommendedDailyLimit(ageGroup, activity, goal) {
  if (goal === 'diabetes') {
    return {
      limit: 15,
      reason: 'Mode Ketat (15g/hari) aktif untuk riwayat diabetes/prediabetes agar lonjakan gula cair dari minuman kemasan tetap terkendali.'
    };
  }
  if (goal === 'ketat' || (ageGroup === 'lansia' && activity === 'santai')) {
    return {
      limit: 25,
      reason: 'Mengikuti batas ideal ketat WHO (<5% energi) & AHA untuk kontrol gula darah optimal.'
    };
  }
  if (goal === 'kurangi' || activity === 'santai') {
    return {
      limit: 35,
      reason: 'Pembatasan moderat di bawah batas maksimal untuk mulai mengurangi minuman manis / aktivitas ringan.'
    };
  }
  return {
    limit: 50,
    reason: 'Batas maksimal aman harian Kemenkes RI & WHO untuk pengguna aktif usia remaja & dewasa.'
  };
}

function selectQuizOption(field, val) {
  appState.profileQuiz[field] = val;
  appState.profileQuiz.isManual = false;
  const rec = computeRecommendedDailyLimit(appState.profileQuiz.ageGroup, appState.profileQuiz.activity, appState.profileQuiz.goal);
  appState.profileQuiz.dailyLimit = rec.limit;
  if (field === 'ageGroup') {
    const mapLabel = { remaja: 'Remaja (13–20 thn)', dewasa: 'Dewasa (21–49 / 30–40 thn)', lansia: 'Lansia (50+ thn)' };
    appState.user.ageCategory = mapLabel[val] || 'Remaja (13–25 thn)';
  }
  saveSession();
  syncTargetQuizUI();
  renderDailyTracker();
  renderProducts(false);
  renderHomeLowSugarShelf();
  showToast(`Target harian otomatis diatur ke ${rec.limit}g / hari.`);
}

function setManualDailyLimit(val) {
  const num = parseInt(val, 10);
  if (isNaN(num) || num < 5 || num > 100) return;
  appState.profileQuiz.dailyLimit = num;
  appState.profileQuiz.isManual = true;
  saveSession();
  syncTargetQuizUI();
  renderDailyTracker();
  renderProducts(false);
  renderHomeLowSugarShelf();
  showToast(`Target harian diubah manual ke ${num}g / hari.`);
}

function syncTargetQuizUI() {
  const q = appState.profileQuiz;
  const limit = getUserDailyLimit();
  const rec = computeRecommendedDailyLimit(q.ageGroup, q.activity, q.goal);
  const tspStr = toTeaspoons(limit);

  document.querySelectorAll('.quiz-age-btn').forEach(btn => {
    const active = btn.dataset.val === q.ageGroup;
    btn.className = `quiz-age-btn text-left px-3 py-2 rounded-xl text-xs font-bold border transition-all ${active ? 'bg-[#0B3B36] text-white border-[#0B3B36]' : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B3B36]'}`;
  });
  document.querySelectorAll('.quiz-act-btn').forEach(btn => {
    const active = btn.dataset.val === q.activity;
    btn.className = `quiz-act-btn text-left px-3 py-2 rounded-xl text-xs font-bold border transition-all ${active ? 'bg-[#0B3B36] text-white border-[#0B3B36]' : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B3B36]'}`;
  });
  document.querySelectorAll('.quiz-goal-btn').forEach(btn => {
    const active = btn.dataset.val === q.goal;
    btn.className = `quiz-goal-btn text-left px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${active ? 'bg-[#0B3B36] text-white border-[#0B3B36]' : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B3B36]'}`;
  });

  const pill = document.getElementById('quiz-active-target-pill');
  const head = document.getElementById('quiz-result-headline');
  const reason = document.getElementById('quiz-result-reason');
  const medNote = document.getElementById('diabetes-medical-note');
  const sub = document.getElementById('tracker-limit-subtitle');
  const soundSub = document.getElementById('sound-limit-subtitle');
  const ageBadge = document.getElementById('profil-age-badge');

  if (pill) pill.textContent = `Target Aktif: ${limit}g / hari`;
  if (head) head.textContent = q.isManual
    ? `Target Manual / Anjuran Dokter: ${limit}g / hari (≈ ${tspStr} sdt)`
    : `Rekomendasi Otomatis: ${limit}g / hari (≈ ${tspStr} sdt)`;
  if (reason) reason.textContent = rec.reason;
  if (medNote) medNote.classList.toggle('hidden', q.goal !== 'diabetes');
  if (sub) sub.textContent = `Target harian pribadimu: ${limit}g (≈ ${tspStr} sendok teh)`;
  if (soundSub) soundSub.textContent = `Alarm 1,5 detik berbunyi saat total gula harian mencapai atau melewati ${limit}g.`;
  if (ageBadge) ageBadge.textContent = appState.user.ageCategory || 'Remaja (13–25 thn)';
}

function previewSignupAge() {
  const dob = document.getElementById('auth-birthday')?.value || '';
  const el = document.getElementById('signup-age-preview');
  if (!el) return;
  if (!dob) { el.textContent = ''; return; }
  const age = calculateAgeFromDOB(dob);
  const info = getHarmonizedAgeInfo(age);
  el.textContent = `Terdeteksi otomatis: Usia ${age} thn → ${info.label}`;
}

function toDailyPercent(grams) {
  return Math.round(((Number(grams) || 0) / getUserDailyLimit()) * 100);
}

function getProductById(id) {
  return PRODUCTS.find(p => p.id === id);
}

function getBeverageSVG(product, sizeClass = 'w-16 h-16') {
  const c = product.colorAccent || '#0B3B36';
  const brandStr = product.brand || product.name || 'SC';
  const abbr = brandStr.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

  if (product.bottleType === 'sachet' || product.packagingType === 'sachet') {
    return `
      <svg class="${sizeClass}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M12 10L16 6L20 10L24 6L28 10L32 6L36 10L40 6L44 10L48 6L52 10V54L48 58L44 54L40 58L36 54L32 58L28 54L24 58L20 54L16 58L12 54V10Z" fill="white" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="16" y="16" width="32" height="32" rx="4" fill="${c}" fill-opacity="0.14"/>
        <circle cx="32" cy="32" r="9.5" fill="${c}"/>
        <text x="32" y="35.5" text-anchor="middle" fill="white" font-size="8.5" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(abbr)}</text>
      </svg>`;
  }
  if (product.bottleType === 'carton') {
    return `
      <svg class="${sizeClass}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M18 17L32 7L46 17V54C46 56.2 44.2 58 42 58H22C19.8 58 18 56.2 18 54V17Z" fill="white" stroke="${c}" stroke-width="2.2"/>
        <path d="M18 17H46" stroke="${c}" stroke-width="2.2"/>
        <path d="M32 7V17" stroke="${c}" stroke-width="1.6" stroke-opacity="0.4"/>
        <rect x="21" y="23" width="22" height="24" rx="4" fill="${c}" fill-opacity="0.14"/>
        <circle cx="32" cy="35" r="8" fill="${c}"/>
        <text x="32" y="38.5" text-anchor="middle" fill="white" font-size="8.5" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(abbr)}</text>
      </svg>`;
  }
  if (product.bottleType === 'can') {
    return `
      <svg class="${sizeClass}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="18" y="12" width="28" height="44" rx="6" fill="white" stroke="${c}" stroke-width="2.2"/>
        <path d="M22 12V8.5C22 7.7 22.7 7 23.5 7H40.5C41.3 7 42 7.7 42 8.5V12" stroke="${c}" stroke-width="2.2"/>
        <rect x="20" y="20" width="24" height="28" rx="3" fill="${c}" fill-opacity="0.15"/>
        <circle cx="32" cy="34" r="9" fill="${c}"/>
        <text x="32" y="37.5" text-anchor="middle" fill="white" font-size="8.5" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(abbr)}</text>
      </svg>`;
  }
  if (product.bottleType === 'pouch') {
    return `
      <svg class="${sizeClass}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="27" y="6" width="10" height="6" rx="2" fill="${c}"/>
        <path d="M24 12H40L47 22L45 53C44.8 55.8 42.5 58 39.7 58H24.3C21.5 58 19.2 55.8 19 53L17 22L24 12Z" fill="white" stroke="${c}" stroke-width="2.2"/>
        <path d="M20 27H44L43 47H21L20 27Z" fill="${c}" fill-opacity="0.15"/>
        <circle cx="32" cy="37" r="8" fill="${c}"/>
        <text x="32" y="40.5" text-anchor="middle" fill="white" font-size="8.5" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(abbr)}</text>
      </svg>`;
  }
  return `
    <svg class="${sizeClass}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="26" y="6" width="12" height="6" rx="2" fill="${c}"/>
      <path d="M26 12L20 21V52C20 55.3 22.7 58 26 58H38C41.3 58 44 55.3 44 52V21L38 12H26Z" fill="white" stroke="${c}" stroke-width="2.2"/>
      <rect x="21.5" y="27" width="21" height="19" rx="3" fill="${c}" fill-opacity="0.15"/>
      <circle cx="32" cy="36.5" r="8" fill="${c}"/>
      <text x="32" y="40" text-anchor="middle" fill="white" font-size="8.5" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(abbr)}</text>
    </svg>`;
}


function formatSweetenerText(type) {
  const map = {
    tanpa_pemanis: 'Tanpa Pemanis (Tawar Alami)',
    gula_alami: 'Gula Alami',
    gula_tambahan: 'Gula Tambahan',
    pemanis_non_kalori: 'Pemanis Non-Kalori'
  };
  return map[type] || 'Gula Kemasan';
}

function getProductVisualHtml(product, sizeClass = 'w-20 h-20') {
  const svgFallback = getBeverageSVG(product, sizeClass);
  if (product && product.imageUrl && product.imageUrl !== 'svg_fallback') {
    return `
      <div class="relative inline-flex items-center justify-center">
        <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" class="${sizeClass} object-contain rounded-xl"
          onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');" />
        <div class="hidden">${svgFallback}</div>
      </div>`;
  }
  return svgFallback;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  const bg = type === 'error' ? 'bg-rose-700' : type === 'info' ? 'bg-slate-900' : 'bg-[#0B3B36]';
  const iconSvg = type === 'error'
    ? `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`
    : type === 'info'
      ? `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`
      : `<svg class="w-4 h-4 shrink-0 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

  toast.className = `${bg} text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2.5 pointer-events-auto transition-all duration-300 transform translate-y-2 opacity-0`;
  toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// =========================================================================
// 5. ALUR LOGIN, PRIVASI DATA, FOTO PROFIL & NAVIGASI SPA
// =========================================================================
const PROTECTED_PAGES = []; // Semua menu utama langsung dapat diklik; login tetap tersedia via tombol Masuk

function maskEmail(email) {
  if (!email || !email.includes('@')) return '••••@••••';
  const [userPart, domain] = email.split('@');
  const visible = userPart.slice(0, Math.min(2, userPart.length));
  return `${visible}***@${domain}`;
}

function maskPhone(phone) {
  if (!phone || phone === '-') return 'Belum diisi';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 6) return '••••••';
  return `${digits.slice(0, 4)}-****-${digits.slice(-4)}`;
}

function switchAuthTab(mode) {
  appState.authTab = mode;
  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const title = document.getElementById('auth-form-title');
  const subtitle = document.getElementById('auth-form-subtitle');
  const submitBtn = document.getElementById('auth-submit-btn');
  const photoRow = document.getElementById('auth-photo-row');
  const nameWrap = document.getElementById('auth-name-wrap');
  const nameLabel = document.getElementById('auth-name-label');
  const nameInput = document.getElementById('auth-name');
  const userWrap = document.getElementById('auth-username-wrap');
  const userInput = document.getElementById('auth-username');
  const extraRow = document.getElementById('auth-extra-fields-row');
  if (!tabLogin || !tabSignup) return;

  if (mode === 'login') {
    tabLogin.className = 'flex-1 py-2.5 rounded-xl text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all';
    tabSignup.className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 transition-all';
    if (title) title.textContent = 'Selamat Datang Kembali';
    if (subtitle) subtitle.textContent = 'Masukkan nama/username dan email untuk langsung melanjutkan catatan gulamu.';
    if (submitBtn) submitBtn.textContent = 'Masuk Sekarang';
    if (photoRow) { photoRow.classList.add('hidden'); photoRow.classList.remove('flex'); }
    if (nameWrap) nameWrap.className = 'sm:col-span-2';
    if (nameLabel) nameLabel.innerHTML = 'Nama atau Username <span class="text-rose-600">*</span>';
    if (nameInput) nameInput.placeholder = 'Contoh: Marceline atau @marceceel';
    if (userWrap) userWrap.classList.add('hidden');
    if (userInput) userInput.required = false;
    if (extraRow) { extraRow.classList.add('hidden'); extraRow.classList.remove('grid'); }
  } else {
    tabSignup.className = 'flex-1 py-2.5 rounded-xl text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all';
    tabLogin.className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 transition-all';
    if (title) title.textContent = 'Buat Akun Sugar Check!';
    if (subtitle) subtitle.textContent = 'Lengkapi data akun barumu. Setelah masuk, data sensitif otomatis dirahasiakan.';
    if (submitBtn) submitBtn.textContent = 'Daftar & Mulai Sekarang';
    if (photoRow) { photoRow.classList.remove('hidden'); photoRow.classList.add('flex'); }
    if (nameWrap) nameWrap.className = '';
    if (nameLabel) nameLabel.innerHTML = 'Nama Lengkap <span class="text-rose-600">*</span>';
    if (nameInput) nameInput.placeholder = 'Contoh: Marceline';
    if (userWrap) userWrap.classList.remove('hidden');
    if (userInput) userInput.required = true;
    if (extraRow) { extraRow.classList.remove('hidden'); extraRow.classList.add('grid'); }
  }
}

function handleAuthPhotoSelect(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  readImageAsResizedDataUrl(file, 240, (dataUrl) => {
    appState.pendingAuthPhoto = dataUrl;
    const prev = document.getElementById('auth-photo-preview');
    if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Preview Foto" class="w-full h-full object-cover" />`;
  });
}

function readImageAsResizedDataUrl(file, maxDim, callback) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
        else { w = Math.round((w * maxDim) / h); h = maxDim; }
      }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      callback(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => callback(e.target.result);
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function handleProfilePhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  readImageAsResizedDataUrl(file, 260, (dataUrl) => {
    appState.user.photoUrl = dataUrl;
    saveSession();
    syncUserProfileUI();
    syncTargetQuizUI();
    showToast('Foto profil berhasil diperbarui.');
  });
  event.target.value = '';
}

function removeProfilePhoto() {
  appState.user.photoUrl = null;
  saveSession();
  syncUserProfileUI();
    syncTargetQuizUI();
  showToast('Foto profil dikembalikan ke avatar inisial.', 'info');
}

function completeLogin(userObj) {
  appState.isLoggedIn = true;
  appState.user = userObj;
  appState.privateEditOpen = false;
  saveSession();
  syncUserProfileUI();
    syncTargetQuizUI();
  updateAuthUI();
  initChat();
  closeAuthGuardModal();

  if (appState.pendingLogItem) {
    const pending = appState.pendingLogItem;
    appState.pendingLogItem = null;
    addItemToDailyLog(pending);
  }

  const targetPage = appState.pendingRedirect || 'home';
  appState.pendingRedirect = null;
  navigateTo(targetPage);
  showToast(`Selamat datang di Sugar Check!, ${userObj.name}.`);
}

function handleAuthSubmit(event) {
  event.preventDefault();
  const name = (document.getElementById('auth-name')?.value || '').trim();
  const rawUser = (document.getElementById('auth-username')?.value || '').trim();
  const email = (document.getElementById('auth-email')?.value || '').trim();
  const phone = (document.getElementById('auth-phone')?.value || '').trim() || '-';
  const birthday = (document.getElementById('auth-birthday')?.value || '') || '2008-05-14';

  if (!name || !email) {
    showToast('Mohon lengkapi Nama Lengkap dan Email terlebih dahulu.', 'error');
    return;
  }

  const cleanSlug = (rawUser || name).toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._]/g, '').slice(0, 16);
  const detectedAge = calculateAgeFromDOB(birthday);
  const ageInfo = getHarmonizedAgeInfo(detectedAge);
  appState.profileQuiz.ageGroup = ageInfo.group;
  if (!appState.profileQuiz.isManual) {
    appState.profileQuiz.dailyLimit = computeRecommendedDailyLimit(ageInfo.group, appState.profileQuiz.activity, appState.profileQuiz.goal).limit;
  }
  completeLogin({
    name,
    handle: '@' + (cleanSlug || 'user'),
    email,
    phone,
    birthday,
    age: detectedAge,
    ageCategory: ageInfo.label,
    photoUrl: appState.pendingAuthPhoto || null
  });
  appState.pendingAuthPhoto = null;
}

function loginWithDemoAccount() {
  completeLogin({
    name: 'Marceline',
    handle: '@marceceel',
    email: 'marceline@kampus.ac.id',
    phone: '0812-3456-7890',
    birthday: '2008-05-14',
    photoUrl: appState.user.photoUrl || null
  });
}

function continueAsGuest() {
  appState.isLoggedIn = false;
  appState.pendingRedirect = null;
  appState.pendingLogItem = null;
  saveSession();
  updateAuthUI();
  navigateTo('home');
  showToast('Masuk sebagai Tamu. Login kapan saja untuk akses Scan Live & Gulu AI.', 'info');
}

function handleLogout() {
  stopLiveCamera();
  appState.isLoggedIn = false;
  appState.pendingRedirect = null;
  appState.pendingLogItem = null;
  saveSession();
  updateAuthUI();
  navigateTo('login');
  showToast('Kamu telah keluar dari akun.', 'info');
}

function updateAuthUI() {
  const guestNav = document.getElementById('nav-guest-actions');
  const authNav = document.getElementById('nav-auth-actions');
  const mobileProfil = document.getElementById('mobile-nav-profil');
  const mobileLogin = document.getElementById('mobile-nav-login');
  const mobileLogout = document.getElementById('mobile-nav-logout');

  if (appState.isLoggedIn) {
    guestNav?.classList.add('hidden');
    if (authNav) { authNav.classList.remove('hidden'); authNav.classList.add('flex'); }
    mobileProfil?.classList.remove('hidden');
    mobileLogout?.classList.remove('hidden');
    mobileLogin?.classList.add('hidden');
  } else {
    guestNav?.classList.remove('hidden');
    if (authNav) { authNav.classList.add('hidden'); authNav.classList.remove('flex'); }
    mobileProfil?.classList.add('hidden');
    mobileLogout?.classList.add('hidden');
    mobileLogin?.classList.remove('hidden');
  }
}

function togglePrivateEditMode(isOpen) {
  appState.privateEditOpen = Boolean(isOpen);
  const maskedView = document.getElementById('profile-masked-view');
  const editForm = document.getElementById('profile-private-form');
  if (!maskedView || !editForm) return;
  maskedView.classList.toggle('hidden', appState.privateEditOpen);
  editForm.classList.toggle('hidden', !appState.privateEditOpen);
}

function handleProfileSave(event) {
  event.preventDefault();
  const newName = (document.getElementById('input-name')?.value || '').trim();
  const rawUser = (document.getElementById('input-username')?.value || '').trim();
  const newEmail = (document.getElementById('input-email')?.value || '').trim();
  const newPhone = (document.getElementById('input-phone')?.value || '').trim();
  const newBirthday = document.getElementById('input-birthday')?.value || '';
  if (!newName) return;

  const cleanSlug = (rawUser || newName).toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._]/g, '').slice(0, 16);
  const detectedAge = calculateAgeFromDOB(newBirthday);
  const ageInfo = getHarmonizedAgeInfo(detectedAge);
  appState.profileQuiz.ageGroup = ageInfo.group;
  if (!appState.profileQuiz.isManual) {
    appState.profileQuiz.dailyLimit = computeRecommendedDailyLimit(ageInfo.group, appState.profileQuiz.activity, appState.profileQuiz.goal).limit;
  }
  appState.user = {
    ...appState.user,
    name: newName,
    handle: '@' + (cleanSlug || 'user'),
    email: newEmail,
    phone: newPhone || '-',
    birthday: newBirthday,
    age: detectedAge,
    ageCategory: ageInfo.label
  };

  saveSession();
  syncUserProfileUI();
    syncTargetQuizUI();
  togglePrivateEditMode(false);
  showToast('Profil diperbarui dan data pribadi kembali dikunci.');
}

function renderAvatarEl(el, name, photoUrl) {
  if (!el) return;
  const initial = (name && name.charAt(0).toUpperCase()) || 'U';
  if (photoUrl) {
    el.innerHTML = `<img src="${photoUrl}" alt="${escapeHtml(name)}" class="w-full h-full object-cover" />`;
  } else {
    el.textContent = initial;
  }
}

function syncUserProfileUI() {
  const u = appState.user;
  renderAvatarEl(document.getElementById('nav-avatar'), u.name, u.photoUrl);
  renderAvatarEl(document.getElementById('profile-avatar-lg'), u.name, u.photoUrl);

  const btnRemove = document.getElementById('btn-remove-photo');
  if (btnRemove) btnRemove.classList.toggle('hidden', !u.photoUrl);

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };

  // Home & Navbar: HANYA Nama dan Username (Privasi terjaga!)
  setTxt('nav-user-name', u.name);
  setTxt('nav-user-handle', u.handle);

  // Profil header & tampilan rahasia (masked)
  setTxt('profile-display-name', u.name);
  setTxt('profile-display-handle', u.handle);
  setTxt('masked-name', u.name);
  setTxt('masked-username', u.handle);
  setTxt('masked-email', maskEmail(u.email));
  setTxt('masked-phone', maskPhone(u.phone));
  setTxt('masked-birthday', u.birthday ? '•• / •• / ••••' : 'Belum diisi');

  // Nilai form edit
  setVal('input-name', u.name);
  setVal('input-username', u.handle.replace(/^@/, ''));
  setVal('input-email', u.email);
  setVal('input-phone', u.phone === '-' ? '' : (u.phone || ''));
  setVal('input-birthday', u.birthday || '');
}

function openAuthGuardModal(customMessage) {
  const msgEl = document.getElementById('auth-guard-message');
  if (msgEl) msgEl.textContent = customMessage || 'Login dulu agar catatan gula harianmu dapat tersimpan.';
  const modal = document.getElementById('auth-guard-modal');
  if (modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pauseSmoothScroll();
    animateModalOpen(document.getElementById('auth-guard-card'));
  }
}

function closeAuthGuardModal() {
  document.getElementById('auth-guard-modal')?.classList.add('hidden');
  resumeSmoothScroll();
}

function closeAuthGuardOnBackdrop(event) {
  if (event.target && event.target.id === 'auth-guard-modal') closeAuthGuardModal();
}

function goToLoginFromGuard() {
  closeAuthGuardModal();
  navigateTo('login');
}

function openWaterAlertModal(totalGram) {
  const desc = document.getElementById('water-alert-desc');
  if (desc) {
    const excess = totalGram - getUserDailyLimit();
    const statusPhrase = excess > 0
      ? `melebihi batas harian 50g sebesar <strong>+${excess}g</strong>`
      : `telah <strong>memenuhi batas maksimal harian 50g</strong>`;
    desc.innerHTML = `Total konsumsi gula hari ini mencapai <strong class="text-[#DC2626]">${totalGram}g (≈ ${toTeaspoons(totalGram)} sdt)</strong> — ${statusPhrase}. Sebaiknya hentikan dulu minuman manis kemasan dan <strong>segera minum air putih</strong> untuk menjaga hidrasi tubuh.`;
  }
  const modal = document.getElementById('water-alert-modal');
  if (modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pauseSmoothScroll();
    animateModalOpen(document.getElementById('water-alert-card'));
  }
}

function closeWaterAlertModal() {
  document.getElementById('water-alert-modal')?.classList.add('hidden');
  resumeSmoothScroll();
}

function closeWaterAlertOnBackdrop(event) {
  if (event.target && event.target.id === 'water-alert-modal') closeWaterAlertModal();
}

function updateBottomDockVisibility(pageId) {
  const dock = document.getElementById('produk-bottom-dock');
  if (dock) dock.classList.toggle('hidden', pageId !== 'produk');
}

function openProfilPage(tabName = 'catatan') {
  appState.profilTab = tabName;
  navigateTo('profil');
  switchProfilTab(tabName);
}

function switchProfilTab(tabName) {
  appState.profilTab = tabName;
  const tabCatatan = document.getElementById('profil-tab-catatan');
  const tabAkun = document.getElementById('profil-tab-akun');
  const panelCatatan = document.getElementById('profil-panel-catatan');
  const panelAkun = document.getElementById('profil-panel-akun');
  if (!tabCatatan || !tabAkun || !panelCatatan || !panelAkun) return;

  if (tabName === 'catatan') {
    tabCatatan.className = 'flex-1 px-4 py-2.5 rounded-xl text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all';
    tabAkun.className = 'flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 transition-all';
    panelCatatan.classList.remove('hidden');
    panelAkun.classList.add('hidden');
  } else {
    tabAkun.className = 'flex-1 px-4 py-2.5 rounded-xl text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all';
    tabCatatan.className = 'flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 transition-all';
    panelAkun.classList.remove('hidden');
    panelCatatan.classList.add('hidden');
  }
}

function toggleScanDemoPanel() {
  const acc = document.getElementById('scan-demo-accordion');
  const chev = document.getElementById('scan-demo-chevron');
  const btn = document.getElementById('btn-toggle-scan-demo');
  if (!acc) return;
  const isNowHidden = acc.classList.toggle('hidden');
  if (chev) chev.style.transform = isNowHidden ? 'rotate(0deg)' : 'rotate(180deg)';
  if (btn) btn.setAttribute('aria-expanded', String(!isNowHidden));
}

function toggleLogItemDetail(logId) {
  const detailEl = document.getElementById(`log-detail-${logId}`);
  const chevEl = document.getElementById(`log-chevron-${logId}`);
  if (!detailEl) return;
  const isNowHidden = detailEl.classList.toggle('hidden');
  if (chevEl) chevEl.style.transform = isNowHidden ? 'rotate(0deg)' : 'rotate(180deg)';
}

function navigateTo(pageId) {
  if (!appState.isLoggedIn && PROTECTED_PAGES.includes(pageId)) {
    appState.pendingRedirect = pageId;
    let msg = 'Login dulu agar catatan gula harianmu dapat tersimpan.';
    if (pageId === 'scan') msg = 'Login terlebih dahulu untuk menggunakan pemindai kamera Scan Here.';
    else if (pageId === 'chat') msg = 'Login terlebih dahulu agar Gulu AI dapat membantu analisis kadar gula minumanmu.';
    openAuthGuardModal(msg);
    return;
  }

  // Wajib matikan kamera live saat meninggalkan halaman Scan
  if (appState.currentPage === 'scan' && pageId !== 'scan') {
    stopLiveCamera();
  }

  appState.currentPage = pageId;
  document.querySelectorAll('.page-section').forEach(sec => sec.classList.add('hidden'));
  document.getElementById(`page-${pageId}`)?.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.dataset.nav === pageId;
    btn.className = active
      ? 'nav-btn btn-tactile px-4 py-2 rounded-xl text-sm font-bold bg-[#E6F4F1] text-[#0B3B36] flex items-center gap-2'
      : 'nav-btn btn-tactile px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2';
  });

  document.querySelectorAll('.nav-btn-mobile').forEach(btn => {
    const active = btn.dataset.nav === pageId;
    btn.className = active
      ? 'nav-btn-mobile w-full text-left px-4 py-2.5 rounded-xl text-sm font-bold bg-[#E6F4F1] text-[#0B3B36]'
      : 'nav-btn-mobile w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50';
  });

  const appMain = document.getElementById('app-main');
  if (pageId === 'chat') {
    if (appMain) appMain.className = 'flex-1 w-full p-0 m-0 max-w-none overflow-hidden';
    document.body.classList.add('chat-mode-lock');
    document.body.style.overflow = 'hidden';
    pauseSmoothScroll();
    window.scrollTo(0, 0);
  } else {
    const bottomPad = pageId === 'produk' ? 'pb-28 md:pb-12' : 'pb-12';
    if (appMain) appMain.className = `flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 ${bottomPad}`;
    document.body.classList.remove('chat-mode-lock');
    document.body.style.overflow = '';
    resumeSmoothScroll();
    try {
      if (lenisInstance && typeof lenisInstance.scrollTo === 'function') lenisInstance.scrollTo(0, { immediate: true });
      else window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) { window.scrollTo(0, 0); }
  }

  updateBottomDockVisibility(pageId);
  animatePageEntrance(pageId);

  if (pageId === 'chat') {
    requestAnimationFrame(() => scrollChatSmart(false));
  }
}

function toggleMobileMenu(forceState) {
  const menu = document.getElementById('mobile-menu');
  if (!menu) return;
  if (typeof forceState === 'boolean') menu.classList.toggle('hidden', !forceState);
  else menu.classList.toggle('hidden');
}

function goToCategory(category) {
  appState.selectedCategory = category;
  appState.selectedSugarLevel = 'Semua';
  appState.searchQuery = '';
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  renderPackagingFilters();
    renderCategoryFilters();
  renderSugarLevelFilters();
  renderProducts(false);
  navigateTo('produk');
}

// =========================================================================
// 6. HALAMAN PRODUK: 177 PRODUK, 10 KATEGORI & PERBANDINGAN DETAIL MAKS 6
// =========================================================================
const HOME_LOW_SUGAR_IDS = [
  'ito-en-oiocha',
  'almond-unsweetened-137',
  'vsoy-unsweetened',
  'air-kelapa-murni-200'
];

function renderHomeLowSugarShelf() {
  const container = document.getElementById('home-low-sugar-shelf');
  if (!container) return;

  const items = HOME_LOW_SUGAR_IDS.map(getProductById).filter(Boolean);
  container.innerHTML = items.map(p => {
    const isCompared = appState.compareIds.includes(p.id);
    const tspText = p.sugarPerPack === 0 ? '0 sdt' : `≈ ${toTeaspoons(p.sugarPerPack)} sdt`;
    return `
      <div class="anim-lowsugar-card card-interactive group bg-white rounded-3xl border ${isCompared ? 'border-[#0B3B36] ring-2 ring-[#0B3B36]/15' : 'border-slate-200/90 hover:border-[#0B3B36]/40'} shadow-sm flex flex-col justify-between overflow-hidden">
        <div class="p-5 pb-3 flex flex-col items-center justify-center" style="background: linear-gradient(180deg, ${p.colorBg} 0%, #FFFFFF 100%)">
          <div class="w-full flex items-center justify-end mb-1">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span class="w-2 h-2 rounded-full bg-[#059669]"></span>
              <span>${p.sugarPerPack}g Gula</span>
            </span>
          </div>
          <div class="my-1 bottle-float cursor-pointer" onclick="openProductDetail('${p.id}')">
            ${getProductVisualHtml(p, 'w-20 h-20')}
          </div>
        </div>

        <div class="px-5 pb-5 space-y-4 flex-1 flex flex-col justify-between">
          <div class="space-y-1.5">
            <div class="text-xs font-semibold text-[#0F766E]">${escapeHtml(p.brand)} &bull; ${escapeHtml(p.size)}</div>
            <h3 class="font-display font-bold text-slate-900 text-base leading-snug line-clamp-1">${escapeHtml(p.name)}</h3>
            <div class="flex items-center justify-between text-xs text-slate-600 pt-1">
              <span class="font-bold text-[#059669]">${tspText}</span>
              <span>${p.calories} kkal</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="openProductDetail('${p.id}')" class="btn-tactile min-h-[40px] px-3 py-2 rounded-xl bg-[#0B3B36] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold">
              Detail
            </button>
            <button type="button" onclick="compareFromHome('${p.id}')" class="btn-tactile min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border ${
              isCompared
                ? 'bg-[#E6F4F1] text-[#0B3B36] border-[#0B3B36]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B3B36] hover:text-[#0B3B36]'
            }">
              ${isCompared ? 'Dipilih ✓' : 'Bandingkan'}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function compareFromHome(productId) {
  if (!appState.compareIds.includes(productId)) {
    if (appState.compareIds.length >= MAX_COMPARE_ITEMS) {
      showToast(`Maksimal ${MAX_COMPARE_ITEMS} produk untuk dibandingkan sekaligus.`, 'info');
    } else {
      appState.compareIds.push(productId);
    }
  }
  renderProducts(false);
  renderComparePanel();
  renderHomeLowSugarShelf();
  navigateTo('produk');
  requestAnimationFrame(() => {
    const panel = document.getElementById('compare-panel');
    if (panel && !panel.classList.contains('hidden')) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}


function renderPackagingFilters() {
  const container = document.getElementById('packaging-filters');
  if (!container) return;
  container.innerHTML = PACKAGING_TYPES.map(pk => {
    const isActive = appState.selectedPackaging === pk.id;
    return `
      <button type="button" onclick="selectPackaging('${pk.id}')"
        class="btn-tactile whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border ${
          isActive
            ? 'bg-[#0B3B36] text-white border-[#0B3B36] shadow-sm'
            : 'bg-[#F8FAF9] text-slate-600 border-slate-200 hover:border-[#0B3B36] hover:text-[#0B3B36]'
        }">
        ${escapeHtml(pk.label)}
      </button>
    `;
  }).join('');
}

function selectPackaging(pkgId) {
  appState.selectedPackaging = pkgId;
  renderPackagingFilters();
  renderProducts(true);
}

function renderCategoryFilters() {
  const container = document.getElementById('category-filters');
  if (!container) return;
  container.innerHTML = CATEGORIES.map(cat => {
    const isActive = appState.selectedCategory === cat;
    const safeCat = cat.replace(/'/g, "\\'");
    return `
      <button type="button" onclick="selectCategory('${safeCat}')"
        class="btn-tactile whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border ${
          isActive
            ? 'bg-[#0B3B36] text-white border-[#0B3B36] shadow-sm'
            : 'bg-[#F8FAF9] text-slate-600 border-slate-200 hover:border-[#0B3B36] hover:text-[#0B3B36]'
        }">
        ${escapeHtml(cat)}
      </button>
    `;
  }).join('');
}

function renderSugarLevelFilters() {
  const container = document.getElementById('sugar-level-filters');
  if (!container) return;
  container.innerHTML = SUGAR_LEVELS.map(lvl => {
    const isActive = appState.selectedSugarLevel === lvl.id;
    return `
      <button type="button" onclick="selectSugarLevel('${lvl.id}')"
        class="btn-tactile whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
          isActive
            ? 'bg-[#E6F4F1] text-[#0B3B36] border-[#0B3B36]'
            : 'bg-white text-slate-600 border-slate-200 hover:border-[#0B3B36]'
        }">
        ${lvl.dotColor ? `<span class="w-2 h-2 rounded-full ${lvl.dotColor}"></span>` : ''}
        <span>${escapeHtml(lvl.label)}</span>
      </button>
    `;
  }).join('');
}

function selectCategory(cat) {
  appState.selectedCategory = cat;
  renderPackagingFilters();
    renderCategoryFilters();
  renderProducts(true);
}

function selectSugarLevel(levelId) {
  appState.selectedSugarLevel = levelId;
  renderSugarLevelFilters();
  renderProducts(true);
}

function handleSearch(val) {
  appState.searchQuery = String(val || '').trim().toLowerCase();
  renderProducts(true);
}

function resetFilters() {
  appState.selectedPackaging = 'Semua';
  renderPackagingFilters();
  appState.selectedCategory = 'Semua';
  appState.selectedSugarLevel = 'Semua';
  appState.searchQuery = '';
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  renderPackagingFilters();
    renderCategoryFilters();
  renderSugarLevelFilters();
  renderProducts(true);
}

function renderProducts(shouldAnimate = false) {
  const grid = document.getElementById('product-grid');
  const empty = document.getElementById('product-empty');
  const countLabel = document.getElementById('product-count-label');
  if (!grid || !empty) return;

  const limit = getUserDailyLimit();
  const filtered = PRODUCTS.filter(p => {
    const matchPkg = appState.selectedPackaging === 'Semua' || p.packagingType === appState.selectedPackaging;
    const matchCat = appState.selectedCategory === 'Semua' || p.category === appState.selectedCategory;
    const statusShort = getSugarStatus(p.sugarPerPack).shortLabel;
    const matchLevel = appState.selectedSugarLevel === 'Semua' || statusShort === appState.selectedSugarLevel;
    const matchSearch = !appState.searchQuery ||
      p.name.toLowerCase().includes(appState.searchQuery) ||
      p.brand.toLowerCase().includes(appState.searchQuery) ||
      p.category.toLowerCase().includes(appState.searchQuery) ||
      (p.searchKeywords && p.searchKeywords.toLowerCase().includes(appState.searchQuery));
    return matchPkg && matchCat && matchLevel && matchSearch;
  });

  if (countLabel) countLabel.textContent = `Menampilkan ${filtered.length} dari ${PRODUCTS.length} produk`;

  if (filtered.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  grid.innerHTML = filtered.map(p => {
    const status = getSugarStatus(p.sugarPerPack);
    const pct = toDailyPercent(p.sugarPerPack);
    const barWidth = Math.min(pct, 100);
    const isCompared = appState.compareIds.includes(p.id);

    return `
      <div class="anim-product-card card-interactive group bg-white rounded-3xl border ${isCompared ? 'border-[#0B3B36] ring-2 ring-[#0B3B36]/15' : 'border-slate-200/90 hover:border-[#0B3B36]/40'} shadow-sm flex flex-col justify-between overflow-hidden">
        <div class="relative px-5 pt-4 pb-3 flex flex-col items-center justify-center" style="background: linear-gradient(180deg, ${p.colorBg} 0%, #FFFFFF 100%)">
          <div class="w-full flex items-center justify-between gap-1.5 mb-1">
            <span class="px-2 py-0.5 rounded-lg bg-white/90 border border-slate-200/80 text-[11px] font-bold text-[#0B3B36]">${p.packagingType === 'sachet' ? 'Saset' : 'Siap Minum'}</span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${status.badgeClass}">
              <span class="w-2 h-2 rounded-full ${status.dotClass}"></span>
              <span>${status.shortLabel}</span>
            </span>
          </div>
          <div class="my-1 bottle-float cursor-pointer" onclick="openProductDetail('${p.id}')">
            ${getProductVisualHtml(p, 'w-20 h-20')}
          </div>
        </div>

        <div class="px-5 pb-5 space-y-4 flex-1 flex flex-col justify-between">
          <div class="space-y-3">
            <div>
              <div class="text-xs font-semibold text-[#0F766E]">${escapeHtml(p.brand)} &bull; ${escapeHtml(p.size)}</div>
              <h3 class="font-display font-bold text-slate-900 text-base leading-snug mt-0.5 line-clamp-1">${escapeHtml(p.name)}</h3>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-baseline justify-between gap-2">
                <div class="flex items-baseline gap-1.5">
                  <span class="font-display text-2xl font-extrabold ${status.textClass}">${p.sugarPerPack}g</span>
                  <span class="text-xs font-semibold text-slate-500">≈ ${toTeaspoons(p.sugarPerPack)} sdt</span>
                </div>
                <span class="text-xs font-bold ${status.textClass}">${pct}% / 50g</span>
              </div>
              <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${status.barClass} rounded-full" style="width: ${barWidth}%"></div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button type="button" onclick="openProductDetail('${p.id}')" class="btn-tactile min-h-[42px] px-3 py-2 rounded-xl bg-[#0B3B36] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold">
              Detail
            </button>
            <button type="button" onclick="toggleCompare('${p.id}')" class="btn-tactile min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border ${
              isCompared
                ? 'bg-[#E6F4F1] text-[#0B3B36] border-[#0B3B36]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B3B36] hover:text-[#0B3B36]'
            }">
              ${isCompared ? 'Dipilih ✓' : 'Bandingkan'}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (shouldAnimate && appState.currentPage === 'produk') animateProductCards();
}

// Bandingkan Maksimal 6 Produk Secara Detail
function toggleCompare(productId) {
  const idx = appState.compareIds.indexOf(productId);
  if (idx > -1) {
    appState.compareIds.splice(idx, 1);
  } else {
    if (appState.compareIds.length >= MAX_COMPARE_ITEMS) {
      showToast(`Maksimal ${MAX_COMPARE_ITEMS} produk untuk dibandingkan sekaligus. Hapus salah satu dulu.`, 'info');
      return;
    }
    appState.compareIds.push(productId);
  }
  renderProducts(false);
  renderComparePanel();
  renderHomeLowSugarShelf();
}

function clearComparison() {
  appState.compareIds = [];
  renderProducts(false);
  renderComparePanel();
  renderHomeLowSugarShelf();
}

function quickCompareDemo() {
  appState.compareIds = ['ito-en-oiocha', 'vsoy-unsweetened', 'hydro-coco-250', 'teh-pucuk-melati'];
  renderProducts(false);
  renderComparePanel();
  const panel = document.getElementById('compare-panel');
  if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderComparePanel() {
  const panel = document.getElementById('compare-panel');
  const content = document.getElementById('compare-content');
  const counterBadge = document.getElementById('compare-counter-badge');
  if (!panel || !content) return;

  if (appState.compareIds.length === 0) {
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');
  if (counterBadge) counterBadge.textContent = `${appState.compareIds.length} / ${MAX_COMPARE_ITEMS} Terpilih`;

  const selected = appState.compareIds.map(getProductById).filter(Boolean);
  const chipsHtml = `
    <div class="flex flex-wrap gap-2">
      ${selected.map(p => `
        <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-xs font-bold text-slate-800">
          <span>${escapeHtml(p.name)} (${p.sugarPerPack}g)</span>
          <button type="button" onclick="toggleCompare('${p.id}')" class="text-slate-400 hover:text-rose-600 font-bold" aria-label="Hapus">×</button>
        </span>
      `).join('')}
    </div>
  `;

  if (selected.length === 1) {
    content.innerHTML = `
      ${chipsHtml}
      <div class="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200/80 text-xs sm:text-sm text-slate-600">
        Pilih minimal <strong>1 produk lagi</strong> (hingga total 6 produk) dari katalog di bawah untuk melihat tabel perbandingan nutrisi lengkap dan peringkat produk paling aman.
      </div>
    `;
    return;
  }

  // Urutkan dari gula terendah (paling aman) ke tertinggi
  const ranked = [...selected].sort((a, b) => a.sugarPerPack - b.sugarPerPack || a.calories - b.calories);
  const safest = ranked[0];
  const highest = ranked[ranked.length - 1];
  const maxSugar = Math.max(highest.sugarPerPack, 1);
  const diffGram = highest.sugarPerPack - safest.sugarPerPack;
  const avgSugar = (selected.reduce((s, p) => s + p.sugarPerPack, 0) / selected.length).toFixed(1).replace('.', ',');
  const zeroAddedCount = selected.filter(p => p.addedSugar === 0).length;

  content.innerHTML = `
    ${chipsHtml}

    <!-- Peringkat Visual Kadar Gula (Teraman → Tertinggi) -->
    <div class="space-y-2.5">
      <div class="text-xs font-bold uppercase tracking-wider text-slate-500">Peringkat Paling Aman ke Tertinggi Gula</div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${ranked.map((p, idx) => {
          const st = getSugarStatus(p.sugarPerPack);
          const relWidth = p.sugarPerPack === 0 ? 4 : Math.max(Math.round((p.sugarPerPack / maxSugar) * 100), 8);
          return `
            <div class="p-4 rounded-2xl bg-[#F8FAF9] border ${idx === 0 ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200/80'} space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-6 h-6 rounded-lg ${idx === 0 ? 'bg-[#059669] text-white' : 'bg-slate-200 text-slate-700'} text-xs font-extrabold flex items-center justify-center shrink-0">#${idx + 1}</span>
                  <div class="min-w-0">
                    <div class="text-xs font-bold uppercase text-[#0F766E] truncate">${escapeHtml(p.brand)} &bull; ${escapeHtml(p.category)}</div>
                    <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(p.name)}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-xs font-bold border shrink-0 ${st.badgeClass}">${st.shortLabel}</span>
              </div>
              <div class="space-y-1">
                <div class="flex justify-between text-xs font-semibold">
                  <span class="${st.textClass} font-extrabold">${p.sugarPerPack}g <span class="font-normal text-slate-500">(≈ ${toTeaspoons(p.sugarPerPack)} sdt)</span></span>
                  <span class="text-slate-500">${toDailyPercent(p.sugarPerPack)}% / 50g</span>
                </div>
                <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div class="h-full ${st.barClass} rounded-full" style="width:${relWidth}%"></div>
                </div>
              </div>
              <div class="text-xs text-slate-500 flex justify-between">
                <span>${p.calories} kkal</span>
                <span>Tambahan: <strong>${p.addedSugar}g</strong></span>
                <span>Lemak: ${p.fat}g</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Tabel Perbandingan Nutrisi Lengkap -->
    <div class="space-y-2">
      <div class="text-xs font-bold uppercase tracking-wider text-slate-500">Tabel Perbandingan Detail Label Gizi (Per Kemasan)</div>
      <div class="overflow-x-auto rounded-2xl border border-slate-200">
        <table class="w-full text-left text-xs border-collapse min-w-[680px]">
          <thead>
            <tr class="bg-[#0B3B36] text-white">
              <th class="py-3 px-3.5 font-bold">Parameter Gizi</th>
              ${ranked.map((p, i) => `<th class="py-3 px-3 font-bold">#${i + 1} ${escapeHtml(p.name)}<div class="text-xs font-normal text-teal-200">${escapeHtml(p.brand)} (${escapeHtml(p.size)})</div></th>`).join('')}
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 bg-white">
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Status Warna</td>
              ${ranked.map(p => { const st = getSugarStatus(p.sugarPerPack); return `<td class="py-2.5 px-3"><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border ${st.badgeClass}"><span class="w-1.5 h-1.5 rounded-full ${st.dotClass}"></span>${st.colorName}</span></td>`; }).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Total Gula / Kemasan</td>
              ${ranked.map(p => { const st = getSugarStatus(p.sugarPerPack); return `<td class="py-2.5 px-3 font-extrabold ${st.textClass}">${p.sugarPerPack}g (≈ ${toTeaspoons(p.sugarPerPack)} sdt)</td>`; }).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">% Batas Harian (50g)</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 font-semibold text-slate-800">${toDailyPercent(p.sugarPerPack)}%</td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Gula Alami vs Tambahan</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 text-slate-600">Alami ${p.naturalSugar}g &bull; <strong class="${p.addedSugar > 0 ? 'text-rose-700' : 'text-emerald-700'}">Tambahan ${p.addedSugar}g</strong></td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Energi / Kalori</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 font-semibold text-slate-800">${p.calories} kkal</td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Lemak Total (Jenuh)</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 text-slate-600">${p.fat}g (${p.satFat}g jenuh)</td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Karbohidrat / Protein</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 text-slate-600">Karbo ${p.carbs}g &bull; Protein ${p.protein}g</td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Natrium (Garam)</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 text-slate-600">${p.sodium} mg</td>`).join('')}
            </tr>
            <tr>
              <td class="py-2.5 px-3.5 font-semibold text-slate-700 bg-[#F8FAF9]">Takaran Saji</td>
              ${ranked.map(p => `<td class="py-2.5 px-3 text-slate-600">${p.servingsPerPack} sajian (${p.sugarPerServing}g/sajian)</td>`).join('')}
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Kesimpulan Analisis Mendalam -->
    <div class="p-4 sm:p-5 rounded-2xl bg-[#F4F7F5] border border-emerald-200 text-xs sm:text-sm text-slate-800 space-y-2 leading-relaxed">
      <div class="font-display font-bold text-[#0B3B36] flex items-center gap-2">
        <svg class="w-4 h-4 text-[#059669]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9 12l2 2 4-4"></path></svg>
        <span>Kesimpulan Analisis Perbandingan (${selected.length} Produk)</span>
      </div>
      <p>
        <strong>Pilihan Paling Aman (#1):</strong> <strong>${escapeHtml(safest.name)} (${escapeHtml(safest.brand)})</strong> dengan total gula <strong>${safest.sugarPerPack}g</strong> (≈ ${toTeaspoons(safest.sugarPerPack)} sdt, ${safest.calories} kkal, gula tambahan ${safest.addedSugar}g).
      </p>
      <p>
        <strong>Selisih Terbesar:</strong> Memilih <strong>${escapeHtml(safest.name)}</strong> dibanding <strong>${escapeHtml(highest.name)}</strong> (${highest.sugarPerPack}g) menghemat <strong>${diffGram}g gula (≈ ${toTeaspoons(diffGram)} sendok teh)</strong> dan <strong>${Math.max(highest.calories - safest.calories, 0)} kkal</strong>. Rata-rata gula dari ${selected.length} minuman yang dibandingkan adalah <strong>${avgSugar}g</strong>, dengan <strong>${zeroAddedCount} produk</strong> bebas gula tambahan.
      </p>
    </div>
  `;
}

function addRecentlyViewed(productId) {
  appState.recentlyViewedIds = [productId, ...appState.recentlyViewedIds.filter(id => id !== productId)].slice(0, 4);
  renderRecentlyViewed();
}

function renderRecentlyViewed() {
  const container = document.getElementById('recently-viewed-list');
  if (!container) return;
  container.innerHTML = appState.recentlyViewedIds.map(id => {
    const p = getProductById(id);
    if (!p) return '';
    const st = getSugarStatus(p.sugarPerPack);
    return `
      <button type="button" onclick="openProductDetail('${p.id}')" class="w-full flex items-center justify-between gap-2 p-2.5 rounded-2xl hover:bg-[#F8FAF9] border border-transparent hover:border-slate-200 transition-all text-left">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background-color:${p.colorBg}">
            ${getBeverageSVG(p, 'w-8 h-8')}
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-slate-800 truncate">${escapeHtml(p.name)}</div>
            <div class="text-xs text-slate-500">${escapeHtml(p.brand)} &bull; ${p.sugarPerPack}g</div>
          </div>
        </div>
        <span class="w-2.5 h-2.5 rounded-full ${st.dotClass} shrink-0"></span>
      </button>
    `;
  }).join('');
}

function cosineSimilarity7D(vA, vB) {
  if (!Array.isArray(vA) || !Array.isArray(vB) || vA.length !== vB.length) return 0;
  let dot = 0, nA = 0, nB = 0;
  for (let i = 0; i < vA.length; i++) {
    dot += vA[i] * vB[i];
    nA += vA[i] * vA[i];
    nB += vB[i] * vB[i];
  }
  return (!nA || !nB) ? 0 : dot / (Math.sqrt(nA) * Math.sqrt(nB));
}

function getLowSugarRecommendations(category, excludeId = null, limit = 3) {
  const sourceProd = excludeId ? getProductById(excludeId) : null;
  const isDiabetesMode = appState.profileQuiz && appState.profileQuiz.goal === 'diabetes';

  let candidates = PRODUCTS.filter(p => {
    if (p.id === excludeId) return false;
    if (isDiabetesMode) return p.diabeticSafe === 'Ya';
    return p.sugarPerPack <= 5;
  });

  if (!candidates.length) {
    candidates = PRODUCTS.filter(p => p.id !== excludeId && p.sugarPerPack <= 5);
  }

  const scored = candidates.map(c => {
    let score = sourceProd && sourceProd.featureVector7D ? cosineSimilarity7D(sourceProd.featureVector7D, c.featureVector7D) : 0;
    if (c.category === category) score += 0.45;
    if (sourceProd && c.packagingType === sourceProd.packagingType) score += 0.30;
    if (c.sweetenerType === 'tanpa_pemanis') score += 0.12;
    score -= (c.sugarPerPack * 0.02);
    return { item: c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(x => x.item);
}

// Modal Detail Produk — Tabel Nutrisi Lengkap + Rekomendasi Rendah Gula Kategori Sama
function openProductDetail(productId) {
  const p = getProductById(productId);
  if (!p) return;

  addRecentlyViewed(productId);
  const st = getSugarStatus(p.sugarPerPack);
  const pct = toDailyPercent(p.sugarPerPack);
  const alternatives = getLowSugarRecommendations(p.category, p.id, 2);

  const modalContent = document.getElementById('modal-content');
  if (!modalContent) return;

  modalContent.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12">
      <div class="lg:col-span-7 p-6 sm:p-8 space-y-5 order-2 lg:order-1">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-bold uppercase tracking-wider text-[#0F766E]">${escapeHtml(p.brand)} &bull; ${escapeHtml(p.category)} &bull; ${p.packagingType === "sachet" ? "SASET SEDUH" : "SIAP MINUM"}</div>
            <h2 class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight mt-0.5">${escapeHtml(p.name)}</h2>
          </div>
          <button type="button" onclick="closeProductModal()" class="hidden lg:flex p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(p.summary)}</p>

        <!-- Nutrition Facts Lengkap -->
        <div>
          <div class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Tabel Nilai Gizi Lengkap (Per Kemasan ${escapeHtml(p.size)})</div>
          <div class="grid grid-cols-3 sm:grid-cols-4 gap-2">
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5 text-center">
              <div class="font-display text-lg font-extrabold ${st.textClass}">${p.sugarPerPack}g</div>
              <div class="text-xs font-semibold text-slate-500">Total Gula</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5 text-center">
              <div class="font-display text-lg font-extrabold text-slate-900">≈ ${toTeaspoons(p.sugarPerPack)}</div>
              <div class="text-xs font-semibold text-slate-500">Sendok Teh</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5 text-center">
              <div class="font-display text-lg font-extrabold text-slate-900">${p.calories}</div>
              <div class="text-xs font-semibold text-slate-500">Kalori (kkal)</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5 text-center">
              <div class="font-display text-lg font-extrabold ${st.textClass}">${pct}%</div>
              <div class="text-xs font-semibold text-slate-500">Batas ${getUserDailyLimit()}g</div>
            </div>
            <div class="bg-[#F8FAF9] border border-slate-200/80 rounded-2xl p-2.5 text-center">
              <div class="font-display text-sm font-extrabold text-slate-800">${p.fat}g</div>
              <div class="text-xs text-slate-500">Lemak (${p.satFat}g jenuh)</div>
            </div>
            <div class="bg-[#F8FAF9] border border-slate-200/80 rounded-2xl p-2.5 text-center">
              <div class="font-display text-sm font-extrabold text-slate-800">${p.carbs}g</div>
              <div class="text-xs text-slate-500">Karbohidrat</div>
            </div>
            <div class="bg-[#F8FAF9] border border-slate-200/80 rounded-2xl p-2.5 text-center">
              <div class="font-display text-sm font-extrabold text-slate-800">${p.protein}g</div>
              <div class="text-xs text-slate-500">Protein</div>
            </div>
            <div class="bg-[#F8FAF9] border border-slate-200/80 rounded-2xl p-2.5 text-center">
              <div class="font-display text-sm font-extrabold text-slate-800">${p.sodium}mg</div>
              <div class="text-xs text-slate-500">Natrium</div>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <div class="p-3.5 rounded-2xl bg-[#F4F7F5] border border-slate-200/80">
            <div class="text-xs font-bold text-[#0B3B36] mb-1">Takaran Saji (${p.servingsPerPack} sajian &times; ${p.sugarPerServing}g)</div>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(p.servingNote)}</p>${p.servingSizeGuide ? `<p class="text-xs font-semibold text-[#0F766E] mt-1">Panduan saji: ${escapeHtml(p.servingSizeGuide)}</p>` : ""}
          </div>
          <div class="p-3.5 rounded-2xl bg-[#FEF9EC] border border-amber-200/60">
            <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1"><span class="text-xs font-bold text-slate-900">Gula Alami (${p.naturalSugar}g) vs Tambahan (${p.addedSugar}g)</span><span class="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-[11px] font-bold text-amber-900">${escapeHtml(formatSweetenerText(p.sweetenerType))}</span></div>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(p.sugarTypeNote)}</p>${p.labelAlert ? `<p class="text-xs font-semibold text-amber-900 mt-1.5">⚠ ${escapeHtml(p.labelAlert)}</p>` : ""}
          </div>
        </div>

        ${alternatives.length > 0 ? `
          <div class="space-y-2">
            <div class="text-xs font-bold text-slate-700">Rekomendasi Lebih Rendah Gula (Kategori ${escapeHtml(p.category)})</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${alternatives.map(alt => `
                <button type="button" onclick="openProductDetail('${alt.id}')" class="btn-tactile flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:border-[#0B3B36] bg-white text-left">
                  <div class="min-w-0 pr-2">
                    <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(alt.name)}</div>
                    <div class="text-xs text-[#059669] font-semibold">${escapeHtml(alt.brand)} &bull; ${alt.sugarPerPack}g (≈ ${toTeaspoons(alt.sugarPerPack)} sdt)</div>
                  </div>
                  <svg class="w-4 h-4 text-[#0B3B36] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button type="button" onclick="addProductIdToDailyLog('${p.id}')" class="btn-tactile flex-1 py-3 px-4 rounded-2xl bg-[#0B3B36] hover:bg-[#115E59] text-white font-bold text-xs sm:text-sm">
            + Tambah ke Catatan Hari Ini
          </button>
          <button type="button" onclick="askGuluAboutProduct('${p.id}')" class="btn-tactile py-3 px-4 rounded-2xl bg-[#F4F7F5] hover:bg-[#E6F4F1] border border-slate-200 text-[#0B3B36] font-bold text-xs sm:text-sm flex items-center justify-center gap-2">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            <span>Tanya Gulu</span>
          </button>
        </div>
      </div>

      <div class="lg:col-span-5 bg-gradient-to-br from-[#0B3B36] via-[#0F4F48] to-[#115E59] text-white p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden order-1 lg:order-2">
        <div class="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-teal-300/15 blur-2xl pointer-events-none"></div>
        <div class="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-emerald-300/10 blur-2xl pointer-events-none"></div>
        <div class="relative flex items-center justify-between">
          <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${st.darkBadgeClass}">
            <span class="w-2 h-2 rounded-full ${st.dotClass}"></span>
            <span>${st.label}</span>
          </span>
          <button type="button" onclick="closeProductModal()" class="lg:hidden p-2 rounded-xl bg-white/10 text-white hover:bg-white/20" aria-label="Tutup">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="relative py-8 flex flex-col items-center justify-center">
          <div class="bottle-hero-shadow">${getProductVisualHtml(p, 'w-40 h-40 sm:w-44 sm:h-44')}</div>
        </div>
        <div class="relative flex items-end justify-between border-t border-white/15 pt-4">
          <div>
            <div class="text-xs uppercase tracking-wider text-teal-200/80 font-semibold">Isi Bersih</div>
            <div class="font-display text-2xl font-extrabold text-white">${escapeHtml(p.size)}</div>
          </div>
          <div class="text-right">
            <div class="text-xs uppercase tracking-wider text-teal-200/80 font-semibold">Kalori Total</div>
            <div class="text-sm font-bold text-teal-50">${p.calories} kkal &bull; ${p.servingsPerPack} Sajian</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const modal = document.getElementById('product-modal');
  if (modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pauseSmoothScroll();
    animateModalOpen(document.getElementById('product-modal-card'));
  }
}

function closeProductModal() {
  document.getElementById('product-modal')?.classList.add('hidden');
  resumeSmoothScroll();
}

function closeModalOnBackdrop(event) {
  if (event.target && event.target.id === 'product-modal') closeProductModal();
}

// =========================================================================

// 7. SCANNER LIVE KAMERA, FOTO KAMERA & GALERI -> LANGSUNG KE GULU AI
// =========================================================================
function initScannerUI() {
  // Deteksi SecureContext (menangani file:// di laptop dan content:// WhatsApp di HP)
  const insecureNotice = document.getElementById('insecure-context-notice');
  if (insecureNotice) {
    const isInsecure = !window.isSecureContext ||
      window.location.protocol === 'file:' ||
      window.location.protocol === 'content:';
    insecureNotice.classList.toggle('hidden', !isInsecure);
  }

  // Dropdown 49 produk untuk mode demo cepat
  const select = document.getElementById('scan-sample-select');
  if (select) {
    const grouped = CATEGORIES.filter(c => c !== 'Semua');
    select.innerHTML = grouped.map(cat => {
      const items = PRODUCTS.filter(p => p.category === cat);
      const opts = items.map(p => `<option value="${p.id}">${escapeHtml(p.brand)} — ${escapeHtml(p.name)} (${escapeHtml(p.size)} | ${p.sugarPerPack}g)</option>`).join('');
      return `<optgroup label="${escapeHtml(cat)}">${opts}</optgroup>`;
    }).join('');
    select.value = 'teh-pucuk-melati';
  }

  // Tombol sampel label bahasa asing
  const foreignWrap = document.getElementById('foreign-sample-buttons');
  if (foreignWrap && typeof FOREIGN_LABEL_SAMPLES !== 'undefined') {
    foreignWrap.innerHTML = FOREIGN_LABEL_SAMPLES.map(s => `
      <button type="button" onclick="runForeignLabelSample('${s.id}')"
        class="btn-tactile w-full p-3 rounded-2xl bg-[#F8FAF9] hover:bg-[#E6F4F1] border border-slate-200 hover:border-[#0B3B36] text-left flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(s.labelName)}</div>
          <div class="text-xs text-[#0F766E] font-medium">${escapeHtml(s.language)} &rarr; Terjemahkan &amp; Rekomendasikan</div>
        </div>
        <svg class="w-4 h-4 text-[#0B3B36] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
      </button>
    `).join('');
  }
}

function switchScanMode(mode) {
  appState.scanMode = mode;
  const tabLive = document.getElementById('scan-tab-live');
  const tabPhoto = document.getElementById('scan-tab-photo');
  const boxLive = document.getElementById('scan-mode-live');
  const boxPhoto = document.getElementById('scan-mode-photo');

  if (mode === 'live') {
    tabLive.className = 'py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all flex items-center justify-center gap-2';
    tabPhoto.className = 'py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold text-teal-100 hover:bg-white/10 transition-all flex items-center justify-center gap-2';
    boxLive?.classList.remove('hidden');
    boxPhoto?.classList.add('hidden');
  } else {
    stopLiveCamera();
    tabPhoto.className = 'py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold bg-white text-[#0B3B36] shadow-sm transition-all flex items-center justify-center gap-2';
    tabLive.className = 'py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold text-teal-100 hover:bg-white/10 transition-all flex items-center justify-center gap-2';
    boxPhoto?.classList.remove('hidden');
    boxLive?.classList.add('hidden');
  }
}

async function toggleLiveCamera() {
  if (appState.cameraRunning) {
    await stopLiveCamera();
  } else {
    await startLiveCamera();
  }
}

async function startLiveCamera() {
  const errBox = document.getElementById('camera-error-box');
  if (errBox) { errBox.classList.add('hidden'); errBox.textContent = ''; }

  const isInsecure = !window.isSecureContext ||
    window.location.protocol === 'file:' ||
    window.location.protocol === 'content:';

  if (isInsecure) {
    showCameraError('Kamera Live membutuhkan HTTPS atau server lokal (seperti VS Code Live Server / localhost). Kamu tetap bisa memakai tombol "Ambil Foto Kamera" atau "Pilih dari Galeri".');
    return;
  }

  if (typeof window.Html5Qrcode === 'undefined') {
    showCameraError('Library pemindai barcode belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
    return;
  }

  // Bersihkan instance lama jika sebelumnya gagal start
  if (appState.html5QrInstance) {
    try {
      await appState.html5QrInstance.clear();
    } catch (_) {}
    appState.html5QrInstance = null;
  }

  const qrConfig = { fps: 10, qrbox: { width: 240, height: 140 }, aspectRatio: 1.333 };

  try {
    appState.html5QrInstance = new window.Html5Qrcode('qr-live-reader', {
      formatsToSupport: [
        window.Html5QrcodeSupportedFormats.EAN_13,
        window.Html5QrcodeSupportedFormats.EAN_8,
        window.Html5QrcodeSupportedFormats.UPC_A,
        window.Html5QrcodeSupportedFormats.UPC_E,
        window.Html5QrcodeSupportedFormats.CODE_128,
        window.Html5QrcodeSupportedFormats.QR_CODE
      ],
      verbose: false
    });

    try {
      await appState.html5QrInstance.start(
        { facingMode: appState.cameraFacing },
        qrConfig,
        (decodedText) => onLiveBarcodeDetected(decodedText),
        () => {}
      );
    } catch (facingErr) {
      const cameras = await window.Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) throw facingErr;
      await appState.html5QrInstance.start(
        cameras[0].id,
        qrConfig,
        (decodedText) => onLiveBarcodeDetected(decodedText),
        () => {}
      );
    }

    appState.cameraRunning = true;
    updateLiveCameraUI(true);
    showToast('Kamera live aktif! Arahkan ke barcode atau tekan Jepret.');
  } catch (err) {
    appState.cameraRunning = false;
    updateLiveCameraUI(false);

    const errName = (err && err.name) || '';
    if (errName === 'NotAllowedError') {
      showCameraError('Izin kamera diblokir di browser. Klik ikon gembok/izin di address bar lalu ubah Camera menjadi Izinkan/Allow.');
    } else if (errName === 'NotReadableError') {
      showCameraError('Kamera sedang digunakan aplikasi atau tab lain. Tutup aplikasi/tab lain yang memakai kamera lalu coba lagi.');
    } else {
      showCameraError('Kamera tidak dapat dimulai. Pastikan izin kamera aktif atau gunakan tombol "Ambil Foto Kamera" / "Pilih dari Galeri".');
    }
  }
}

async function stopLiveCamera() {
  try {
    if (appState.html5QrInstance && appState.cameraRunning) {
      await appState.html5QrInstance.stop();
    }
  } catch (err) {}
  appState.cameraRunning = false;
  updateLiveCameraUI(false);
}

async function switchCameraFacing() {
  appState.cameraFacing = appState.cameraFacing === 'environment' ? 'user' : 'environment';
  if (appState.cameraRunning) {
    await stopLiveCamera();
    await startLiveCamera();
  }
}

function updateLiveCameraUI(running) {
  const dot = document.getElementById('live-status-dot');
  const txt = document.getElementById('live-status-text');
  const idle = document.getElementById('live-idle-overlay');
  const laser = document.getElementById('live-laser');
  const btnText = document.getElementById('btn-toggle-camera-text');
  const btnToggle = document.getElementById('btn-toggle-camera');
  const btnSwitch = document.getElementById('btn-switch-camera');
  const btnCapture = document.getElementById('btn-capture-live');

  if (running) {
    if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse';
    if (txt) txt.textContent = 'Kamera Live Aktif — Arahkan ke Barcode';
    idle?.classList.add('hidden');
    laser?.classList.remove('hidden');
    if (btnText) btnText.textContent = 'Matikan Kamera Live';
    if (btnToggle) btnToggle.className = 'btn-tactile py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2';
    btnSwitch?.classList.remove('hidden');
    btnCapture?.classList.remove('hidden');
  } else {
    if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
    if (txt) txt.textContent = 'Siap memindai';
    idle?.classList.remove('hidden');
    laser?.classList.add('hidden');
    if (btnText) btnText.textContent = 'Aktifkan Kamera Live';
    if (btnToggle) btnToggle.className = 'btn-tactile py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 font-bold text-xs sm:text-sm flex items-center justify-center gap-2';
    btnSwitch?.classList.add('hidden');
    btnCapture?.classList.add('hidden');
  }
}

function showCameraError(msg) {
  const box = document.getElementById('camera-error-box');
  if (box) {
    box.textContent = msg;
    box.classList.remove('hidden');
  }
}

function captureCurrentVideoFrame() {
  try {
    const video = document.querySelector('#qr-live-reader video');
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    const maxW = 540;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch (err) {
    return null;
  }
}

async function onLiveBarcodeDetected(decodedText) {
  const now = Date.now();
  if (now - appState.lastBarcodeTime < 2200) return;
  appState.lastBarcodeTime = now;

  const snapshot = captureCurrentVideoFrame();
  await stopLiveCamera();
  showToast(`Barcode ${decodedText} terbaca! Membuka Gulu AI...`);
  await lookupBarcodeAndSendToGulu(decodedText, snapshot, 'Kamera Live');
}

// Jepret langsung dari kamera live -> otomatis masuk ke Gulu AI dengan foto hasil jepretan
async function captureLivePhotoAndAnalyze() {
  const snapshot = captureCurrentVideoFrame();
  if (!snapshot) {
    showToast('Belum ada gambar dari kamera. Pastikan kamera aktif.', 'error');
    return;
  }
  await stopLiveCamera();
  sendCapturedPhotoDirectlyToGulu(snapshot, '', 'Kamera Live');
}

// Tombol cepat "Ambil Foto Kamera" & "Pilih dari Galeri" -> otomatis cek barcode & langsung ke Gulu AI!
function handleQuickImageScan(event, sourceType) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  event.target.value = '';
  stopLiveCamera();

  showToast(`Memproses gambar dari ${sourceType}...`, 'info');
  readImageAsResizedDataUrl(file, 560, (dataUrl) => {
    // 1. Coba pindai barcode dari gambar terlebih dahulu
    if (typeof window.Html5Qrcode !== 'undefined') {
      try {
        const fileScanner = new window.Html5Qrcode('qr-file-temp');
        fileScanner.scanFile(file, false)
          .then(decoded => {
            showToast(`Barcode ${decoded} terdeteksi dari ${sourceType}!`);
            lookupBarcodeAndSendToGulu(decoded, dataUrl, sourceType);
          })
          .catch(() => {
            // 2. Tidak ada barcode terbaca -> cek kecocokan nama file dengan katalog, lalu kirim langsung ke Gulu AI
            sendCapturedPhotoDirectlyToGulu(dataUrl, file.name || '', sourceType);
          });
        return;
      } catch (err) {}
    }
    sendCapturedPhotoDirectlyToGulu(dataUrl, file.name || '', sourceType);
  });
}

function matchProductByFilename(fileName) {
  const clean = String(fileName || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  if (!clean.trim()) return null;
  let best = null;
  let bestScore = 0;
  PRODUCTS.forEach(p => {
    let score = 0;
    const brand = p.brand.toLowerCase();
    const name = p.name.toLowerCase();
    if (clean.includes(name)) score += 10;
    if (clean.includes(brand) && brand.length >= 3) score += 6;
    name.split(/\s+/).filter(w => w.length >= 4).forEach(w => {
      if (clean.includes(w)) score += 2;
    });
    if (score > bestScore && score >= 6) {
      bestScore = score;
      best = p;
    }
  });
  return best;
}

function sendCapturedPhotoDirectlyToGulu(imageDataUrl, fileName = '', sourceType = 'Kamera') {
  const matchedLocal = matchProductByFilename(fileName);
  if (matchedLocal) {
    addRecentlyViewed(matchedLocal.id);
    sendScanResultToGulu({
      foundInCatalog: true,
      sourceLabel: `Scan ${sourceType} • Database Sugar Check!`,
      barcode: (matchedLocal.barcodes && matchedLocal.barcodes[0]) || null,
      capturedImageUrl: imageDataUrl,
      product: { ...matchedLocal, imageUrl: imageDataUrl },
      translatedTerms: []
    });
    return;
  }

  // Produk belum ada di katalog / barcode tidak terlihat jelas -> tetap jelaskan + langsung rekomendasikan produk rendah gula!
  const predictedCat = predictCategoryFromText(fileName);
  const displayName = fileName
    ? `Foto Kemasan (${fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 32)})`
    : `Foto Minuman dari ${sourceType}`;

  sendScanResultToGulu({
    foundInCatalog: false,
    isUnknown: true,
    sourceLabel: `Foto ${sourceType} • Produk Luar Katalog`,
    barcode: null,
    capturedImageUrl: imageDataUrl,
    product: {
      id: `photo-${Date.now()}`,
      name: displayName,
      brand: 'Produk Luar Katalog',
      category: predictedCat,
      size: 'Kemasan',
      sugarPerPack: 0, servingsPerPack: 1, sugarPerServing: 0,
      naturalSugar: 0, addedSugar: 0,
      calories: 0, fat: 0, satFat: 0, carbs: 0, protein: 0, sodium: 0,
      colorBg: '#FEF9EC', colorAccent: '#0B3B36', bottleType: 'bottle',
      imageUrl: imageDataUrl,
      summary: `Foto minuman dari ${sourceType} sudah diterima, tetapi barcode atau data gizi produk ini belum tercatat di database 49 produk Sugar Check!.`,
      servingNote: 'Cara cepat mengecek sendiri label belakang kemasanmu: lihat baris "Gula / Total Sugars" lalu kalikan dengan angka "Sajian per Kemasan" di bagian atas tabel. Jika totalnya > 15g berarti Merah (Tinggi Gula) dan sebaiknya dibatasi.',
      sugarTypeNote: 'Jika kemasanmu berbahasa asing, kamu juga bisa menempelkan teks tabel gizinya di tab "Input Teks Label Asing" agar Gulu terjemahkan otomatis.'
    },
    translatedTerms: []
  });
}

async function handleManualBarcodeSubmit(event) {
  event.preventDefault();
  const input = document.getElementById('live-barcode-input');
  const code = (input?.value || '').trim().replace(/\s+/g, '');
  if (!code) {
    showToast('Masukkan angka barcode terlebih dahulu.', 'error');
    return;
  }
  const snapshot = appState.cameraRunning ? captureCurrentVideoFrame() : null;
  await stopLiveCamera();
  await lookupBarcodeAndSendToGulu(code, snapshot, 'Input Barcode');
}

function handleManualPhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  appState.manualPhotoBarcode = null;
  const statusEl = document.getElementById('photo-barcode-status');
  if (statusEl) { statusEl.classList.add('hidden'); statusEl.textContent = ''; }

  readImageAsResizedDataUrl(file, 520, (dataUrl) => {
    appState.manualPhotoDataUrl = dataUrl;
    const prev = document.getElementById('manual-photo-preview');
    const ph = document.getElementById('manual-photo-placeholder');
    if (prev) { prev.src = dataUrl; prev.classList.remove('hidden'); }
    ph?.classList.add('hidden');
  });

  if (typeof window.Html5Qrcode !== 'undefined') {
    try {
      const fileScanner = new window.Html5Qrcode('qr-file-temp');
      fileScanner.scanFile(file, false)
        .then(decoded => {
          appState.manualPhotoBarcode = decoded;
          if (statusEl) {
            statusEl.textContent = `Barcode terdeteksi dari foto: ${decoded}`;
            statusEl.classList.remove('hidden');
          }
          showToast(`Barcode ${decoded} terdeteksi di foto!`);
        })
        .catch(() => {
          if (statusEl) {
            statusEl.textContent = 'Foto tersimpan. Klik tombol "Analisis & Terjemahkan di Gulu AI" di bawah.';
            statusEl.classList.remove('hidden');
          }
        });
    } catch (err) {}
  }
}

// Pencocokan Barcode 2 Lapis (Lokal 49 Produk -> Open Food Facts REST API -> Penjelasan & Rekomendasi)
async function lookupBarcodeAndSendToGulu(barcode, capturedImageUrl = null, sourceType = 'Kamera') {
  const cleanCode = String(barcode || '').trim();

  // Lapis 1: Cek database lokal (49 produk)
  const localMatch = PRODUCTS.find(p => Array.isArray(p.barcodes) && p.barcodes.includes(cleanCode));
  if (localMatch) {
    addRecentlyViewed(localMatch.id);
    sendScanResultToGulu({
      foundInCatalog: true,
      sourceLabel: `Scan ${sourceType} • Database Sugar Check!`,
      barcode: cleanCode,
      capturedImageUrl: capturedImageUrl,
      product: { ...localMatch, imageUrl: capturedImageUrl || null },
      translatedTerms: []
    });
    return;
  }

  // Lapis 2: Fallback Open Food Facts REST API
  showToast(`Mencari barcode ${cleanCode} di database global Open Food Facts...`, 'info');
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.status === 1 && data.product) {
        const prod = data.product;
        const n = prod.nutriments || {};
        const name = prod.product_name || prod.product_name_id || prod.product_name_en || `Minuman Kemasan (${cleanCode})`;
        const brand = (prod.brands || 'Merek Luar Katalog').split(',')[0].trim();
        const qtyStr = prod.quantity || '250 ml';
        const volMatch = String(qtyStr).match(/(\d+(?:\.\d+)?)\s*(ml|g)/i);
        const volNum = volMatch ? parseFloat(volMatch[1]) : 250;
        const factor = volNum / 100;

        const sugar = Math.round(n.sugars_serving ?? ((n.sugars_100g || 0) * factor));
        const calories = Math.round(n['energy-kcal_serving'] ?? ((n['energy-kcal_100g'] || 0) * factor));
        const fat = Number((n.fat_serving ?? ((n.fat_100g || 0) * factor)).toFixed(1));
        const satFat = Number((n['saturated-fat_serving'] ?? ((n['saturated-fat_100g'] || 0) * factor)).toFixed(1));
        const carbs = Math.round(n.carbohydrates_serving ?? ((n.carbohydrates_100g || 0) * factor));
        const protein = Number((n.proteins_serving ?? ((n.proteins_100g || 0) * factor)).toFixed(1));
        const sodiumMg = Math.round((n.sodium_serving ?? ((n.sodium_100g || 0) * factor)) * 1000);
        const predictedCategory = predictCategoryFromText(`${name} ${brand} ${prod.categories || ''}`);

        sendScanResultToGulu({
          foundInCatalog: false,
          sourceLabel: `Scan ${sourceType} • Open Food Facts (Luar Katalog)`,
          barcode: cleanCode,
          capturedImageUrl: capturedImageUrl || prod.image_front_small_url || prod.image_url || null,
          product: {
            id: `ext-${cleanCode}`,
            name,
            brand,
            category: predictedCategory,
            size: qtyStr,
            sugarPerPack: sugar,
            servingsPerPack: 1,
            sugarPerServing: sugar,
            naturalSugar: predictedCategory === 'Milk' || predictedCategory === 'Ice Coconut' ? Math.min(sugar, 10) : 0,
            addedSugar: predictedCategory === 'Milk' || predictedCategory === 'Ice Coconut' ? Math.max(sugar - 10, 0) : sugar,
            calories, fat, satFat, carbs, protein, sodium: sodiumMg,
            colorBg: '#F4F7F5', colorAccent: '#0B3B36', bottleType: 'bottle',
            imageUrl: capturedImageUrl || prod.image_front_small_url || prod.image_url || null,
            summary: `Produk ini tidak ada di katalog lokal kita, namun Gulu menemukan datanya dari Open Food Facts dan memprediksinya masuk kategori ${predictedCategory}.`,
            servingNote: `Estimasi total gizi dihitung berdasarkan ukuran kemasan ${qtyStr} dengan total ${sugar}g gula (${calories} kkal).`,
            sugarTypeNote: 'Periksa daftar komposisi pada kemasan untuk memastikan porsi gula tambahannya.'
          },
          translatedTerms: []
        });
        return;
      }
    }
  } catch (err) {}

  // Kondisi produk tidak ada di lokal maupun Open Food Facts -> TETAP JELASKAN & OTOMATIS REKOMENDASIKAN PRODUK KITA
  sendScanResultToGulu({
    foundInCatalog: false,
    isUnknown: true,
    sourceLabel: `Scan ${sourceType} • Produk Luar Katalog`,
    barcode: cleanCode,
    capturedImageUrl: capturedImageUrl,
    product: {
      id: `unknown-${cleanCode}`,
      name: `Produk Kemasan (Kode ${cleanCode})`,
      brand: 'Belum Terdaftar di Database',
      category: 'Teh',
      size: 'Kemasan',
      sugarPerPack: 0, servingsPerPack: 1, sugarPerServing: 0,
      naturalSugar: 0, addedSugar: 0,
      calories: 0, fat: 0, satFat: 0, carbs: 0, protein: 0, sodium: 0,
      colorBg: '#FEF9EC', colorAccent: '#CA8A04', bottleType: 'bottle',
      imageUrl: capturedImageUrl,
      summary: `Kode barcode ${cleanCode} berhasil terbaca, tetapi produk ini belum terdaftar dalam database Sugar Check! maupun Open Food Facts.`,
      servingNote: 'Penjelasan cara cek manual: lihat baris "Gula / Total Sugars" di tabel gizi belakang kemasan, lalu kalikan dengan jumlah "Sajian per Kemasan". Jika hasilnya ≤ 5g masuk kategori Hijau (aman), 6–15g Kuning (sedang), dan > 15g Merah (tinggi gula).',
      sugarTypeNote: 'Supaya pilihanmu tetap aman dan rendah gula hari ini, Gulu langsung siapkan rekomendasi minuman rendah gula yang sudah terverifikasi di katalog Sugar Check! di bawah ini.'
    },
    translatedTerms: []
  });
}

// Parser & Translator Multi-Bahasa untuk Label Kemasan Asing (Inggris, Jepang, Korea, Mandarin, Indonesia)
function predictCategoryFromText(text) {
  const t = String(text || '').toLowerCase();
  if (/kopi|coffee|espresso|latte|cappuccino|americano|mocha|커피|コーヒー/.test(t) && !/matcha/.test(t)) return 'Kopi';
  if (/teh|tea|matcha|ocha|oolong|jasmine|茶|녹차|홍차/.test(t)) return 'Teh';
  if (/susu|milk|soy|oat|almond|dairy|牛乳|ミルク|우유|奶/.test(t)) return 'Milk';
  if (/yogurt|yoghurt|probiot|yakult|ヨーグルト|요거트/.test(t)) return 'Yogurt';
  if (/kelapa|coconut|coco|ココナッツ|코코넛/.test(t)) return 'Ice Coconut';
  if (/jus|juice|orange|apple|guava|buah|fruit|ジュース|주스|果汁/.test(t)) return 'Juice';
  if (/soda|cola|energy|sparkling|carbonated|sprite|fanta|pepsi|炭酸|탄산/.test(t)) return 'Soda';
  return 'Teh';
}

function detectLabelLanguage(text) {
  if (/[\u3040-\u30ff]/.test(text) || /エネルギー|脂質|糖類|食塩相当量|たんぱく質/.test(text)) return 'Bahasa Jepang (日本語)';
  if (/[\uac00-\ud7af]/.test(text) || /열량|당류|지방|나트륨|단백질/.test(text)) return 'Bahasa Korea (한국어)';
  if (/热量|碳水化合物|蛋白质|脂肪|钠/.test(text)) return 'Bahasa Mandarin (中文)';
  if (/nutrition facts|calories|total sugars|total fat|sodium|serving size/i.test(text)) return 'Bahasa Inggris (English)';
  return 'Bahasa Indonesia';
}

function parseAndTranslateNutritionLabel(rawText, productNameInput = '', forcedCategory = null) {
  const txt = String(rawText || '');
  const lang = detectLabelLanguage(txt);
  const translatedTerms = [];

  const extractVal = (regexList, foreignLabelDefault, indoLabel, unit) => {
    for (const [re, termName] of regexList) {
      const m = txt.match(re);
      if (m && m[1]) {
        const val = parseFloat(m[1].replace(',', '.'));
        if (!isNaN(val)) {
          translatedTerms.push({ foreign: termName || foreignLabelDefault, indo: indoLabel, value: `${val} ${unit}` });
          return val;
        }
      }
    }
    return null;
  };

  const calories = extractVal([[/(?:calories|energy|energi|kalori|エネルギー|열량|칼로리|热量)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Calories / エネルギー / 열량']], 'Calories', 'Energi / Kalori', 'kkal');
  const sugar = extractVal([[/(?:total\s*sugars?|sugars?|gula\s*total|gula|糖類|糖質|당류|总糖|糖)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Total Sugars / 糖類 / 당류']], 'Total Sugars', 'Gula Total', 'g');
  const addedSugar = extractVal([[/(?:added\s*sugars?|gula\s*tambahan)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Added Sugars']], 'Added Sugars', 'Gula Tambahan', 'g');
  const fat = extractVal([[/(?:total\s*fat|lemak\s*total|lemak|脂質|지방|脂肪)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Total Fat / 脂質 / 지방']], 'Total Fat', 'Lemak Total', 'g');
  const satFat = extractVal([[/(?:saturated\s*fat|lemak\s*jenuh|飽和脂肪酸|포화지방|饱和脂肪)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Saturated Fat / 飽和脂肪酸 / 포화지방']], 'Saturated Fat', 'Lemak Jenuh', 'g');
  const carbs = extractVal([[/(?:total\s*carbohydrates?|carbohydrates?|karbohidrat|炭水化物|탄수화물|碳水化合物)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Carbohydrate / 炭水化物 / 탄수화물']], 'Carbohydrate', 'Karbohidrat Total', 'g');
  const protein = extractVal([[/(?:proteins?|たんぱく質|단백질|蛋白质)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Protein / たんぱく質 / 단백질']], 'Protein', 'Protein', 'g');
  const sodium = extractVal([[/(?:sodium|natrium|ナトリウム|나트륨|钠)[^0-9]{0,16}(\d+(?:[.,]\d+)?)/i, 'Sodium / ナトリウム / 나트륨']], 'Sodium', 'Natrium (Garam)', 'mg');

  const volMatch = txt.match(/(\d+(?:[.,]\d+)?)\s*(ml|g)\b/i);
  const size = volMatch ? `${volMatch[1]} ${volMatch[2].toLowerCase()}` : '250 ml';
  const predictedCategory = forcedCategory || predictCategoryFromText(`${productNameInput} ${txt}`);

  const finalSugar = sugar !== null ? Math.round(sugar) : 18;
  const finalCalories = calories !== null ? Math.round(calories) : Math.round(finalSugar * 4 + (fat || 2) * 9);
  const finalAdded = addedSugar !== null ? Math.round(addedSugar) : (predictedCategory === 'Milk' ? Math.max(finalSugar - 10, 0) : finalSugar);
  const finalNatural = Math.max(finalSugar - finalAdded, 0);

  return {
    language: lang,
    translatedTerms,
    product: {
      id: `manual-${Date.now()}`,
      name: productNameInput || `Produk Kemasan (${predictedCategory})`,
      brand: lang !== 'Bahasa Indonesia' ? `Impor • ${lang.split(' ')[1] || 'Asing'}` : 'Produk Luar Katalog',
      category: predictedCategory,
      size,
      sugarPerPack: finalSugar,
      servingsPerPack: 1,
      sugarPerServing: finalSugar,
      naturalSugar: finalNatural,
      addedSugar: finalAdded,
      calories: finalCalories,
      fat: fat !== null ? fat : 0,
      satFat: satFat !== null ? satFat : 0,
      carbs: carbs !== null ? Math.round(carbs) : Math.round(finalSugar + 2),
      protein: protein !== null ? protein : 0,
      sodium: sodium !== null ? Math.round(sodium) : 60,
      colorBg: '#FEF9EC',
      colorAccent: '#0B3B36',
      bottleType: 'bottle',
      summary: lang !== 'Bahasa Indonesia'
        ? `Label kemasan berbahasa ${lang} berhasil diterjemahkan ke Bahasa Indonesia dan diprediksi masuk kategori ${predictedCategory}.`
        : `Label kemasan luar katalog berhasil dianalisis dan diprediksi masuk kategori ${predictedCategory}.`,
      servingNote: `Berdasarkan tabel label kemasan (${size}), total gulanya adalah ${finalSugar}g (≈ ${toTeaspoons(finalSugar)} sendok teh) dengan energi ${finalCalories} kkal.`,
      sugarTypeNote: `Estimasi komposisi gula: ${finalNatural}g gula alami dan ${finalAdded}g gula tambahan.`
    }
  };
}

async function analyzeManualPhotoToGulu() {
  if (appState.manualPhotoBarcode) {
    const code = appState.manualPhotoBarcode;
    const img = appState.manualPhotoDataUrl;
    appState.manualPhotoBarcode = null;
    await lookupBarcodeAndSendToGulu(code, img, 'Foto Manual');
    return;
  }

  const nameInput = (document.getElementById('manual-product-name')?.value || '').trim();
  const labelText = (document.getElementById('manual-label-text')?.value || '').trim();

  if (!appState.manualPhotoDataUrl && !nameInput && !labelText) {
    showToast('Upload foto kemasan atau ketik isi tabel gizi terlebih dahulu.', 'error');
    return;
  }

  if (appState.manualPhotoDataUrl && !labelText) {
    sendCapturedPhotoDirectlyToGulu(appState.manualPhotoDataUrl, nameInput, 'Foto Manual');
    return;
  }

  const parsed = parseAndTranslateNutritionLabel(labelText, nameInput);
  sendScanResultToGulu({
    foundInCatalog: false,
    sourceLabel: `Label Manual • ${parsed.language}`,
    barcode: null,
    detectedLanguage: parsed.language,
    capturedImageUrl: appState.manualPhotoDataUrl,
    product: { ...parsed.product, imageUrl: appState.manualPhotoDataUrl },
    translatedTerms: parsed.translatedTerms
  });
}

function runForeignLabelSample(sampleId) {
  const sample = FOREIGN_LABEL_SAMPLES.find(s => s.id === sampleId);
  if (!sample) return;
  const parsed = parseAndTranslateNutritionLabel(sample.rawLabelText, sample.productName, sample.predictedCategory);
  sendScanResultToGulu({
    foundInCatalog: false,
    sourceLabel: `Translasi Label Asing • ${sample.language}`,
    barcode: null,
    detectedLanguage: sample.language,
    rawForeignText: sample.rawLabelText,
    capturedImageUrl: null,
    product: parsed.product,
    translatedTerms: parsed.translatedTerms
  });
}

function runCatalogScanToGulu() {
  const select = document.getElementById('scan-sample-select');
  const p = getProductById(select?.value || 'teh-pucuk-melati');
  if (!p) return;
  addRecentlyViewed(p.id);
  sendScanResultToGulu({
    foundInCatalog: true,
    sourceLabel: 'Hasil Scan Katalog Sugar Check!',
    barcode: (p.barcodes && p.barcodes[0]) || null,
    capturedImageUrl: null,
    product: { ...p },
    translatedTerms: []
  });
}

// Helper Alasan Spesifik Kenapa Produk Rekomendasi Rendah Gula Cocok
function buildRecommendationReason(recProduct, sourceProduct, isUnknownSource) {
  const reasons = [];
  if (recProduct.sugarPerPack === 0) {
    reasons.push('0g gula total & 0g gula tambahan (aman penuh untuk batas harian 50g)');
  } else {
    reasons.push(`hanya ${recProduct.sugarPerPack}g gula (≈ ${toTeaspoons(recProduct.sugarPerPack)} sdt, level Hijau)`);
  }

  if (!isUnknownSource && sourceProduct && sourceProduct.sugarPerPack > recProduct.sugarPerPack) {
    const saved = sourceProduct.sugarPerPack - recProduct.sugarPerPack;
    reasons.push(`menghemat ${saved}g gula (≈ ${toTeaspoons(saved)} sdt) dibanding ${sourceProduct.name}`);
  } else if (recProduct.addedSugar === 0) {
    reasons.push('bebas gula pasir tambahan (0g gula tambahan)');
  }

  if (sourceProduct && recProduct.category === sourceProduct.category) {
    reasons.push(`tetap di kategori ${recProduct.category} sehingga selera rasanya tetap cocok`);
  } else {
    reasons.push(`rendah kalori (${recProduct.calories} kkal) untuk hidrasi sehat harian`);
  }

  return reasons.slice(0, 3).join(', ') + '.';
}

// =========================================================================


function loginWithGoogleAccount() {
  const age = calculateAgeFromDOB('2006-08-15');
  const ageInfo = getHarmonizedAgeInfo(age);
  appState.profileQuiz.ageGroup = ageInfo.group;
  completeLogin({
    name: 'Tomy (Google)',
    handle: '@tomy.google',
    email: 'tomy.datascience@gmail.com',
    phone: '-',
    birthday: '2006-08-15',
    age: age,
    ageCategory: ageInfo.label,
    photoUrl: null
  });
  showToast('Masuk berhasil menggunakan Akun Google.');
}

function getMixedScanRecommendations(category, excludeId = null) {
  const pool = PRODUCTS.filter(p => p.id !== excludeId);
  const pickByLevel = (level, count) => {
    const same = pool.filter(p => p.sugarLevel === level && p.category === category);
    const other = pool.filter(p => p.sugarLevel === level && p.category !== category);
    return [...same, ...other].slice(0, count);
  };
  return [
    ...pickByLevel('Rendah', 2),
    ...pickByLevel('Sedang', 2),
    ...pickByLevel('Tinggi', 1)
  ].slice(0, 5);
}

let alarmLoopInterval = null;

function playSingleAlarmMelody() {
  if (!appState.soundEnabled) return;
  try {
    const ctx = getUnlockedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0.00, dur: 0.34 },
      { freq: 659.25, start: 0.24, dur: 0.34 },
      { freq: 783.99, start: 0.48, dur: 0.38 },
      { freq: 1046.50, start: 0.74, dur: 0.62 }
    ];
    notes.forEach(n => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.linearRampToValueAtTime(0.45, now + n.start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    });
  } catch (err) {}
}

function startContinuousSugarAlarm() {
  stopContinuousSugarAlarm();
  if (!appState.soundEnabled) return;
  playSingleAlarmMelody();
  alarmLoopInterval = setInterval(() => {
    if (!appState.soundEnabled) {
      stopContinuousSugarAlarm();
      return;
    }
    playSingleAlarmMelody();
  }, 2100);
}

function stopContinuousSugarAlarm() {
  if (alarmLoopInterval) {
    clearInterval(alarmLoopInterval);
    alarmLoopInterval = null;
  }
}

function confirmDrankWaterAndStopAlarm() {
  stopContinuousSugarAlarm();
  closeWaterAlertModal();
  showToast('Alarm dihentikan. Terima kasih sudah minum air putih!', 'success');
}

function renderValidCatalogSources() {
  const container = document.getElementById('valid-sources-grid');
  if (!container || typeof VALID_CATALOG_SOURCES === 'undefined') return;
  container.innerHTML = VALID_CATALOG_SOURCES.map(src => `
    <div class="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200/80 flex flex-col justify-between gap-3">
      <div class="space-y-1">
        <div class="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">${escapeHtml(src.category)}</div>
        <div class="text-sm font-bold text-slate-900">${escapeHtml(src.name)}</div>
        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(src.description)}</p>
      </div>
      <a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-[#0B3B36] hover:underline inline-flex items-center gap-1">
        <span>Kunjungi Sumber Resmi</span>
        <span>&rarr;</span>
      </a>
    </div>
  `).join('');
}

function renderSugarCalendarGrid() {
  const container = document.getElementById('daily-history-overview');
  if (!container) return;
  const activeKey = appState.selectedDateKey || getDateKey();
  const [yr, mo] = activeKey.split('-').map(Number);
  const firstDay = new Date(yr, mo - 1, 1);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const startWeekday = firstDay.getDay();
  const monthTitle = firstDay.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const limit = getUserDailyLimit();

  const headers = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
    .map(d => `<div class="text-center text-[11px] font-bold text-slate-400 py-1">${d}</div>`).join('');

  let cells = '';
  for (let i = 0; i < startWeekday; i++) cells += `<div></div>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const dk = `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const total = getDayTotalSugar(dk);
    const hasLog = getDayLog(dk).length > 0;
    const isSelected = dk === activeKey;
    const dotClass = !hasLog ? 'bg-transparent' : total <= 25 ? 'bg-[#059669]' : total < limit ? 'bg-[#EAB308]' : 'bg-[#DC2626]';
    cells += `
      <button type="button" onclick="selectHistoryDate('${dk}')"
        class="p-1.5 rounded-xl border text-center transition-all flex flex-col items-center gap-0.5 ${
          isSelected
            ? 'bg-[#0B3B36] text-white border-[#0B3B36] font-extrabold shadow-sm'
            : 'bg-[#F8FAF9] hover:border-[#0B3B36] text-slate-800 border-slate-200/80'
        }">
        <span class="text-xs">${day}</span>
        <span class="text-[10px] ${isSelected ? 'text-teal-200' : 'text-slate-500'}">${hasLog ? total + 'g' : '-'}</span>
        <span class="w-1.5 h-1.5 rounded-full ${dotClass}"></span>
      </button>`;
  }

  container.innerHTML = `
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <button type="button" onclick="shiftCalendarMonth(-1)" class="px-2.5 py-1 rounded-lg bg-[#F4F7F5] hover:bg-[#E6F4F1] text-xs font-bold text-[#0B3B36]">&larr; Lalu</button>
        <div class="font-display text-sm font-extrabold text-slate-900 capitalize">${escapeHtml(monthTitle)}</div>
        <button type="button" onclick="shiftCalendarMonth(1)" class="px-2.5 py-1 rounded-lg bg-[#F4F7F5] hover:bg-[#E6F4F1] text-xs font-bold text-[#0B3B36]">Depan &rarr;</button>
      </div>
      <div class="grid grid-cols-7 gap-1">${headers}${cells}</div>
    </div>`;
}

function shiftCalendarMonth(delta) {
  const [yr, mo] = (appState.selectedDateKey || getDateKey()).split('-').map(Number);
  const next = new Date(yr, mo - 1 + delta, 1);
  selectHistoryDate(getDateKey(next));
}

// 8. AI GULU: SAPAAN AWAL, KARTU HASIL SCAN + PILIHAN AKSI & GUARDRAIL TOPIK
// =========================================================================
function initChat() {
  const lowCount = PRODUCTS.filter(p => p.sugarPerPack <= 5).length;
  appState.chatMessages = [
    {
      id: `msg-welcome-${Date.now()}`,
      sender: 'gulu',
      type: 'text',
      text: `Halo, ${appState.user.name}! Mau cek minuman apa hari ini?\n\n• Tanya kadar gula & kalori dari 177 minuman kemasan (termasuk ${lowCount} pilihan rendah gula ≤ 5g).\n• Tekan tombol + di bawah untuk foto kemasan, pilih dari galeri, atau scan barcode.\n• Tempel teks label gizi bahasa asing agar Gulu terjemahkan otomatis.`,
      time: getCurrentTimeStr()
    }
  ];
  renderChatMessages();
}

function resetChat() {
  initChat();
  showToast('Obrolan dengan Gulu dimulai ulang.', 'info');
}

function sendScanResultToGulu(scanPayload) {
  const scanKey = `scan-${Date.now()}`;
  appState.lastScanRegistry[scanKey] = scanPayload;

  // Navigasi langsung ke halaman AI (Gulu)
  navigateTo('chat');

  const p = scanPayload.product;
  appState.chatMessages.push({
    id: `msg-user-${Date.now()}`,
    sender: 'user',
    type: 'text',
    text: scanPayload.barcode
      ? `Gulu, tolong cek & jelaskan hasil scan ${p.name} (kode ${scanPayload.barcode}).`
      : `Gulu, tolong jelaskan foto minuman ${p.name} ini dan beri rekomendasi rendah gula yang cocok.`,
    time: getCurrentTimeStr()
  });

  appState.chatMessages.push({
    id: `msg-scan-${Date.now() + 1}`,
    sender: 'gulu',
    type: 'scan_card',
    scanKey: scanKey,
    payload: scanPayload,
    time: getCurrentTimeStr()
  });

  renderChatMessages();
  showToast('Hasil scan langsung ditampilkan di Gulu AI.');
}

function handleGuluAddScannedToLog(scanKey) {
  const payload = appState.lastScanRegistry[scanKey];
  if (!payload || !payload.product) return;
  addItemToDailyLog(payload.product);
}

function handleGuluRecommendForScan(scanKey) {
  const payload = appState.lastScanRegistry[scanKey];
  if (!payload || !payload.product) return;
  const p = payload.product;
  const recs = getMixedScanRecommendations(p.category, p.id);

  appState.chatMessages.push({
    id: `msg-rec-req-${Date.now()}`,
    sender: 'user',
    type: 'text',
    text: `Rekomendasikan minuman rendah gula dari katalog untuk kategori ${p.category}.`,
    time: getCurrentTimeStr()
  });

  appState.chatMessages.push({
    id: `msg-rec-res-${Date.now() + 1}`,
    sender: 'gulu',
    type: 'recommend_card',
    category: p.category,
    sourceName: p.name,
    sourceSugar: p.sugarPerPack,
    recommendations: recs,
    time: getCurrentTimeStr()
  });

  renderChatMessages();
}

function toggleQuickPromptsBar() {
  const bar = document.getElementById('quick-prompts-bar');
  const chev = document.getElementById('quick-prompts-chevron');
  if (!bar) return;
  const isNowHidden = bar.classList.toggle('hidden');
  if (chev) chev.style.transform = isNowHidden ? 'rotate(180deg)' : 'rotate(0deg)';
}

function scrollChatSmart(isTyping = false) {
  const container = document.getElementById('chat-messages');
  if (!container) return;

  if (isTyping) {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    return;
  }

  const items = container.querySelectorAll('[data-chat-msg]');
  if (!items.length) return;

  // Jika baru ada 1 pesan (sapaan awal), pastikan tampil dari baris paling atas
  if (items.length === 1) {
    container.scrollTop = 0;
    return;
  }

  const lastEl = items[items.length - 1];
  const sender = lastEl.dataset.sender;

  if (sender === 'user') {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  } else {
    // Scroll otomatis ke BAGIAN AWAL balasan terbaru Gulu agar gambar & paragraf pertama langsung terbaca utuh
    const targetTop = Math.max(0, lastEl.offsetTop - 16);
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }
}

function formatGuluEditorialText(rawText) {
  const blocks = String(rawText || '').split(/\n\n+/);
  return blocks.map(block => {
    const lines = block.split('\n').filter(l => l.trim() !== '');
    const allBullets = lines.length > 0 && lines.every(l => l.trim().startsWith('•'));
    if (allBullets) {
      return `<ul class="space-y-1.5 pl-1">${lines.map(l => `
        <li class="flex items-start gap-2.5">
          <span class="w-1.5 h-1.5 rounded-full bg-[#0F766E] mt-2 shrink-0"></span>
          <span>${escapeHtml(l.trim().replace(/^•\s*/, ''))}</span>
        </li>`).join('')}</ul>`;
    }
    return `<div class="space-y-1.5">${lines.map(l => {
      const trimmed = l.trim();
      if (trimmed.startsWith('•')) {
        return `<div class="flex items-start gap-2.5 pl-1"><span class="w-1.5 h-1.5 rounded-full bg-[#0F766E] mt-2 shrink-0"></span><span>${escapeHtml(trimmed.replace(/^•\s*/, ''))}</span></div>`;
      }
      return `<p>${escapeHtml(trimmed)}</p>`;
    }).join('')}</div>`;
  }).join('');
}

function renderGuluTopLabel(timeStr, accentBg = 'bg-[#0B3B36]') {
  return `
    <div class="flex items-center gap-2 mb-2.5">
      <div class="w-7 h-7 rounded-lg ${accentBg} text-white flex items-center justify-center text-sm shrink-0">🤖</div>
      <span class="font-display text-xs sm:text-[13px] font-extrabold text-[#0B3B36]">Gulu AI</span>
      <span class="text-xs text-slate-400">&bull; ${escapeHtml(timeStr)}</span>
    </div>
  `;
}

function renderChatMessages(isTyping = false) {
  const container = document.getElementById('chat-messages');
  if (!container) return;

  let innerHtml = appState.chatMessages.map((msg, idx) => {
    const isUser = msg.sender === 'user';

    // 1. Kartu Hasil Scan Kamera / Galeri (Gaya Editorial Luas 100% Lebar Kolom Baca)
    if (msg.type === 'scan_card' && msg.payload) {
      const pl = msg.payload;
      const p = pl.product;
      const st = getSugarStatus(p.sugarPerPack);
      const pct = toDailyPercent(p.sugarPerPack);

      const mediaHtml = pl.capturedImageUrl
        ? `<div class="rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80">
             <img src="${pl.capturedImageUrl}" alt="${escapeHtml(p.name)}" class="w-full max-h-64 sm:max-h-72 object-contain mx-auto bg-slate-900/5" />
             <div class="px-3.5 py-1.5 bg-white/90 border-t border-slate-200/70 text-xs font-medium text-slate-500 flex items-center justify-between">
               <span>Foto langsung dari ${escapeHtml(pl.sourceLabel)}</span>
               ${pl.barcode ? `<span class="font-mono text-slate-400">${escapeHtml(pl.barcode)}</span>` : ''}
             </div>
           </div>`
        : `<div class="w-full py-6 px-4 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-4 border border-slate-200/70" style="background: linear-gradient(135deg, ${p.colorBg} 0%, #FFFFFF 100%)">
             <div class="bottle-float shrink-0">${getBeverageSVG(p, 'w-24 h-24 sm:w-28 sm:h-28')}</div>
             <div class="text-center sm:text-left space-y-1">
               <div class="text-xs font-bold uppercase tracking-wider text-[#0F766E]">${escapeHtml(p.brand)} &bull; Kategori ${escapeHtml(p.category)}</div>
               <h3 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">${escapeHtml(p.name)}</h3>
               <div class="text-xs text-slate-500">Isi Bersih ${escapeHtml(p.size)} ${pl.barcode ? `&bull; Barcode ${escapeHtml(pl.barcode)}` : ''}</div>
             </div>
           </div>`;

      const titleWhenPhoto = pl.capturedImageUrl ? `
        <div class="space-y-0.5">
          <div class="text-xs font-bold uppercase tracking-wider text-[#0F766E]">${escapeHtml(p.brand)} &bull; Kategori ${escapeHtml(p.category)}</div>
          <h3 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">${escapeHtml(p.name)}</h3>
        </div>
      ` : '';

      const translationHtml = (pl.translatedTerms && pl.translatedTerms.length > 0) ? `
        <div class="p-4 rounded-2xl bg-[#FEF9EC] border border-yellow-300/80 space-y-2.5">
          <div class="text-xs sm:text-sm font-bold text-yellow-900">Terjemahan Label (${escapeHtml(pl.detectedLanguage || 'Bahasa Asing')} &rarr; Bahasa Indonesia)</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-[13px]">
            ${pl.translatedTerms.map(t => `
              <div class="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-yellow-200">
                <span class="text-slate-600 pr-2">${escapeHtml(t.indo)}</span>
                <span class="font-bold text-slate-900 shrink-0">${escapeHtml(t.value)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : '';

      let healthVerdictHtml = '';
      if (pl.isUnknown) {
        healthVerdictHtml = `
          <div class="p-4 rounded-2xl bg-yellow-50 border border-yellow-300 text-[13.5px] sm:text-[14.5px] text-yellow-950 leading-relaxed space-y-1.5">
            <div class="font-bold text-yellow-900">Penjelasan Produk di Luar Database Sugar Check!</div>
            <p>${escapeHtml(p.summary)}</p>
            <p>${escapeHtml(p.servingNote)}</p>
          </div>
        `;
      } else if (p.sugarPerPack <= 5) {
        healthVerdictHtml = `
          <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-[13.5px] sm:text-[14.5px] text-emerald-950 leading-relaxed space-y-1">
            <div class="font-bold text-emerald-900">Evaluasi Kesehatan: Sudah Bagus &amp; Aman untuk Kesehatan</div>
            <p>Kadar gulanya sangat rendah (<strong>${p.sugarPerPack}g</strong>, hanya <strong>${pct}%</strong> dari batas harian 50g) dengan <strong>${p.calories} kkal</strong>. Aman dikonsumsi rutin tanpa memicu lonjakan gula darah berlebih.</p>
          </div>
        `;
      } else if (p.sugarPerPack <= 15) {
        healthVerdictHtml = `
          <div class="p-4 rounded-2xl bg-yellow-50 border border-yellow-300 text-[13.5px] sm:text-[14.5px] text-yellow-950 leading-relaxed space-y-1">
            <div class="font-bold text-yellow-900">Evaluasi Kesehatan: Cukup Moderat (Kuning — Perlu Dibatasi)</div>
            <p>Satu kemasan menyumbang <strong>${p.sugarPerPack}g gula (${pct}% batas harian 50g)</strong>. Boleh diminum sesekali, namun jika ingin pilihan yang lebih bagus untuk kesehatan harian, Gulu rekomendasikan alternatif rendah gula di bawah ini.</p>
          </div>
        `;
      } else {
        healthVerdictHtml = `
          <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-[13.5px] sm:text-[14.5px] text-rose-950 leading-relaxed space-y-1">
            <div class="font-bold text-rose-900">Evaluasi Kesehatan: Kurang Baik Jika Diminum Rutin (Merah — Tinggi Gula)</div>
            <p>Satu kemasan langsung menghabiskan <strong>${pct}%</strong> batas aman gula harian 50g (<strong>${p.sugarPerPack}g</strong> ≈ <strong>${toTeaspoons(p.sugarPerPack)} sendok teh</strong>). Gulu menyarankan menggantinya dengan pilihan lebih sehat dan rendah gula di bawah ini.</p>
          </div>
        `;
      }

      const nutritionBlock = pl.isUnknown ? '' : `
        <div class="space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5">
              <div class="font-display text-xl font-extrabold ${st.textClass}">${p.sugarPerPack}g</div>
              <div class="text-xs text-slate-500 mt-0.5">Gula (≈ ${toTeaspoons(p.sugarPerPack)} sdt)</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5">
              <div class="font-display text-xl font-extrabold text-slate-900">${p.calories}</div>
              <div class="text-xs text-slate-500 mt-0.5">Kalori (kkal)</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5">
              <div class="font-display text-xl font-extrabold text-slate-900">${p.fat}g</div>
              <div class="text-xs text-slate-500 mt-0.5">Lemak (${p.satFat}g jenuh)</div>
            </div>
            <div class="bg-[#F8FAF9] rounded-2xl p-3.5">
              <div class="font-display text-xl font-extrabold text-slate-900">${p.sodium}mg</div>
              <div class="text-xs text-slate-500 mt-0.5">Natrium</div>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px] bg-[#F4F7F5] rounded-xl px-4 py-2.5 text-slate-700">
            <span>Karbohidrat: <strong>${p.carbs}g</strong></span>
            <span>Protein: <strong>${p.protein}g</strong></span>
            <span>Gula Tambahan: <strong>${p.addedSugar}g</strong></span>
            <span>Batas 50g: <strong class="${st.textClass}">${pct}%</strong></span>
          </div>
          <p class="text-[14px] sm:text-[15px] text-slate-700 leading-relaxed">
            <strong class="text-slate-900">Penjelasan Label:</strong> ${escapeHtml(p.summary)} ${escapeHtml(p.servingNote)} ${escapeHtml(p.sugarTypeNote)}
          </p>
        </div>
      `;

      const autoRecs = getMixedScanRecommendations(p.category, p.id);
      const autoRecHtml = autoRecs.length > 0 ? `
        <div class="space-y-3 pt-1">
          <div class="text-xs sm:text-sm font-bold text-[#0B3B36] flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-[#059669]"></span>
            <span>${pl.isUnknown || !pl.foundInCatalog
              ? 'Rekomendasi Minuman Rendah Gula dari Sugar Check! (Cocok untuk Kamu)'
              : `Rekomendasi Lebih Sehat & Rendah Gula (Kategori ${escapeHtml(p.category)})`}</span>
          </div>
          <div class="grid grid-cols-1 gap-2.5">
            ${autoRecs.map(r => {
              const rst = getSugarStatus(r.sugarPerPack);
              const reason = buildRecommendationReason(r, p, Boolean(pl.isUnknown));
              return `
                <div class="p-4 rounded-2xl bg-[#F8FAF9] space-y-2">
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-white border border-slate-200/70" style="background-color:${r.colorBg}">${getBeverageSVG(r, 'w-8 h-8')}</div>
                      <div class="min-w-0">
                        <div class="text-sm font-bold text-slate-900 truncate">${escapeHtml(r.name)} <span class="font-medium text-slate-500">(${escapeHtml(r.brand)})</span></div>
                        <div class="text-xs text-slate-600"><strong class="${rst.textClass}">${r.sugarPerPack}g gula</strong> (≈ ${toTeaspoons(r.sugarPerPack)} sdt) &bull; ${r.calories} kkal</div>
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button type="button" onclick="openProductDetail('${r.id}')" class="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#0B3B36] text-xs font-bold text-slate-700">Detail</button>
                      <button type="button" onclick="addProductIdToDailyLog('${r.id}')" class="px-3 py-1.5 rounded-xl bg-[#0B3B36] hover:bg-[#115E59] text-white text-xs font-bold">+ Catat</button>
                    </div>
                  </div>
                  <p class="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                    <strong class="text-[#059669]">Alasan cocok:</strong> ${escapeHtml(reason)}
                  </p>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : '';

      return `
        <article data-chat-msg="${idx}" data-sender="gulu" class="w-full">
          ${renderGuluTopLabel(msg.time)}
          <div class="bg-white sm:bg-transparent rounded-2xl sm:rounded-none p-4 sm:p-0 border border-slate-200/80 sm:border-0 shadow-sm sm:shadow-none space-y-5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#E6F4F1] text-[#0B3B36]">${escapeHtml(pl.sourceLabel)}</span>
              ${!pl.isUnknown ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${st.badgeClass}"><span class="w-2 h-2 rounded-full ${st.dotClass}"></span>${st.label}</span>` : ''}
            </div>

            ${mediaHtml}
            ${titleWhenPhoto}
            ${translationHtml}
            ${healthVerdictHtml}
            ${nutritionBlock}
            ${autoRecHtml}

            <div class="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5">
              ${!pl.isUnknown ? `
                <button type="button" onclick="handleGuluAddScannedToLog('${msg.scanKey}')" class="btn-tactile flex-1 py-3 px-4 rounded-xl bg-[#0B3B36] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold">
                  + Tambahkan ke Catatan Harian Gula
                </button>
              ` : ''}
              <button type="button" onclick="handleGuluRecommendForScan('${msg.scanKey}')" class="btn-tactile flex-1 py-3 px-4 rounded-xl bg-[#F4F7F5] hover:bg-[#E6F4F1] border border-[#0B3B36]/25 text-[#0B3B36] text-xs sm:text-sm font-bold">
                Lihat Rekomendasi Lainnya
              </button>
            </div>
          </div>
        </article>
      `;
    }

    // 2. Kartu Rekomendasi Minuman Rendah Gula (Gaya Editorial Luas)
    if (msg.type === 'recommend_card') {
      const recs = msg.recommendations || [];
      return `
        <article data-chat-msg="${idx}" data-sender="gulu" class="w-full">
          ${renderGuluTopLabel(msg.time)}
          <div class="bg-white sm:bg-transparent rounded-2xl sm:rounded-none p-4 sm:p-0 border border-slate-200/80 sm:border-0 shadow-sm sm:shadow-none space-y-3">
            <div class="text-xs font-bold text-[#059669] uppercase tracking-wider">Rekomendasi Rendah Gula &mdash; Kategori ${escapeHtml(msg.category)}</div>
            <p class="text-[14px] sm:text-[15px] text-slate-700 leading-relaxed">
              Sebagai alternatif yang jauh lebih aman dari <strong>${escapeHtml(msg.sourceName)}</strong>, berikut pilihan minuman rendah gula dari katalog Sugar Check!:
            </p>
            <div class="space-y-2.5">
              ${recs.map(r => {
                const st = getSugarStatus(r.sugarPerPack);
                return `
                  <div class="p-3.5 rounded-2xl bg-[#F8FAF9] border border-slate-200/80 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background-color:${r.colorBg}">${getBeverageSVG(r, 'w-8 h-8')}</div>
                      <div class="min-w-0">
                        <div class="text-sm font-bold text-slate-900 truncate">${escapeHtml(r.name)} (${escapeHtml(r.brand)})</div>
                        <div class="text-xs text-slate-600"><strong class="${st.textClass}">${r.sugarPerPack}g gula</strong> (≈ ${toTeaspoons(r.sugarPerPack)} sdt) &bull; ${r.calories} kkal</div>
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button type="button" onclick="openProductDetail('${r.id}')" class="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#0B3B36] text-xs font-bold text-slate-700">Detail</button>
                      <button type="button" onclick="addProductIdToDailyLog('${r.id}')" class="px-3 py-1.5 rounded-xl bg-[#0B3B36] text-white text-xs font-bold">+ Catat</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </article>
      `;
    }

    // 3. Kartu Peringatan Out-of-Scope (Full Width)
    if (msg.type === 'warning') {
      return `
        <article data-chat-msg="${idx}" data-sender="gulu" class="w-full">
          ${renderGuluTopLabel(msg.time, 'bg-[#CA8A04]')}
          <div class="rounded-2xl p-4 sm:p-5 bg-yellow-50 text-yellow-950 border border-yellow-300 space-y-2 text-[14px] sm:text-[15px] leading-relaxed">
            <div class="text-xs font-extrabold uppercase tracking-wider text-yellow-900 flex items-center gap-1.5">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              <span>Peringatan &mdash; Pertanyaan di Luar Topik Sugar Check!</span>
            </div>
            <div class="space-y-2.5">${formatGuluEditorialText(msg.text)}</div>
          </div>
        </article>
      `;
    }

    // 4. Pesan Pengguna (Rata Kanan Proporsional ala Gemini)
    if (isUser) {
      return `
        <div data-chat-msg="${idx}" data-sender="user" class="flex justify-end">
          <div class="max-w-[88%] sm:max-w-[75%] rounded-2xl rounded-br-md px-4 py-2.5 sm:px-5 sm:py-3 bg-[#0B3B36] text-white text-[14px] sm:text-[15px] leading-relaxed shadow-sm">
            <div class="whitespace-pre-line">${escapeHtml(msg.text)}</div>
            <div class="text-xs mt-1 text-teal-100/75 text-right">${escapeHtml(msg.time)}</div>
          </div>
        </div>
      `;
    }

    // 5. Balasan Teks Gulu AI (Editorial Luas 100% Lebar Kolom Baca ala Gemini)
    return `
      <article data-chat-msg="${idx}" data-sender="gulu" class="w-full">
        ${renderGuluTopLabel(msg.time)}
        <div class="bg-white sm:bg-transparent rounded-2xl sm:rounded-none p-4 sm:p-0 border border-slate-200/80 sm:border-0 shadow-sm sm:shadow-none text-[14px] sm:text-[15px] text-slate-800 leading-[1.7] space-y-3">
          ${formatGuluEditorialText(msg.text)}
        </div>
      </article>
    `;
  }).join('');

  if (isTyping) {
    innerHtml += `
      <div class="w-full">
        ${renderGuluTopLabel('Mengetik...')}
        <div class="inline-flex items-center gap-1.5 bg-white border border-slate-200/80 rounded-2xl px-4 py-3 shadow-sm">
          <span class="w-2 h-2 rounded-full bg-[#0B3B36] typing-dot"></span>
          <span class="w-2 h-2 rounded-full bg-[#0B3B36] typing-dot"></span>
          <span class="w-2 h-2 rounded-full bg-[#0B3B36] typing-dot"></span>
        </div>
      </div>
    `;
  }

  container.innerHTML = `<div class="max-w-4xl mx-auto w-full px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">${innerHtml}</div>`;
  requestAnimationFrame(() => scrollChatSmart(isTyping));
}

function handleChatSubmit(event) {
  event.preventDefault();
  const input = document.getElementById('chat-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  sendMessageToGulu(text);
}

function sendQuickPrompt(text) {
  sendMessageToGulu(text);
}

function askGuluAboutProduct(productId) {
  const p = getProductById(productId);
  if (!p) return;
  closeProductModal();
  if (!appState.isLoggedIn) {
    appState.pendingRedirect = 'chat';
    openAuthGuardModal('Login terlebih dahulu agar Gulu AI dapat membantumu mengecek detail minuman ini.');
    return;
  }
  navigateTo('chat');
  setTimeout(() => {
    sendMessageToGulu(`Gulu, apakah ${p.name} (${p.brand}) aman diminum setiap hari?`);
  }, 200);
}

function sendMessageToGulu(userText) {
  appState.chatMessages.push({
    id: `u-${Date.now()}`,
    sender: 'user',
    type: 'text',
    text: userText,
    time: getCurrentTimeStr()
  });
  renderChatMessages(true);

  setTimeout(() => {
    const response = generateGuluReply(userText);
    appState.chatMessages.push({
      id: `g-${Date.now()}`,
      sender: 'gulu',
      type: response.type || 'text',
      text: response.text,
      time: getCurrentTimeStr()
    });
    renderChatMessages(false);
  }, 520);
}

function generateGuluReply(query) {
  const q = String(query || '').toLowerCase();
  const limit = getUserDailyLimit();
  const todayStr = getDateKey();
  const todayTotal = getDayTotalSugar(todayStr);
  const remainingQuota = Math.max(limit - todayTotal, 0);
  const isDiabetesMode = appState.profileQuiz && appState.profileQuiz.goal === 'diabetes';

  // SKILL 1: Penjaga Topik Ramah (Gantikan kotak kuning kaku dengan jawaban ramah & natural)
  const nonBeverageOrOffTopic = /politik|saham|crypto|cuaca|sabun|shampoo|kosmetik|skincare|sepatu|film|bola|koding|coding|nasi goreng|mie instan|snack|keripik|roti|biskuit/;
  if (nonBeverageOrOffTopic.test(q)) {
    return {
      type: 'text',
      text: `Maaf ya, ${appState.user.name}, topik atau barang tersebut berada di luar fokus Sugar Check!. Saya khusus membantu mengecek kadar gula minuman kemasan & saset, membandingkan nutrisi, dan menjaga target gula harianmu (${limit}g/hari). Ada minuman yang ingin kamu cek hari ini?`
    };
  }

  // Link Rujukan Resmi (Allowlist) — HANYA muncul pada topik edukasi kesehatan umum
  if (/kemenkes|who|bpom|batas.*gula|dampak.*gula|bahaya.*gula|pemanis buatan|pemanis non/.test(q)) {
    const linksText = OFFICIAL_HEALTH_LINKS.map(l => `• ${l.title}: ${l.url}`).join('\n');
    return {
      type: 'text',
      text: `Pedoman Batas Gula Harian & Edukasi Umum:\n• Kemenkes RI: Maksimal 50g/hari (≈ 12,5 sdt) untuk orang dewasa sehat.\n• WHO / AHA (Ideal Ketat): Di bawah 25g/hari (≈ 6 sdt) untuk menjaga metabolisme dan gula darah.\n• Target Pribadimu Saat Ini: ${limit}g/hari (sisa jatah hari ini: ${remainingQuota}g).\n\nRujukan Resmi Terverifikasi:\n${linksText}`
    };
  }

  // SKILL 4: Personal Daily & Multi-Day Sugar Coach (Riwayat 3–7 Hari & Penyebab Overlimit)
  if (/riwayat|overlimit|sisa jatah|kenapa.*lebih|pola.*minum|3.?7 hari|evaluasi harian/.test(q)) {
    const allDates = Object.keys(appState.dailyHistory || {}).sort().slice(-7);
    const items = allDates.flatMap(d => appState.dailyHistory[d] || []);
    if (!items.length) {
      return {
        type: 'text',
        text: `1. Status Hari Ini: Asupan gulamu masih 0g / ${limit}g (sisa jatah ${limit}g).\n2. Analisis Riwayat 3–7 Hari: Belum ada minuman yang dicatat. Catat minumanmu dari halaman Produk atau Scan agar Gulu bisa mendeteksi kategori penyumbang gula terbesar dan jam rawan minum manismu.`
      };
    }
    const catTotals = {};
    let morningG = 0, afternoonG = 0, nightG = 0;
    items.forEach(it => {
      const cat = it.category || 'Lainnya';
      catTotals[cat] = (catTotals[cat] || 0) + (Number(it.sugarPerPack) || 0);
      const hr = parseInt(String(it.time || '12:00').split(':')[0], 10);
      if (hr < 12) morningG += it.sugarPerPack;
      else if (hr < 18) afternoonG += it.sugarPerPack;
      else nightG += it.sugarPerPack;
    });
    const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
    const overDays = allDates.filter(d => getDayTotalSugar(d) >= limit).length;
    const peakWindow = afternoonG >= morningG && afternoonG >= nightG ? 'siang–sore hari (12.00–17.59)' : morningG >= nightG ? 'pagi hari (sebelum 12.00)' : 'malam hari (18.00 ke atas)';

    return {
      type: 'text',
      text: `1. Sisa Jatah Gula Hari Ini: Total konsumsimu ${todayTotal}g dari target pribadi ${limit}g (sisa ${remainingQuota}g).\n2. Diagnosis Riwayat (${allDates.length} hari terakhir): Kamu mencapai/melewati target di ${overDays} hari. Penyumbang gula terbesar berasal dari kategori ${topCat[0]} (${topCat[1]}g), dengan jam rawan konsumsi manis pada ${peakWindow}.\n3. Saran Tukar Minuman & Hidrasi: Ganti 1 minuman ${topCat[0]} harianmu dengan opsi tawar 0g (seperti Ito En Oi Ocha atau Air Mineral) dan biasakan minum 1 gelas air putih setiap sebelum membeli minuman kemasan.`
    };
  }

  // SKILL 2: Perbandingan ("bandingkan X vs Y")
  if (/bandingkan|\bvs\b|lawan/.test(q)) {
    const matched = PRODUCTS.filter(p => q.includes(p.name.toLowerCase()) || q.includes(p.brand.toLowerCase()));
    const unique = [];
    const seen = new Set();
    for (const p of matched) {
      if (!seen.has(p.brand)) { unique.push(p); seen.add(p.brand); }
      if (unique.length === 2) break;
    }
    if (unique.length === 2) {
      const [a, b] = unique;
      const diff = Math.abs(a.sugarPerPack - b.sugarPerPack);
      const winner = a.sugarPerPack <= b.sugarPerPack ? a : b;
      return {
        type: 'text',
        text: `Perbandingan ${a.name} (${a.size}) vs ${b.name} (${b.size}):\n• ${a.name}: ${a.sugarPerPack}g gula (≈ ${toTeaspoons(a.sugarPerPack)} sdt) | ${formatSweetenerText(a.sweetenerType)}\n• ${b.name}: ${b.sugarPerPack}g gula (≈ ${toTeaspoons(b.sugarPerPack)} sdt) | ${formatSweetenerText(b.sweetenerType)}\n\nKesimpulan: ${winner.name} lebih rendah gula dengan selisih ${diff}g (≈ ${toTeaspoons(diff)} sdt).`
      };
    }
  }

  // Pencocokan produk spesifik (4 Lapisan Jawaban + Skill 3 Sachet & Sweetener Advisor)
  let bestMatch = null;
  let bestScore = 0;
  PRODUCTS.forEach(p => {
    const nameLower = p.name.toLowerCase();
    const brandLower = p.brand.toLowerCase();
    let score = 0;
    if (q.includes(nameLower)) score += 14;
    if (q.includes(brandLower) && brandLower.length >= 3) score += 6;
    (nameLower + ' ' + brandLower).split(/\s+/).filter(t => t.length >= 3).forEach(t => {
      if (q.includes(t)) score += 2;
    });
    if (score > bestScore && score >= 5) {
      bestScore = score;
      bestMatch = p;
    }
  });

  if (bestMatch && !/terendah|rendah gula|bawah 5|rekomendasi/.test(q)) {
    const st = getSugarStatus(bestMatch.sugarPerPack);
    const pct = toDailyPercent(bestMatch.sugarPerPack);
    const alts = getLowSugarRecommendations(bestMatch.category, bestMatch.id, 2);
    const sachetAdvice = bestMatch.packagingType === 'sachet'
      ? `\n• Catatan Saset (Skill 3): Angka ${bestMatch.sugarPerPack}g adalah takaran murni 1 saset (${bestMatch.servingSizeGuide}) — hindari menambah gula pasir atau kental manis.`
      : '';
    const sweetenerAdvice = bestMatch.sweetenerType === 'pemanis_non_kalori'
      ? '\n• Info Pemanis: Menggunakan pemanis non-kalori (0g gula pasir), tetap utamakan air putih untuk hidrasi utama.'
      : '';
    const afterDrinkRem = Math.max(remainingQuota - bestMatch.sugarPerPack, 0);
    const quotaImpact = bestMatch.sugarPerPack > remainingQuota
      ? `Meminum 1 kemasan ini akan melewati sisa jatah gulamu hari ini (${remainingQuota}g dari target ${limit}g).`
      : `Setelah meminum ini, sisa jatah gulamu hari ini masih ${afterDrinkRem}g dari target ${limit}g.`;
    const altLine = alts.length
      ? `\n\n4. Rekomendasi Smart Swap Lebih Sehat:\n` + alts.map(a => `• ${a.name} (${a.brand}): ${a.sugarPerPack}g gula — ${buildRecommendationReason(a, bestMatch, false)}`).join('\n')
      : '';

    return {
      type: 'text',
      text: `1. Status Kelayakan ${bestMatch.name} (${bestMatch.size}): ${st.label} — mengandung ${bestMatch.sugarPerPack}g gula (≈ ${toTeaspoons(bestMatch.sugarPerPack)} sdt | ${pct}% dari target ${limit}g).\n2. Bedah Label & Pemanis: Alami ${bestMatch.naturalSugar}g vs Tambahan ${bestMatch.addedSugar}g (${formatSweetenerText(bestMatch.sweetenerType)}). ${bestMatch.labelAlert}.${sachetAdvice}${sweetenerAdvice}\n3. Pengaruh ke Sisa Jatah Hari Ini: ${quotaImpact}${altLine}`
    };
  }

  // SKILL 2: Pencarian & Rekomendasi Spesifik ("kopi saset terendah gula", "rekomendasi diabetes", dll.)
  if (/rekomendasi|rendah gula|terendah|paling sedikit|bawah 5|0g|alternatif|diabetes/.test(q)) {
    let pool = PRODUCTS.filter(p => (isDiabetesMode || q.includes('diabetes')) ? p.diabeticSafe === 'Ya' : p.sugarPerPack <= 5);
    if (q.includes('saset') || q.includes('sachet')) pool = pool.filter(p => p.packagingType === 'sachet');
    else if (q.includes('siap minum') || q.includes('botol')) pool = pool.filter(p => p.packagingType === 'rtd');

    if (q.includes('kopi') && q.includes('teh')) pool = pool.filter(p => p.category === 'Kopi' || p.category === 'Teh' || p.searchKeywords.includes('kopi') || p.searchKeywords.includes('teh'));
    else if (q.includes('kopi')) pool = pool.filter(p => p.category === 'Kopi' || p.searchKeywords.includes('kopi'));
    else if (q.includes('teh')) pool = pool.filter(p => p.category === 'Teh' || p.searchKeywords.includes('teh'));
    else if (q.includes('susu') || q.includes('milk')) pool = pool.filter(p => p.category === 'Milk');
    else if (q.includes('soda')) pool = pool.filter(p => p.category === 'Soda');
    else if (q.includes('yogurt')) pool = pool.filter(p => p.category === 'Yogurt');
    else if (q.includes('jus') || q.includes('juice')) pool = pool.filter(p => p.category === 'Juice');
    else if (q.includes('kelapa') || q.includes('coconut')) pool = pool.filter(p => p.category === 'Ice Coconut');

    pool.sort((a, b) => a.sugarPerPack - b.sugarPerPack || a.calories - b.calories);
    const shown = pool.slice(0, 6);
    const listText = shown.map(p => `• [${p.packagingType === 'sachet' ? 'Saset' : 'Siap Minum'}] ${p.name} (${p.brand}, ${p.size}): ${p.sugarPerPack}g gula — ${formatSweetenerText(p.sweetenerType)}`).join('\n');
    return {
      type: 'text',
      text: `Berikut pilihan terbaik dari ${PRODUCTS.length} produk terverifikasi (disesuaikan dengan target ${limit}g/hari):\n\n${listText}\n\nKamu bisa membandingkan hingga 6 produk sekaligus di halaman Produk.`
    };
  }

  if (/^(halo|hai|hi|hello|pagi|siang|sore|malam|terima kasih|makasih|thanks|oke|ok|produk|katalog|daftar|menu)\b/.test(q)) {
    return {
      type: 'text',
      text: `Halo, ${appState.user.name}! Target gula harianmu saat ini ${limit}g/hari (sisa hari ini: ${remainingQuota}g).\n\nSaya siap membantu mengecek ${PRODUCTS.length} produk minuman siap minum & saset, membandingkan produk, atau mengevaluasi riwayat catatan gulamu!`
    };
  }

  // Fallback sopan untuk pertanyaan umum di luar data spesifik
  const domainKeywords = /gula|minum|minuman|kemasan|saset|sachet|kalori|lemak|protein|karbo|natrium|garam|gizi|nutrisi|diet|sehat|diabetes|manis|tawar|kopi|teh|susu|jus|yogurt|soda|kelapa|barcode|scan|catatan|harian|sendok|katalog|banding|produk|sugar|drink|milk|juice|coffee|tea|water/;
  if (!domainKeywords.test(q)) {
    return {
      type: 'text',
      text: `Maaf ya, ${appState.user.name}, pertanyaanmu berada di luar fokus Sugar Check!. Saya khusus membantu cek kadar gula minuman kemasan & saset, rekomendasi rendah gula, dan pemantauan target gula harianmu (${limit}g/hari). Yuk tanya seputar minuman atau cek label kemasanmu!`
    };
  }

  return {
    type: 'text',
    text: `Saya belum menemukan nama produk spesifik tersebut. Coba sebutkan nama produk (misal: "Kapal Api Special Mix", "Ultra Milk", "Ito En Oi Ocha", "kopi saset terendah gula") atau gunakan tombol + di bawah untuk memindai kemasan!`
  };
}

// =========================================================================
// 9. CATATAN HARIAN GULA (DETAIL PRODUK, RIWAYAT PER HARI & ALARM 50g)
// =========================================================================
function getDayLog(dateKey) {
  return Array.isArray(appState.dailyHistory[dateKey]) ? appState.dailyHistory[dateKey] : [];
}

function getDayTotalSugar(dateKey) {
  return getDayLog(dateKey).reduce((sum, item) => sum + (Number(item.sugarPerPack) || 0), 0);
}

function addProductIdToDailyLog(productId) {
  const p = getProductById(productId);
  if (!p) return;
  addItemToDailyLog(p);
}

function addItemToDailyLog(productObj) {
  if (!appState.isLoggedIn) {
    appState.pendingLogItem = productObj;
    appState.pendingRedirect = appState.currentPage;
    closeProductModal();
    openAuthGuardModal('Login dulu agar catatan gula harianmu dapat tersimpan.');
    return;
  }

  const todayKey = getDateKey();
  if (!Array.isArray(appState.dailyHistory[todayKey])) {
    appState.dailyHistory[todayKey] = [];
  }

  const entry = buildLogEntryFromProduct(productObj, getCurrentTimeStr());
  appState.dailyHistory[todayKey].unshift(entry);
  appState.selectedDateKey = todayKey;

  saveSession();
  renderDailyTracker();

  const newTotal = getDayTotalSugar(todayKey);
  if (newTotal >= getUserDailyLimit()) {
    startContinuousSugarAlarm();
    openWaterAlertModal(newTotal);
    const msgWarn = newTotal > getUserDailyLimit()
      ? `Peringatan! Total gula hari ini ${newTotal}g (melebihi batas 50g). Segera minum air putih!`
      : `Peringatan! Total gula hari ini sudah pas ${newTotal}g (memenuhi batas 50g). Segera minum air putih!`;
    showToast(msgWarn, 'error');
  } else {
    showToast(`${entry.name} (+${entry.sugarPerPack}g gula) ditambahkan ke Catatan Hari Ini.`);
  }
}

function removeFromDailyLog(dateKey, logId) {
  if (!Array.isArray(appState.dailyHistory[dateKey])) return;
  appState.dailyHistory[dateKey] = appState.dailyHistory[dateKey].filter(item => item.logId !== logId);
  saveSession();
  renderDailyTracker();
  showToast('Item dihapus dari catatan gula.', 'info');
}

function resetSelectedDayLog() {
  const key = appState.selectedDateKey || getDateKey();
  appState.dailyHistory[key] = [];
  saveSession();
  renderDailyTracker();
  showToast(`Catatan gula tanggal ${key} telah direset.`, 'info');
}

function selectHistoryDate(dateKey) {
  if (!dateKey) return;
  appState.selectedDateKey = dateKey;
  renderDailyTracker();
}

function renderDailyTracker() {
  const todayKey = getDateKey();
  const activeKey = appState.selectedDateKey || todayKey;
  const activeLogs = getDayLog(activeKey);
  const totalGram = getDayTotalSugar(activeKey);
  const todayTotal = getDayTotalSugar(todayKey);

  // Sync Navbar badge (selalu menampilkan total HARI INI)
  const navDaily = document.getElementById('nav-daily-sugar');
  const navDot = document.getElementById('nav-sugar-dot');
  if (navDaily) navDaily.textContent = `${todayTotal}g`;
  const navLim = document.getElementById('nav-daily-limit');
  if (navLim) navLim.textContent = `${getUserDailyLimit()}g`;
  if (navDot) {
    navDot.className = todayTotal <= 25
      ? 'w-2 h-2 rounded-full bg-[#059669]'
      : todayTotal < 50
        ? 'w-2 h-2 rounded-full bg-[#EAB308]'
        : 'w-2 h-2 rounded-full bg-[#DC2626]';
  }

  // Banner peringatan air putih (muncul otomatis jika HARI INI > 50g)
  const waterBanner = document.getElementById('overlimit-water-banner');
  const waterText = document.getElementById('overlimit-water-text');
  if (waterBanner) {
    if (todayTotal >= getUserDailyLimit()) {
      waterBanner.classList.remove('hidden');
      if (waterText) {
        const limNow = getUserDailyLimit();
        const bannerTitle = document.getElementById('overlimit-water-title');
        if (bannerTitle) bannerTitle.textContent = `Batas Gula Harian (${limNow}g) Terpenuhi — Segera Minum Air Putih!`;
        const diffMsg = todayTotal > limNow
          ? `melebihi batas ${limNow}g sebesar +${todayTotal - limNow}g`
          : `telah memenuhi batas harian ${limNow}g`;
        waterText.textContent = `Total gula hari ini sudah mencapai ${todayTotal}g (${diffMsg}). Hentikan dulu minuman manis kemasan dan segera perbanyak minum air putih.`;
      }
    } else {
      waterBanner.classList.add('hidden');
    }
  }

  const headingEl = document.getElementById('tracker-date-heading');
  const datePicker = document.getElementById('history-date-picker');
  if (headingEl) headingEl.textContent = `Catatan Gula — ${formatDateIndonesian(activeKey)}`;
  if (datePicker) datePicker.value = activeKey;

  const pct = toDailyPercent(totalGram);
  const barWidth = Math.min(pct, 100);
  const remaining = Math.max(getUserDailyLimit() - totalGram, 0);

  const totalEl = document.getElementById('tracker-total-gram');
  const tspEl = document.getElementById('tracker-total-tsp');
  const pctEl = document.getElementById('tracker-percent');
  const remEl = document.getElementById('tracker-remaining');
  const barEl = document.getElementById('tracker-progress-bar');
  const badgeEl = document.getElementById('tracker-status-badge');

  if (totalEl) totalEl.textContent = `${totalGram}g`;
  if (tspEl) tspEl.textContent = `(≈ ${toTeaspoons(totalGram)} sdt)`;
  if (pctEl) pctEl.textContent = `${pct}% dari batas harian`;
  if (remEl) {
    remEl.textContent = totalGram > getUserDailyLimit()
      ? `Melebihi batas +${totalGram - getUserDailyLimit()}g`
      : `Sisa jatah: ${remaining}g`;
  }

  if (barEl && badgeEl && totalEl) {
    if (totalGram <= 25) {
      barEl.className = 'h-full bg-[#059669] rounded-full transition-all duration-500';
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800';
      badgeEl.textContent = 'Hijau — Masih Aman';
      totalEl.className = 'font-display text-3xl font-extrabold text-[#0B3B36]';
    } else if (totalGram < 50) {
      barEl.className = 'h-full bg-[#EAB308] rounded-full transition-all duration-500';
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-900';
      badgeEl.textContent = 'Kuning — Mendekati Batas';
      totalEl.className = 'font-display text-3xl font-extrabold text-[#CA8A04]';
    } else {
      barEl.className = 'h-full bg-[#DC2626] rounded-full transition-all duration-500';
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800';
      badgeEl.textContent = totalGram > 50 ? 'Merah — Melebihi Batas 50g' : 'Merah — Batas 50g Terpenuhi';
      totalEl.className = 'font-display text-3xl font-extrabold text-[#DC2626]';
    }
    barEl.style.width = `${barWidth}%`;
  }

  // Detail Produk Lengkap di Bawah Meteran Kadar Gula
  const listEl = document.getElementById('daily-log-list');
  if (listEl) {
    if (activeLogs.length === 0) {
      listEl.innerHTML = `
        <div class="text-center py-8 bg-[#F8FAF9] rounded-2xl border border-dashed border-slate-200 space-y-2">
          <div class="w-10 h-10 mx-auto rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>
          </div>
          <p class="text-xs text-slate-500">Belum ada minuman yang dicatat pada tanggal ini.</p>
        </div>
      `;
    } else {
      listEl.innerHTML = activeLogs.map(item => {
        const st = getSugarStatus(item.sugarPerPack);
        const itemPct = toDailyPercent(item.sugarPerPack);
        return `
          <div class="p-4 rounded-2xl bg-[#F8FAF9] space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden bg-white" style="background-color:${item.colorBg}">
                  ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${escapeHtml(item.name)}" class="w-full h-full object-cover" />` : getBeverageSVG(item, 'w-9 h-9')}
                </div>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-sm font-bold text-slate-900 truncate">${escapeHtml(item.name)}</span>
                    <span class="px-2 py-0.5 rounded-full text-xs font-bold border ${st.badgeClass}">${st.shortLabel}</span>
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(item.brand)} &bull; ${escapeHtml(item.size)} &bull; ${escapeHtml(item.time)}</div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <div class="font-display text-lg font-extrabold ${st.textClass}">${item.sugarPerPack}g</div>
                <div class="text-xs text-slate-500">≈ ${toTeaspoons(item.sugarPerPack)} sdt</div>
              </div>
            </div>

            <!-- Baris Aksi Ringkas -->
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
              <button type="button" onclick="toggleLogItemDetail(${item.logId})"
                class="text-xs font-bold text-[#0B3B36] hover:text-[#115E59] flex items-center gap-1 py-1">
                <span>Detail Gizi</span>
                <svg id="log-chevron-${item.logId}" class="w-3.5 h-3.5 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </button>
              <div class="flex items-center gap-2">
                ${item.productId && getProductById(item.productId) ? `
                  <button type="button" onclick="openProductDetail('${item.productId}')" class="px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0B3B36] text-xs font-bold text-[#0B3B36]">Info Produk</button>
                ` : ''}
                <button type="button" onclick="removeFromDailyLog('${activeKey}', ${item.logId})" title="Hapus" aria-label="Hapus item" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors">
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              </div>
            </div>

            <!-- Accordion 6 Kotak Rincian Nutrisi (Tersembunyi Default agar Tidak Sesak) -->
            <div id="log-detail-${item.logId}" class="hidden grid grid-cols-2 sm:grid-cols-3 gap-2 text-center pt-1">
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-extrabold ${st.textClass}">${item.sugarPerPack}g</div>
                <div class="text-xs text-slate-500">Total Gula</div>
              </div>
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-bold text-slate-800">${item.addedSugar}g</div>
                <div class="text-xs text-slate-500">Gula Tambahan</div>
              </div>
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-bold text-slate-800">${item.calories} kkal</div>
                <div class="text-xs text-slate-500">Kalori</div>
              </div>
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-bold text-slate-800">${item.fat}g</div>
                <div class="text-xs text-slate-500">Lemak</div>
              </div>
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-bold text-slate-800">${item.sodium}mg</div>
                <div class="text-xs text-slate-500">Natrium</div>
              </div>
              <div class="bg-white rounded-xl p-2.5">
                <div class="text-sm font-bold ${st.textClass}">${itemPct}%</div>
                <div class="text-xs text-slate-500">Dari Batas 50g</div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  renderSugarCalendarGrid();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeProductModal();
    closeAuthGuardModal();
    closeWaterAlertModal();
  }
});

// =========================================================================
// 10. INISIALISASI APLIKASI (AMAN DI SEMUA BROWSER & LIVE SERVER)
// =========================================================================
function bootSugarCheckApp() {
  if (window.__sugarCheckBooted) return;
  window.__sugarCheckBooted = true;
  try {
    if (typeof addItemToDailyLog === 'function') window.addItemToDailyLog = addItemToDailyLog;
    if (typeof addProductIdToDailyLog === 'function') window.addProductIdToDailyLog = addProductIdToDailyLog;
    if (typeof addRecentlyViewed === 'function') window.addRecentlyViewed = addRecentlyViewed;
    if (typeof analyzeManualPhotoToGulu === 'function') window.analyzeManualPhotoToGulu = analyzeManualPhotoToGulu;
    if (typeof animateModalOpen === 'function') window.animateModalOpen = animateModalOpen;
    if (typeof animatePageEntrance === 'function') window.animatePageEntrance = animatePageEntrance;
    if (typeof animateProductCards === 'function') window.animateProductCards = animateProductCards;
    if (typeof askGuluAboutProduct === 'function') window.askGuluAboutProduct = askGuluAboutProduct;
    if (typeof buildLogEntryFromProduct === 'function') window.buildLogEntryFromProduct = buildLogEntryFromProduct;
    if (typeof buildRecommendationReason === 'function') window.buildRecommendationReason = buildRecommendationReason;
    if (typeof calculateAgeFromDOB === 'function') window.calculateAgeFromDOB = calculateAgeFromDOB;
    if (typeof captureCurrentVideoFrame === 'function') window.captureCurrentVideoFrame = captureCurrentVideoFrame;
    if (typeof captureLivePhotoAndAnalyze === 'function') window.captureLivePhotoAndAnalyze = captureLivePhotoAndAnalyze;
    if (typeof clearComparison === 'function') window.clearComparison = clearComparison;
    if (typeof closeAuthGuardModal === 'function') window.closeAuthGuardModal = closeAuthGuardModal;
    if (typeof closeAuthGuardOnBackdrop === 'function') window.closeAuthGuardOnBackdrop = closeAuthGuardOnBackdrop;
    if (typeof closeModalOnBackdrop === 'function') window.closeModalOnBackdrop = closeModalOnBackdrop;
    if (typeof closeProductModal === 'function') window.closeProductModal = closeProductModal;
    if (typeof closeWaterAlertModal === 'function') window.closeWaterAlertModal = closeWaterAlertModal;
    if (typeof closeWaterAlertOnBackdrop === 'function') window.closeWaterAlertOnBackdrop = closeWaterAlertOnBackdrop;
    if (typeof compareFromHome === 'function') window.compareFromHome = compareFromHome;
    if (typeof completeLogin === 'function') window.completeLogin = completeLogin;
    if (typeof computeRecommendedDailyLimit === 'function') window.computeRecommendedDailyLimit = computeRecommendedDailyLimit;
    if (typeof continueAsGuest === 'function') window.continueAsGuest = continueAsGuest;
    if (typeof cosineSimilarity7D === 'function') window.cosineSimilarity7D = cosineSimilarity7D;
    if (typeof createInitialDailyHistory === 'function') window.createInitialDailyHistory = createInitialDailyHistory;
    if (typeof detectLabelLanguage === 'function') window.detectLabelLanguage = detectLabelLanguage;
    if (typeof escapeHtml === 'function') window.escapeHtml = escapeHtml;
    if (typeof formatDateIndonesian === 'function') window.formatDateIndonesian = formatDateIndonesian;
    if (typeof formatGuluEditorialText === 'function') window.formatGuluEditorialText = formatGuluEditorialText;
    if (typeof formatSweetenerText === 'function') window.formatSweetenerText = formatSweetenerText;
    if (typeof generateGuluReply === 'function') window.generateGuluReply = generateGuluReply;
    if (typeof getBeverageSVG === 'function') window.getBeverageSVG = getBeverageSVG;
    if (typeof getCurrentTimeStr === 'function') window.getCurrentTimeStr = getCurrentTimeStr;
    if (typeof getDateKey === 'function') window.getDateKey = getDateKey;
    if (typeof getDayLog === 'function') window.getDayLog = getDayLog;
    if (typeof getDayTotalSugar === 'function') window.getDayTotalSugar = getDayTotalSugar;
    if (typeof getHarmonizedAgeInfo === 'function') window.getHarmonizedAgeInfo = getHarmonizedAgeInfo;
    if (typeof getLowSugarRecommendations === 'function') window.getLowSugarRecommendations = getLowSugarRecommendations;
    if (typeof getOffsetDateKey === 'function') window.getOffsetDateKey = getOffsetDateKey;
    if (typeof getProductById === 'function') window.getProductById = getProductById;
    if (typeof getProductVisualHtml === 'function') window.getProductVisualHtml = getProductVisualHtml;
    if (typeof getSugarStatus === 'function') window.getSugarStatus = getSugarStatus;
    if (typeof getUnlockedAudioContext === 'function') window.getUnlockedAudioContext = getUnlockedAudioContext;
    if (typeof getUserDailyLimit === 'function') window.getUserDailyLimit = getUserDailyLimit;
    if (typeof goToCategory === 'function') window.goToCategory = goToCategory;
    if (typeof goToLoginFromGuard === 'function') window.goToLoginFromGuard = goToLoginFromGuard;
    if (typeof handleAuthPhotoSelect === 'function') window.handleAuthPhotoSelect = handleAuthPhotoSelect;
    if (typeof handleAuthSubmit === 'function') window.handleAuthSubmit = handleAuthSubmit;
    if (typeof handleChatSubmit === 'function') window.handleChatSubmit = handleChatSubmit;
    if (typeof handleGuluAddScannedToLog === 'function') window.handleGuluAddScannedToLog = handleGuluAddScannedToLog;
    if (typeof handleGuluRecommendForScan === 'function') window.handleGuluRecommendForScan = handleGuluRecommendForScan;
    if (typeof handleLogout === 'function') window.handleLogout = handleLogout;
    if (typeof handleManualBarcodeSubmit === 'function') window.handleManualBarcodeSubmit = handleManualBarcodeSubmit;
    if (typeof handleManualPhotoUpload === 'function') window.handleManualPhotoUpload = handleManualPhotoUpload;
    if (typeof handleProfilePhotoUpload === 'function') window.handleProfilePhotoUpload = handleProfilePhotoUpload;
    if (typeof handleProfileSave === 'function') window.handleProfileSave = handleProfileSave;
    if (typeof handleQuickImageScan === 'function') window.handleQuickImageScan = handleQuickImageScan;
    if (typeof handleSearch === 'function') window.handleSearch = handleSearch;
    if (typeof initChat === 'function') window.initChat = initChat;
    if (typeof initScannerUI === 'function') window.initScannerUI = initScannerUI;
    if (typeof initSmoothScrollAndGSAP === 'function') window.initSmoothScrollAndGSAP = initSmoothScrollAndGSAP;
    if (typeof inspectImageQualityAndAspect === 'function') window.inspectImageQualityAndAspect = inspectImageQualityAndAspect;
    if (typeof loadSession === 'function') window.loadSession = loadSession;
    if (typeof loginWithDemoAccount === 'function') window.loginWithDemoAccount = loginWithDemoAccount;
    if (typeof lookupBarcodeAndSendToGulu === 'function') window.lookupBarcodeAndSendToGulu = lookupBarcodeAndSendToGulu;
    if (typeof maskEmail === 'function') window.maskEmail = maskEmail;
    if (typeof maskPhone === 'function') window.maskPhone = maskPhone;
    if (typeof matchProductByFilename === 'function') window.matchProductByFilename = matchProductByFilename;
    if (typeof navigateTo === 'function') window.navigateTo = navigateTo;
    if (typeof onLiveBarcodeDetected === 'function') window.onLiveBarcodeDetected = onLiveBarcodeDetected;
    if (typeof openAuthGuardModal === 'function') window.openAuthGuardModal = openAuthGuardModal;
    if (typeof openProductDetail === 'function') window.openProductDetail = openProductDetail;
    if (typeof openProfilPage === 'function') window.openProfilPage = openProfilPage;
    if (typeof openWaterAlertModal === 'function') window.openWaterAlertModal = openWaterAlertModal;
    if (typeof parseAndTranslateNutritionLabel === 'function') window.parseAndTranslateNutritionLabel = parseAndTranslateNutritionLabel;
    if (typeof pauseSmoothScroll === 'function') window.pauseSmoothScroll = pauseSmoothScroll;
    if (typeof playSugarLimitAlarm === 'function') window.playSugarLimitAlarm = playSugarLimitAlarm;
    if (typeof predictCategoryFromText === 'function') window.predictCategoryFromText = predictCategoryFromText;
    if (typeof prepareSplitWords === 'function') window.prepareSplitWords = prepareSplitWords;
    if (typeof previewSignupAge === 'function') window.previewSignupAge = previewSignupAge;
    if (typeof proceedSendCapturedPhoto === 'function') window.proceedSendCapturedPhoto = proceedSendCapturedPhoto;
    if (typeof quickCompareDemo === 'function') window.quickCompareDemo = quickCompareDemo;
    if (typeof readImageAsResizedDataUrl === 'function') window.readImageAsResizedDataUrl = readImageAsResizedDataUrl;
    if (typeof removeFromDailyLog === 'function') window.removeFromDailyLog = removeFromDailyLog;
    if (typeof removeProfilePhoto === 'function') window.removeProfilePhoto = removeProfilePhoto;
    if (typeof renderAvatarEl === 'function') window.renderAvatarEl = renderAvatarEl;
    if (typeof renderCategoryFilters === 'function') window.renderCategoryFilters = renderCategoryFilters;
    if (typeof renderChatMessages === 'function') window.renderChatMessages = renderChatMessages;
    if (typeof renderComparePanel === 'function') window.renderComparePanel = renderComparePanel;
    if (typeof renderDailyTracker === 'function') window.renderDailyTracker = renderDailyTracker;
    if (typeof renderGuluTopLabel === 'function') window.renderGuluTopLabel = renderGuluTopLabel;
    if (typeof renderHomeLowSugarShelf === 'function') window.renderHomeLowSugarShelf = renderHomeLowSugarShelf;
    if (typeof renderPackagingFilters === 'function') window.renderPackagingFilters = renderPackagingFilters;
    if (typeof renderProducts === 'function') window.renderProducts = renderProducts;
    if (typeof renderRecentlyViewed === 'function') window.renderRecentlyViewed = renderRecentlyViewed;
    if (typeof renderSugarLevelFilters === 'function') window.renderSugarLevelFilters = renderSugarLevelFilters;
    if (typeof resetChat === 'function') window.resetChat = resetChat;
    if (typeof resetFilters === 'function') window.resetFilters = resetFilters;
    if (typeof resetSelectedDayLog === 'function') window.resetSelectedDayLog = resetSelectedDayLog;
    if (typeof resumeSmoothScroll === 'function') window.resumeSmoothScroll = resumeSmoothScroll;
    if (typeof runCatalogScanToGulu === 'function') window.runCatalogScanToGulu = runCatalogScanToGulu;
    if (typeof runForeignLabelSample === 'function') window.runForeignLabelSample = runForeignLabelSample;
    if (typeof saveSession === 'function') window.saveSession = saveSession;
    if (typeof scrollChatSmart === 'function') window.scrollChatSmart = scrollChatSmart;
    if (typeof selectCategory === 'function') window.selectCategory = selectCategory;
    if (typeof selectHistoryDate === 'function') window.selectHistoryDate = selectHistoryDate;
    if (typeof selectPackaging === 'function') window.selectPackaging = selectPackaging;
    if (typeof selectQuizOption === 'function') window.selectQuizOption = selectQuizOption;
    if (typeof selectSugarLevel === 'function') window.selectSugarLevel = selectSugarLevel;
    if (typeof sendCapturedPhotoDirectlyToGulu === 'function') window.sendCapturedPhotoDirectlyToGulu = sendCapturedPhotoDirectlyToGulu;
    if (typeof sendMessageToGulu === 'function') window.sendMessageToGulu = sendMessageToGulu;
    if (typeof sendQuickPrompt === 'function') window.sendQuickPrompt = sendQuickPrompt;
    if (typeof sendScanResultToGulu === 'function') window.sendScanResultToGulu = sendScanResultToGulu;
    if (typeof setManualDailyLimit === 'function') window.setManualDailyLimit = setManualDailyLimit;
    if (typeof showCameraError === 'function') window.showCameraError = showCameraError;
    if (typeof showToast === 'function') window.showToast = showToast;
    if (typeof startLiveCamera === 'function') window.startLiveCamera = startLiveCamera;
    if (typeof stopLiveCamera === 'function') window.stopLiveCamera = stopLiveCamera;
    if (typeof switchAuthTab === 'function') window.switchAuthTab = switchAuthTab;
    if (typeof switchCameraFacing === 'function') window.switchCameraFacing = switchCameraFacing;
    if (typeof switchProfilTab === 'function') window.switchProfilTab = switchProfilTab;
    if (typeof switchScanMode === 'function') window.switchScanMode = switchScanMode;
    if (typeof syncTargetQuizUI === 'function') window.syncTargetQuizUI = syncTargetQuizUI;
    if (typeof syncUserProfileUI === 'function') window.syncUserProfileUI = syncUserProfileUI;
    if (typeof testOverLimitWarning === 'function') window.testOverLimitWarning = testOverLimitWarning;
    if (typeof toDailyPercent === 'function') window.toDailyPercent = toDailyPercent;
    if (typeof toTeaspoons === 'function') window.toTeaspoons = toTeaspoons;
    if (typeof toggleCompare === 'function') window.toggleCompare = toggleCompare;
    if (typeof toggleLiveCamera === 'function') window.toggleLiveCamera = toggleLiveCamera;
    if (typeof toggleLogItemDetail === 'function') window.toggleLogItemDetail = toggleLogItemDetail;
    if (typeof toggleMobileMenu === 'function') window.toggleMobileMenu = toggleMobileMenu;
    if (typeof togglePrivateEditMode === 'function') window.togglePrivateEditMode = togglePrivateEditMode;
    if (typeof toggleQuickPromptsBar === 'function') window.toggleQuickPromptsBar = toggleQuickPromptsBar;
    if (typeof toggleScanDemoPanel === 'function') window.toggleScanDemoPanel = toggleScanDemoPanel;
    if (typeof toggleSoundAlert === 'function') window.toggleSoundAlert = toggleSoundAlert;
    if (typeof updateAuthUI === 'function') window.updateAuthUI = updateAuthUI;
    if (typeof updateBottomDockVisibility === 'function') window.updateBottomDockVisibility = updateBottomDockVisibility;
    if (typeof updateLiveCameraUI === 'function') window.updateLiveCameraUI = updateLiveCameraUI;
    if (typeof updateSoundToggleUI === 'function') window.updateSoundToggleUI = updateSoundToggleUI;
    initSmoothScrollAndGSAP();
    loadSession();
    renderPackagingFilters();
    renderCategoryFilters();
    renderSugarLevelFilters();
    renderProducts(false);
    renderValidCatalogSources();
    renderHomeLowSugarShelf();
    renderRecentlyViewed();
    initScannerUI();
    initChat();
    renderDailyTracker();
    syncUserProfileUI();
    syncTargetQuizUI();
    updateAuthUI();
    updateSoundToggleUI();
    switchAuthTab('login');
    switchProfilTab('catatan');
    navigateTo('home');
  } catch (err) {
    console.error('Gagal memuat Sugar Check!:', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootSugarCheckApp);
} else {
  bootSugarCheckApp();
}
