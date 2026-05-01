// ===================================================
//  PAYFAST CONFIGURATION
//  ─────────────────────────────────────────────────
//  1. Register free at https://www.payfast.co.za
//  2. Go to Settings → Merchant Details
//  3. Copy your Merchant ID and Merchant Key below
//  4. Set sandbox: false when ready for real payments
// ===================================================
const PAYFAST = {
  merchantId:  "10000100",          // ← Replace with your PayFast Merchant ID
  merchantKey: "46f0cd694581a",     // ← Replace with your PayFast Merchant Key
  passphrase:  "",                  // ← Set if you configured one in PayFast settings
  sandbox:     true,                // ← Change to false for live real payments
};

// ===================================================
//  AUTH — secure browser-based accounts
//  Passwords are hashed with SHA-256 (Web Crypto API)
//  Accounts persist across sessions in localStorage
// ===================================================
let currentUser = null;
let _pendingCheckout = false;

// ── Crypto helpers ───────────────────────────────
async function hashPassword(password, salt) {
  const encoder = new TextEncoder();
  const data = encoder.encode(salt + password + "BG2025");
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

function genSalt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── User database (localStorage) ─────────────────
function getUsers() {
  try { return JSON.parse(localStorage.getItem("bg_users") || "{}"); } catch { return {}; }
}
function saveUsers(users) {
  localStorage.setItem("bg_users", JSON.stringify(users));
}
function getSession() {
  try { return JSON.parse(localStorage.getItem("bg_session") || "null"); } catch { return null; }
}
function saveSession(user) {
  localStorage.setItem("bg_session", user ? JSON.stringify(user) : "null");
}

// ── Restore session on page load ─────────────────
(function restoreSession() {
  const session = getSession();
  if (session) {
    currentUser = session;
    renderNavAuth(session);
  } else {
    renderNavAuth(null);
  }
})();

function renderNavAuth(user) {
  const area = document.getElementById("nav-auth-area");
  if (!area) return;
  if (user) {
    area.innerHTML = `
      <div class="nav-user">
        <span class="nav-user-name">Hi, ${user.firstName}</span>
        <button class="nav-logout-btn" onclick="logoutUser()">Sign Out</button>
      </div>`;
  } else {
    area.innerHTML = `<button class="nav-link nav-signin-btn" onclick="openAuth('login')">Sign In</button>`;
  }
}

function toggleMobileMenu() {
  const menu = document.getElementById("mobile-menu");
  const burger = document.getElementById("nav-hamburger");
  menu.classList.toggle("open");
  burger.classList.toggle("open");
}
function closeMobileMenu() {
  document.getElementById("mobile-menu").classList.remove("open");
  document.getElementById("nav-hamburger").classList.remove("open");
}

function openCollections() {
  const page = document.getElementById("collections-page");
  page.classList.add("open");
  document.body.style.overflow = "hidden";
  renderCollectionsGrid("all");
}
function closeCollections() {
  document.getElementById("collections-page").classList.remove("open");
  document.body.style.overflow = "";
}
function renderCollectionsGrid(filter) {
  const grid = document.getElementById("collections-grid");
  const filtered = filter === "all" ? products : products.filter(p => p.category === filter);
  grid.innerHTML = filtered.map(product => `
    <div class="product-card" data-id="${product.id}" onclick="openModal(${product.id})">
      ${product.badge ? `<div class="badge">${product.badge}</div>` : ""}
      <div class="product-img-wrap">
        <img class="product-photo" src="${product.image}" alt="${product.name}" loading="lazy" />
        <button class="quick-add" onclick="event.stopPropagation(); quickAdd(${product.id})">Quick Add</button>
      </div>
      <div class="product-info">
        <div class="product-name">${product.name}</div>
        <div class="product-price">R${product.price.toLocaleString()}</div>
        <div class="color-swatches">
          ${product.colors.map((c, i) => `
            <div class="color-swatch ${i === 0 ? "active" : ""}" style="background:${c.hex}" title="${c.name}" onclick="event.stopPropagation();"></div>
          `).join("")}
        </div>
      </div>
    </div>
  `).join("");
}
function filterCollections(filter, btn) {
  document.querySelectorAll("#collections-page .filter-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderCollectionsGrid(filter);
}

function openAbout() {
  document.getElementById("about-overlay").classList.add("open");
  document.body.style.overflow = "hidden";
}
function closeAbout() {
  document.getElementById("about-overlay").classList.remove("open");
  document.body.style.overflow = "";
}

function openAuth(tab = "login") {
  switchAuthTab(tab);
  document.getElementById("auth-overlay").classList.add("open");
  document.getElementById("auth-modal").classList.add("open");
  document.getElementById("auth-setup-notice").style.display = "none";
  document.body.style.overflow = "hidden";
}

function closeAuth() {
  document.getElementById("auth-overlay").classList.remove("open");
  document.getElementById("auth-modal").classList.remove("open");
  document.body.style.overflow = "";
}

function switchAuthTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".auth-form").forEach(f => f.classList.add("auth-hidden"));
  document.getElementById(`atab-${tab}`).classList.add("active");
  document.getElementById(`auth-${tab}-form`).classList.remove("auth-hidden");
  clearAuthErrors();
}

function clearAuthErrors() {
  document.querySelectorAll(".auth-error").forEach(e => {
    e.textContent = ""; e.style.display = "none"; e.classList.remove("success-msg");
  });
}

function showAuthError(id, msg, isSuccess = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.style.display = "block";
  el.classList.toggle("success-msg", isSuccess);
}

async function loginUser() {
  const email = document.getElementById("login-email").value.trim().toLowerCase();
  const pass  = document.getElementById("login-password").value;
  if (!email || !pass) return showAuthError("login-error", "Please enter your email and password.");

  const btn = document.getElementById("login-btn");
  btn.textContent = "Signing in…"; btn.disabled = true;

  try {
    const users = getUsers();
    const user  = users[email];
    if (!user) return showAuthError("login-error", "No account found with this email.");

    const hashed = await hashPassword(pass, user.salt);
    if (hashed !== user.passwordHash) return showAuthError("login-error", "Incorrect password.");

    const session = { email, firstName: user.firstName, lastName: user.lastName };
    currentUser = session;
    saveSession(session);
    renderNavAuth(session);
    closeAuth();
    if (_pendingCheckout) { _pendingCheckout = false; setTimeout(openCheckout, 300); }
  } finally {
    btn.textContent = "Sign In"; btn.disabled = false;
  }
}

async function registerUser() {
  const fname   = document.getElementById("reg-fname").value.trim();
  const lname   = document.getElementById("reg-lname").value.trim();
  const email   = document.getElementById("reg-email").value.trim().toLowerCase();
  const pass    = document.getElementById("reg-password").value;
  const confirm = document.getElementById("reg-confirm").value;

  if (!fname || !lname) return showAuthError("reg-error", "Please enter your first and last name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showAuthError("reg-error", "Please enter a valid email address.");
  if (pass.length < 8) return showAuthError("reg-error", "Password must be at least 8 characters.");
  if (pass !== confirm) return showAuthError("reg-error", "Passwords do not match.");

  const btn = document.getElementById("register-btn");
  btn.textContent = "Creating account…"; btn.disabled = true;

  try {
    const users = getUsers();
    if (users[email]) return showAuthError("reg-error", "An account with this email already exists.");

    const salt         = genSalt();
    const passwordHash = await hashPassword(pass, salt);

    users[email] = {
      firstName: fname,
      lastName:  lname,
      email,
      salt,
      passwordHash,
      createdAt: new Date().toISOString()
    };
    saveUsers(users);

    const session = { email, firstName: fname, lastName: lname };
    currentUser = session;
    saveSession(session);
    renderNavAuth(session);
    closeAuth();
    if (_pendingCheckout) { _pendingCheckout = false; setTimeout(openCheckout, 300); }
  } finally {
    btn.textContent = "Create Account"; btn.disabled = false;
  }
}

function logoutUser() {
  currentUser = null;
  saveSession(null);
  renderNavAuth(null);
}

function forgotPassword() {
  const email = document.getElementById("login-email").value.trim().toLowerCase();
  if (!email) return showAuthError("login-error", "Enter your email above first.");
  const users = getUsers();
  if (!users[email]) return showAuthError("login-error", "No account found with this email.");
  showAuthError("login-error",
    "Please contact us at support@blacklistgallery.com to reset your password.", true);
}

// ===================================================
//  LANDING — Three.js 3D scene + film grain + tilt
// ===================================================
(function initLanding() {
  document.body.style.overflow = "hidden";

  const threeCanvas = document.getElementById("three-canvas");
  const renderer = new THREE.WebGLRenderer({ canvas: threeCanvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.z = 5;

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const dir = new THREE.DirectionalLight(0xcccccc, 0.8);
  dir.position.set(3, 4, 5);
  scene.add(dir);

  const icoGeo = new THREE.IcosahedronGeometry(2.2, 1);
  const icoMat = new THREE.MeshBasicMaterial({ color: 0x888888, wireframe: true, transparent: true, opacity: 0.18 });
  const ico = new THREE.Mesh(icoGeo, icoMat);
  scene.add(ico);

  const torusGeo = new THREE.TorusGeometry(2.8, 0.008, 8, 120);
  const torusMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa, transparent: true, opacity: 0.35 });
  const torus = new THREE.Mesh(torusGeo, torusMat);
  torus.rotation.x = Math.PI / 5;
  scene.add(torus);

  const torus2Geo = new THREE.TorusGeometry(3.4, 0.005, 8, 120);
  const torus2Mat = new THREE.MeshBasicMaterial({ color: 0x909090, transparent: true, opacity: 0.2 });
  const torus2 = new THREE.Mesh(torus2Geo, torus2Mat);
  torus2.rotation.y = Math.PI / 3;
  torus2.rotation.x = Math.PI / 7;
  scene.add(torus2);

  const particleCount = 700;
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const r = 2.5 + Math.random() * 3;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    positions[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i*3+2] = r * Math.cos(phi);
  }
  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const partMat = new THREE.PointsMaterial({ color: 0xaaaaaa, size: 0.025, transparent: true, opacity: 0.55 });
  scene.add(new THREE.Points(partGeo, partMat));

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let rafId;
  function animate() {
    rafId = requestAnimationFrame(animate);
    const t = performance.now() * 0.001;
    ico.rotation.y = t * 0.09;
    ico.rotation.x = t * 0.04;
    torus.rotation.z = t * 0.06;
    torus2.rotation.y = t * 0.05;
    torus2.rotation.x += 0.003;
    renderer.render(scene, camera);
  }
  animate();

  // Film grain
  const grain = document.getElementById("grain-canvas");
  const gctx = grain.getContext("2d");
  let grainRaf;
  function resizeGrain() { grain.width = window.innerWidth; grain.height = window.innerHeight; }
  function drawGrain() {
    grainRaf = requestAnimationFrame(drawGrain);
    const img = gctx.createImageData(grain.width, grain.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255 | 0;
      img.data[i] = img.data[i+1] = img.data[i+2] = v;
      img.data[i+3] = 255;
    }
    gctx.putImageData(img, 0, 0);
  }
  resizeGrain();
  window.addEventListener("resize", resizeGrain);
  drawGrain();

  // Mouse tilt on logo
  const logo = document.getElementById("landing-logo");
  document.addEventListener("mousemove", (e) => {
    if (!logo) return;
    const rx = ((e.clientY - window.innerHeight/2) / (window.innerHeight/2)) * -14;
    const ry = ((e.clientX - window.innerWidth/2)  / (window.innerWidth/2))  *  14;
    logo.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
  });

  // Countdown to May 15 2026
  const dropDate = new Date("2026-05-15T00:00:00");
  function updateCountdown() {
    const now = new Date();
    const diff = dropDate - now;
    if (diff <= 0) {
      document.getElementById("countdown").style.display = "none";
      document.querySelector(".countdown-label").style.display = "none";
      return;
    }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    document.getElementById("cd-days").textContent  = String(d).padStart(2,"0");
    document.getElementById("cd-hours").textContent = String(h).padStart(2,"0");
    document.getElementById("cd-mins").textContent  = String(m).padStart(2,"0");
    document.getElementById("cd-secs").textContent  = String(s).padStart(2,"0");
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  const autoTimer = setTimeout(() => triggerTransition(), 5000);

  window.triggerTransition = function () {
    clearTimeout(autoTimer);
    const landing = document.getElementById("landing");
    landing.classList.add("exit");
    setTimeout(() => {
      landing.classList.add("done");
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(grainRaf);
      renderer.dispose();
    }, 1200);
    document.body.style.overflow = "";
  };
})();

// ===================================================
//  PRODUCT DATA  — all R900, real images
// ===================================================
const products = [
  {
    id: 1, name: "BG Zip Hoodie — Black", category: "hoodies", price: 1200,
    badge: "New", type: "hoodie", image: "images/hoodie_black.jpg",
    description: "Heavyweight zip-up hoodie in jet black. Bold Blacklist Gallery arc graphic across the chest. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Jet Black", hex: "#1a1a1a", dark: "#0a0a0a" },
    ],
  },
  {
    id: 2, name: "BG Zip Hoodie — Blue", category: "hoodies", price: 1200,
    badge: "New", type: "hoodie", image: "images/hoodie_blue.jpg",
    description: "Heavyweight zip-up hoodie in washed ice blue. Bold Blacklist Gallery arc graphic across the chest. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Washed Ice Blue", hex: "#7da8c8", dark: "#4a7898" },
    ],
  },
  {
    id: 3, name: "BG Zip Hoodie — Pink", category: "hoodies", price: 1200,
    badge: "New", type: "hoodie", image: "images/hoodie_pink.jpg",
    description: "Heavyweight zip-up hoodie in dusty rose pink. Bold Blacklist Gallery arc graphic across the chest. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Dusty Rose", hex: "#c8849a", dark: "#9a5870" },
    ],
  },
  {
    id: 4, name: "BG Zip Hoodie — Grey Two-Tone", category: "hoodies", price: 1200,
    badge: "Bestseller", type: "hoodie", image: "images/hoodie_grey.jpg",
    description: "Two-tone zip-up hoodie with contrasting light grey body and dark charcoal sleeves. Blacklist Gallery script graphic. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Light Grey / Charcoal", hex: "#b0b0aa", dark: "#3e3e38" },
    ],
  },
  {
    id: 5, name: "BG Zip Hoodie — Brown", category: "hoodies", price: 1200,
    badge: "New", type: "hoodie", image: "images/hoodie_brown.jpg",
    description: "Heavyweight zip-up hoodie in tobacco brown. Bold Blacklist Gallery arc graphic across the chest. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Tobacco Brown", hex: "#7a5c42", dark: "#4a3828" },
    ],
  },
  {
    id: 6, name: "BG Zip Hoodie — White", category: "hoodies", price: 1200,
    badge: "New", type: "hoodie", image: "images/hoodie_white.jpg",
    description: "Heavyweight zip-up hoodie in stonewash white. Bold Blacklist Gallery arc graphic across the chest. Oversized fit, drop shoulders, ribbed cuffs and hem.",
    colors: [
      { name: "Stonewash White", hex: "#e8e4e0", dark: "#c0bcb8" },
    ],
  },
  {
    id: 7, name: "BG Double Sweatpants — Black", category: "sweatpants", price: 900,
    badge: "New", type: "sweatpants", image: "images/pants_black.jpg",
    description: "Wide-leg double-waistband sweatpants in washed black. Signature leopard print inner waistband. Blacklist Gallery script graphic on the front. Relaxed fit, elasticated drawstring waist.",
    colors: [
      { name: "Washed Black", hex: "#2e2e2e", dark: "#111111" },
    ],
  },
  {
    id: 8, name: "BG Double Sweatpants — Blue", category: "sweatpants", price: 900,
    badge: "New", type: "sweatpants", image: "images/pants_blue.jpg",
    description: "Wide-leg double-waistband sweatpants in washed blue. Signature leopard print inner waistband. Blacklist Gallery script graphic on the front. Relaxed fit, elasticated drawstring waist.",
    colors: [
      { name: "Washed Blue", hex: "#7a9ec0", dark: "#4a70a0" },
    ],
  },
  {
    id: 9, name: "BG Double Sweatpants — Brown", category: "sweatpants", price: 900,
    badge: "New", type: "sweatpants", image: "images/pants_brown.jpg",
    description: "Wide-leg double-waistband sweatpants in washed brown. Signature leopard print inner waistband. Blacklist Gallery script graphic on the front. Relaxed fit, elasticated drawstring waist.",
    colors: [
      { name: "Washed Brown", hex: "#6e5a44", dark: "#3e3028" },
    ],
  },
  {
    id: 10, name: "BG Double Sweatpants — Grey", category: "sweatpants", price: 900,
    badge: "New", type: "sweatpants", image: "images/pants_grey.jpg",
    description: "Wide-leg double-waistband sweatpants in stonewash grey. Signature leopard print inner waistband. Blacklist Gallery script graphic on the front. Relaxed fit, elasticated drawstring waist.",
    colors: [
      { name: "Stonewash Grey", hex: "#9a9a98", dark: "#606060" },
    ],
  },
  {
    id: 11, name: "BG Double Sweatpants — Pink", category: "sweatpants", price: 900,
    badge: "New", type: "sweatpants", image: "images/pants_pink.jpg",
    description: "Wide-leg double-waistband sweatpants in washed pink. Signature leopard print inner waistband. Blacklist Gallery script graphic on the front. Relaxed fit, elasticated drawstring waist.",
    colors: [
      { name: "Washed Pink", hex: "#d87aa0", dark: "#a04870" },
    ],
  },
];

// ===================================================
//  CART STATE
// ===================================================
let cart = [];
let activeModal = null;
let selectedColor = {};
let selectedSize  = {};

// ===================================================
//  RENDER PRODUCTS
// ===================================================
function renderProducts(filter = "all") {
  const grid = document.getElementById("products-grid");
  const filtered = filter === "all" ? products : products.filter(p => p.category === filter);

  grid.innerHTML = filtered.map(product => {
    return `
      <div class="product-card" data-id="${product.id}" onclick="openModal(${product.id})">
        ${product.badge ? `<div class="badge">${product.badge}</div>` : ""}
        <div class="product-img-wrap">
          <img class="product-photo" src="${product.image}" alt="${product.name}" loading="lazy" />
          <button class="quick-add" onclick="event.stopPropagation(); quickAdd(${product.id})">
            Quick Add
          </button>
        </div>
        <div class="product-info">
          <div class="product-name">${product.name}</div>
          <div class="product-price">R${product.price.toLocaleString()}</div>
          <div class="color-swatches">
            ${product.colors.map((c, i) => `
              <div class="color-swatch ${i === 0 ? "active" : ""}"
                   style="background:${c.hex}" title="${c.name}"
                   onclick="event.stopPropagation();">
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ===================================================
//  FILTERS
// ===================================================
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderProducts(btn.dataset.filter);
  });
});

// ===================================================
//  MODAL
// ===================================================
function openModal(productId) {
  const product = products.find(p => p.id === productId);
  activeModal = product;
  selectedColor[productId] = selectedColor[productId] ?? 0;
  selectedSize[productId]  = selectedSize[productId]  ?? null;

  document.getElementById("modal-body").innerHTML = buildModalHTML(product);
  document.getElementById("product-modal").classList.add("open");
  document.getElementById("modal-overlay").classList.add("open");
  document.body.style.overflow = "hidden";
}

function buildModalHTML(product) {
  const ci    = selectedColor[product.id] ?? 0;
  const color = product.colors[ci];
  const si    = selectedSize[product.id];
  const sizes = ["XS","S","M","L","XL","XXL"];

  return `
    <div class="modal-inner">
      <div class="modal-img-section">
        <img src="${product.image}" alt="${product.name}" style="width:100%;height:100%;object-fit:cover;display:block;" />
      </div>
      <div class="modal-info">
        <div>
          <div class="modal-product-name">${product.name}</div>
          <div class="modal-product-price">R${product.price.toLocaleString()}</div>
        </div>
        <div>
          <div class="modal-section-label">Colour — ${color.name}</div>
          <div class="modal-colors">
            ${product.colors.map((c, i) => `
              <button class="modal-color-btn ${i === ci ? "active" : ""}"
                      onclick="selectModalColor(${product.id}, ${i})">
                <span class="modal-color-dot" style="background:${c.hex}"></span>
                ${c.name}
              </button>
            `).join("")}
          </div>
        </div>
        <div>
          <div class="modal-section-label">Size</div>
          <div class="modal-sizes">
            ${sizes.map((s, i) => `
              <button class="size-btn ${si === i ? "active" : ""}"
                      onclick="selectSize(${product.id}, ${i})">
                ${s}
              </button>
            `).join("")}
          </div>
        </div>
        <div class="modal-desc">${product.description}</div>
        <button class="modal-add-btn" onclick="addToCart(${product.id})">Add to Bag</button>
      </div>
    </div>
  `;
}

function selectModalColor(productId, idx) {
  selectedColor[productId] = idx;
  document.getElementById("modal-body").innerHTML = buildModalHTML(products.find(p => p.id === productId));
}

function selectSize(productId, idx) {
  selectedSize[productId] = idx;
  document.getElementById("modal-body").innerHTML = buildModalHTML(products.find(p => p.id === productId));
}

function closeModal() {
  document.getElementById("product-modal").classList.remove("open");
  document.getElementById("modal-overlay").classList.remove("open");
  document.body.style.overflow = "";
  activeModal = null;
}

// ===================================================
//  CART
// ===================================================
function toggleCart() {
  const sidebar = document.getElementById("cart-sidebar");
  const overlay = document.getElementById("cart-overlay");
  const open    = sidebar.classList.contains("open");
  sidebar.classList.toggle("open", !open);
  overlay.classList.toggle("open", !open);
  document.body.style.overflow = open ? "" : "hidden";
}

function quickAdd(productId) {
  addProductToCart(products.find(p => p.id === productId), selectedColor[productId] ?? 0, "M");
}

function addToCart(productId) {
  const product  = products.find(p => p.id === productId);
  const colorIdx = selectedColor[productId] ?? 0;
  const si       = selectedSize[productId];
  const size     = si !== null ? ["XS","S","M","L","XL","XXL"][si] : "M";
  addProductToCart(product, colorIdx, size);
  closeModal();
  setTimeout(toggleCart, 150);
}

function addProductToCart(product, colorIdx, size) {
  const color = product.colors[colorIdx];
  const key   = `${product.id}-${colorIdx}-${size}`;
  const existing = cart.find(i => i.key === key);
  if (existing) existing.qty++;
  else cart.push({ key, product, color, size, qty: 1 });
  updateCartUI();
}

function updateCartUI() {
  const count = cart.reduce((a, i) => a + i.qty, 0);
  document.getElementById("cart-count").textContent = count;

  const itemsEl  = document.getElementById("cart-items");
  const footerEl = document.getElementById("cart-footer");

  if (cart.length === 0) {
    itemsEl.innerHTML = `<p class="cart-empty">Your bag is empty.</p>`;
    footerEl.style.display = "none";
    return;
  }

  footerEl.style.display = "block";
  itemsEl.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div class="cart-item-img">
        <img src="${item.product.image}" alt="${item.product.name}"
             style="width:100%;height:100%;object-fit:cover;" />
      </div>
      <div class="cart-item-details">
        <div class="cart-item-name">${item.product.name}</div>
        <div class="cart-item-variant">${item.color.name} / ${item.size}</div>
        <div class="cart-item-row">
          <div class="qty-control">
            <button class="qty-btn" onclick="changeQty('${item.key}',-1)">−</button>
            <span class="qty-num">${item.qty}</span>
            <button class="qty-btn" onclick="changeQty('${item.key}',1)">+</button>
          </div>
          <span class="cart-item-price">R${(item.product.price * item.qty).toLocaleString()}</span>
        </div>
        <button class="remove-item" onclick="removeItem('${item.key}')">Remove</button>
      </div>
    </div>
  `).join("");

  const total = cart.reduce((a, i) => a + i.product.price * i.qty, 0);
  document.getElementById("cart-total-price").textContent = `R${total.toLocaleString()}`;
}

function changeQty(key, delta) {
  const item = cart.find(i => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeItem(key);
  else updateCartUI();
}

function removeItem(key) {
  cart = cart.filter(i => i.key !== key);
  updateCartUI();
}

// ===================================================
//  CHECKOUT
// ===================================================
let coShipping = 80;
let coStep = 1;
let paypalReady = false;

function openCheckout() {
  if (cart.length === 0) return;
  if (!currentUser) {
    _pendingCheckout = true;
    toggleCart();
    setTimeout(() => openAuth("login"), 350);
    return;
  }
  toggleCart();
  setTimeout(() => {
    coStep = 1;
    paypalReady = false;
    const ref = 'BG-' + Math.random().toString(36).toUpperCase().slice(2,8);
    const el = document.getElementById('eft-ref-num');
    if (el) el.textContent = ref;

    // Pull contact info from the logged-in account
    if (currentUser) {
      const users = getUsers();
      const stored = users[currentUser.email] || {};
      const fn = document.getElementById("co-fname");
      const ln = document.getElementById("co-lname");
      const em = document.getElementById("co-email");
      if (fn) fn.value = stored.firstName || currentUser.firstName || "";
      if (ln) ln.value = stored.lastName  || currentUser.lastName  || "";
      if (em) em.value = currentUser.email || "";

      // Show the verified-account banner in the contact panel
      const banner = document.getElementById('co-account-banner');
      if (banner) {
        banner.textContent = `✓ Signed in as ${currentUser.firstName} ${currentUser.lastName} (${currentUser.email})`;
        banner.style.display = 'block';
      }

      renderCoSummary();
      // Contact info already verified — go straight to shipping
      showCoStep(2);
    } else {
      const banner = document.getElementById('co-account-banner');
      if (banner) banner.style.display = 'none';
      renderCoSummary();
      showCoStep(1);
    }

    document.getElementById('checkout-page').classList.add('open');
    document.body.style.overflow = 'hidden';
  }, 350);
}

function goBackFromShipping() {
  // Logged-in users skip step 1, so back goes to closing checkout
  if (currentUser) { closeCheckout(); toggleCart(); } else { coStep(1); }
}

function closeCheckout() {
  document.getElementById('checkout-page').classList.remove('open');
  document.body.style.overflow = '';
}

function renderCoSummary() {
  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const total = subtotal + coShipping;

  document.getElementById('co-summary-items').innerHTML = cart.map(item => `
    <div class="co-summary-item">
      <img class="co-summary-item-img" src="${item.product.image}" alt="${item.product.name}" />
      <div class="co-summary-item-info">
        <div class="co-summary-item-name">${item.product.name}</div>
        <div class="co-summary-item-variant">${item.color.name} · ${item.size} · Qty ${item.qty}</div>
      </div>
      <div class="co-summary-item-price">R${(item.product.price * item.qty).toLocaleString()}</div>
    </div>
  `).join('');

  document.getElementById('co-subtotal').textContent = `R${subtotal.toLocaleString()}`;
  document.getElementById('co-shipping-cost').textContent = `R${coShipping}`;
  document.getElementById('co-total').textContent = `R${total.toLocaleString()}`;
  document.querySelectorAll('.co-pay-amount').forEach(el => el.textContent = total.toLocaleString());
}

function showCoStep(step) {
  document.querySelectorAll('.co-panel').forEach(p => p.classList.add('co-hidden'));
  document.querySelectorAll('.co-step').forEach(s => {
    s.classList.remove('active', 'done');
  });
  const panel = document.getElementById(`co-panel-${step}`);
  if (panel) panel.classList.remove('co-hidden');
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById(`costep-${i}`);
    if (!el) continue;
    if (i < step) el.classList.add('done');
    else if (i === step) el.classList.add('active');
  }
  coStep = step;
  document.getElementById('co-form-side').scrollTop = 0;
}

function coStep_fn(step) {
  if (step > coStep && !validateCoStep(coStep)) return;
  showCoStep(step);
}
window.coStep = coStep_fn;

function validateCoStep(step) {
  const err = msg => { showCoError(msg); return false; };
  if (step === 1) {
    const f = id => document.getElementById(id).value.trim();
    if (!f('co-fname') || !f('co-lname')) return err('Please enter your first and last name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f('co-email'))) return err('Please enter a valid email address.');
    if (!f('co-phone')) return err('Please enter your phone number.');
    return true;
  }
  if (step === 2) {
    const f = id => document.getElementById(id).value.trim();
    if (!f('co-address')) return err('Please enter your street address.');
    if (!f('co-city')) return err('Please enter your city.');
    if (!f('co-postal')) return err('Please enter your postal code.');
    if (!document.getElementById('co-province').value) return err('Please select your province.');
    return true;
  }
  return true;
}

function showCoError(msg) {
  document.querySelectorAll('.co-error').forEach(e => e.remove());
  const div = document.createElement('div');
  div.className = 'co-error';
  div.textContent = msg;
  const panel = document.getElementById(`co-panel-${coStep}`);
  const ref = panel.querySelector('.co-btn-row, .co-next-btn');
  panel.insertBefore(div, ref);
  setTimeout(() => div.remove(), 4000);
}

function updateCoShipping(radio) {
  coShipping = parseInt(radio.value);
  renderCoSummary();
}

function switchPayTab(method) {
  document.querySelectorAll('.pay-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.pay-panel').forEach(p => p.classList.add('co-hidden'));
  document.getElementById(`ptab-${method}`).classList.add('active');
  document.getElementById(`pay-panel-${method}`).classList.remove('co-hidden');
  if (method === 'paypal') initPayPal();
}

function formatCardNumber(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 16);
  input.value = v.replace(/(.{4})/g, '$1  ').trim();
}

function formatExpiry(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 4);
  if (v.length >= 2) v = v.slice(0, 2) + ' / ' + v.slice(2);
  input.value = v;
}

function luhn(num) {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = +num[i];
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return sum % 10 === 0;
}

function validateCard() {
  const f = id => document.getElementById(id).value.trim();
  if (!f('card-name')) return showCoError('Please enter the name on your card.'), false;
  const num = f('card-number').replace(/\s/g, '');
  if (num.length < 16 || !luhn(num)) return showCoError('Please enter a valid card number.'), false;
  if (!/^\d{2} \/ \d{2}$/.test(f('card-expiry'))) return showCoError('Please enter a valid expiry date (MM / YY).'), false;
  if (f('card-cvv').length < 3) return showCoError('Please enter your CVV.'), false;
  return true;
}

function placeOrder(method) {
  const subtotal  = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const total     = subtotal + coShipping;
  const orderId   = 'BG-' + Date.now().toString(36).toUpperCase().slice(-8);
  const shipLabel = document.querySelector('input[name="co-ship"]:checked')?.dataset.label || 'Standard Shipping';

  if (method === 'card') {
    // Real payment via PayFast
    submitToPayFast(orderId, total, shipLabel);
    return;
  }

  if (method === 'eft') {
    // EFT — show confirmation, order pending payment
    finishOrder(orderId, total, shipLabel, 'EFT Bank Transfer');
    return;
  }
}

function submitToPayFast(orderId, total, shipLabel) {
  const btn = document.getElementById('payfast-pay-btn');
  if (btn) { btn.textContent = 'Redirecting to PayFast…'; btn.disabled = true; }

  const user     = currentUser || {};
  const baseUrl  = window.location.href.split('?')[0];
  const itemDesc = cart.map(i => `${i.product.name} (${i.color.name}, ${i.size}) x${i.qty}`).join(' | ');

  // Build PayFast parameter object (order matters for signature)
  const params = {};
  params.merchant_id   = PAYFAST.merchantId;
  params.merchant_key  = PAYFAST.merchantKey;
  params.return_url    = `${baseUrl}?pf_payment=success&order=${orderId}&ship=${encodeURIComponent(shipLabel)}`;
  params.cancel_url    = `${baseUrl}?pf_payment=cancelled`;
  params.notify_url    = ''; // Add your ITN endpoint URL here once you have a server
  params.name_first    = user.firstName || '';
  params.name_last     = user.lastName  || '';
  params.email_address = user.email     || '';
  params.m_payment_id  = orderId;
  params.amount        = total.toFixed(2);
  params.item_name     = `Blacklist Gallery Order ${orderId}`;
  params.item_description = itemDesc.slice(0, 255);

  // Remove empty fields
  Object.keys(params).forEach(k => { if (params[k] === '' || params[k] === null) delete params[k]; });

  // Generate MD5 signature
  const paramStr = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v).trim()).replace(/%20/g, '+')}`)
    .join('&');
  const sigInput = PAYFAST.passphrase
    ? `${paramStr}&passphrase=${encodeURIComponent(PAYFAST.passphrase.trim()).replace(/%20/g, '+')}`
    : paramStr;
  params.signature = CryptoJS.MD5(sigInput).toString();

  // Build and submit form to PayFast
  const pfUrl = PAYFAST.sandbox
    ? 'https://sandbox.payfast.co.za/eng/process'
    : 'https://www.payfast.co.za/eng/process';

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = pfUrl;
  Object.entries(params).forEach(([k, v]) => {
    const inp = document.createElement('input');
    inp.type = 'hidden'; inp.name = k; inp.value = v;
    form.appendChild(inp);
  });
  document.body.appendChild(form);
  form.submit();
}

function finishOrder(orderId, total, shipLabel, payLabel) {
  const fname = currentUser?.firstName || document.getElementById('co-fname')?.value || '';
  const lname = currentUser?.lastName  || document.getElementById('co-lname')?.value || '';
  const email = currentUser?.email     || document.getElementById('co-email')?.value  || '';

  document.getElementById('success-order-num').textContent = '#' + orderId;
  document.getElementById('success-email').textContent = email;
  document.getElementById('success-summary').innerHTML = `
    <div class="success-detail-row"><span>Name</span><span>${fname} ${lname}</span></div>
    <div class="success-detail-row"><span>Delivery</span><span>${shipLabel}</span></div>
    <div class="success-detail-row"><span>Payment</span><span>${payLabel}</span></div>
    <div class="success-detail-row"><span>Total</span><span>R${total.toLocaleString()}</span></div>
  `;
  cart = [];
  updateCartUI();
  showCoStep(4);
  document.querySelectorAll('.co-step').forEach(s => { s.classList.remove('active'); s.classList.add('done'); });
}

// Handle return from PayFast
(function handlePayFastReturn() {
  const params  = new URLSearchParams(window.location.search);
  const payment = params.get('pf_payment');
  const orderId = params.get('order');


  if (!payment) return;

  // Clean URL
  window.history.replaceState({}, '', window.location.pathname);

  const overlay = document.getElementById('pf-return-overlay');
  const icon    = document.getElementById('pf-return-icon');
  const title   = document.getElementById('pf-return-title');
  const msg     = document.getElementById('pf-return-msg');
  if (!overlay) return;

  if (payment === 'success' && orderId) {
    cart = [];
    updateCartUI();
    icon.textContent  = '✓';
    icon.style.borderColor = 'var(--accent)';
    icon.style.color       = 'var(--accent)';
    title.textContent = 'Payment Successful!';
    msg.innerHTML     = `Order <strong>#${orderId}</strong> is confirmed.<br>We'll send a dispatch notification to <strong>${currentUser?.email || 'your email'}</strong>.`;
  } else if (payment === 'cancelled') {
    icon.textContent  = '✕';
    icon.style.borderColor = '#ff8888';
    icon.style.color       = '#ff8888';
    title.textContent = 'Payment Cancelled';
    msg.textContent   = 'Your order was not completed. Your cart is still saved.';
  }

  overlay.classList.remove('co-hidden');
  document.body.style.overflow = 'hidden';
})();

function dismissPayFastReturn() {
  const overlay = document.getElementById('pf-return-overlay');
  if (overlay) overlay.classList.add('co-hidden');
  document.body.style.overflow = '';
}

function initPayPal() {
  if (paypalReady) return;
  if (typeof paypal_sdk === 'undefined') {
    document.getElementById('paypal-button-container').innerHTML =
      '<p style="color:var(--text-muted);font-size:12px;padding:12px 0;">PayPal unavailable — please use Card or EFT.</p>';
    return;
  }
  paypalReady = true;
  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const total = ((subtotal + coShipping) / 18).toFixed(2);
  paypal_sdk.Buttons({
    createOrder: (_data, actions) => actions.order.create({
      purchase_units: [{ amount: { value: total, currency_code: 'USD' }, description: 'Blacklist Gallery' }]
    }),
    onApprove: (_data, actions) => actions.order.capture().then(() => placeOrder('paypal')),
    onError: () => showCoError('PayPal payment failed. Please try another method.'),
    style: { layout: 'vertical', color: 'black', shape: 'rect', label: 'pay' }
  }).render('#paypal-button-container');
}

// ===================================================
//  NAV SCROLL + HERO VIDEO RESTART ON SCROLL
// ===================================================
const heroVideo = document.querySelector(".hero-video");
let heroWasVisible = false;

window.addEventListener("scroll", () => {
  document.getElementById("navbar").classList.toggle("scrolled", window.scrollY > 60);

  if (heroVideo) {
    const rect = heroVideo.getBoundingClientRect();
    const isVisible = rect.top < window.innerHeight && rect.bottom > 0;
    if (isVisible && !heroWasVisible) {
      heroVideo.currentTime = 0;
      heroVideo.play();
    }
    heroWasVisible = isVisible;
  }
});

// ===================================================
//  INIT
// ===================================================
renderProducts();
