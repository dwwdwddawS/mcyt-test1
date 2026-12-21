// === НАСТРОЙКИ TELEGRAM И SUPABASE ===
const TG_BOT_TOKEN = "9039429467:AAHMsE_Vg_5eIemda1OjkaFgMC5MMENeYxs";
const TG_CHAT_ID = "7813898392";

const BUYER_BOT_TOKEN = "9251845139:AAFsttNykREQlK6rBMaXZKw9tNB0jkeBixs";
const BUYER_BOT_USERNAME = "McytStore_bot";



const SUPABASE_URL = "https://" + "momorpbzfcafsaxomcuk.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vbW9ycGJ6ZmNhZnNheG9tY3VrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTYwNTIsImV4cCI6MjExMjg5MjA1Mn0.W18S02KNfMxtmYf7wpKLSnkvqDCaCOBb4J1CqIooOk4";
const ADMIN_EMAIL = "kaganoyoisoma@gmail.com";

const ONESIGNAL_APP_ID = "f9abe7d5-80a1-4509-9468-8ae386c135d9";
const ONESIGNAL_REST_KEY = "hk3zu7ilvevs4mpms7i37evz6";


let sbClient = null;
function getSupabase() {
  if (!sbClient && window.supabase) {
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return sbClient;
}

let currentUser = null;
let authMode = "login";
const initialDefaultProducts = products.slice();
const initialDefaultAuthors = authors.slice();

let storeCategories = new Array(
  { id: 1, name: "Брелок", icon: "🔑" },
  { id: 2, name: "Значок", icon: "📌" }
);

let cart = JSON.parse(localStorage.getItem("mcyt_cart")) || new Array();
let appliedPromo = null;
let favorites = JSON.parse(localStorage.getItem("mcyt_favs")) || new Array();

document.addEventListener("DOMContentLoaded", function () {
  initConfig();
  renderAuthors();
  renderFaq();
  setupEventListeners();
  setTimeout(async function () {
    await loadCatalogFromDB();
    await initAuth();
    checkUrlItem();
  }, 300);
});

function initConfig() {
  document.getElementById("store-name").textContent = storeConfig.name;
}


function checkUrlItem() {
  const params = new URLSearchParams(window.location.search);
  const itemId = parseInt(params.get("item"), 10);
  if (itemId && products.some(function (p) { return p.id === itemId; })) {
    setTimeout(function () {
      openProductModal(itemId);
    }, 150);
  }
}

// === АВТОРИЗАЦИЯ И ПРОФИЛЬ ===
async function initAuth() {
  const client = getSupabase();
  if (!client) return;
  const res = await client.auth.getSession();
  if (res.data && res.data.session) {
    currentUser = res.data.session.user;
    updateProfileUI();
  }
}

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById("btn-mode-login").classList.toggle("active", mode === "login");
  document.getElementById("btn-mode-register").classList.toggle("active", mode === "register");
  document.getElementById("auth-tg-group").classList.toggle("hidden", mode === "login");
  document.getElementById("auth-submit-btn").textContent = mode === "login" ? "Войти в аккаунт" : "Зарегистрироваться";
}

async function handleAuthSubmit() {
  const client = getSupabase();
  if (!client) {
    showToast("Ошибка подключения базы данных. Обновите страницу.", true);
    return;
  }

  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value.trim();
  let tg = document.getElementById("auth-tg").value.trim();

  if (!email || !password) {
    showToast("Введите Email и пароль!", true);
    return;
  }

  if (authMode === "register") {
    if (!tg) {
      showToast("Укажите ваш @username в Telegram!", true);
      return;
    }
    if (tg.charAt(0) !== "@") tg = "@" + tg;

    const res = await client.auth.signUp({
      email: email,
      password: password,
      options: { data: { tg_username: tg } }
    });

    if (res.error) {
      showToast("Ошибка: " + res.error.message, true);
      return;
    }

    currentUser = res.data.user;
    showToast("Аккаунт успешно создан!");
    updateProfileUI();
  } else {
    const res = await client.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (res.error) {
       showToast("Ошибка входа: " + res.error.message, true);
      return;
    }

    currentUser = res.data.user;
    showToast("Вы вошли в аккаунт ");
    updateProfileUI();
  }
}

async function logoutUser() {
  const client = getSupabase();
  if (client) await client.auth.signOut();
  currentUser = null;
  updateProfileUI();
  showToast("Вы вышли из аккаунта");
}

function updateProfileUI() {
  const authSection = document.getElementById("auth-section");
  const dashboard = document.getElementById("user-dashboard");
  const navLabel = document.getElementById("nav-profile-label");
  const cartHint = document.getElementById("auth-cart-hint");

  if (currentUser) {
    authSection.classList.add("hidden");
    dashboard.classList.remove("hidden");
    if (cartHint) cartHint.classList.add("hidden");

    const isAdmin = currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    const meta = currentUser.user_metadata || {};
    const userTg = meta.tg_username || "";
    const defaultNick = userTg ? userTg.replace("@", "") : currentUser.email.split("@").at(0);
    const nickname = meta.nickname || defaultNick;

    document.getElementById("profile-nickname").textContent = nickname + (isAdmin ? " 👑" : "");
    document.getElementById("profile-tg").textContent = userTg || "Telegram не указан";
    document.getElementById("profile-email").textContent = currentUser.email + (isAdmin ? " • Администратор" : "");
    document.getElementById("profile-bio").textContent = meta.bio || "";
    document.getElementById("stat-favs-count").textContent = favorites.length;

    const avatarImg = document.getElementById("profile-avatar-img");
    const avatarPlaceholder = document.getElementById("profile-avatar-placeholder");
    if (avatarPlaceholder) avatarPlaceholder.textContent = nickname.charAt(0).toUpperCase();

    if (meta.avatar) {
      avatarImg.src = meta.avatar;
      avatarImg.classList.remove("hidden");
      if (avatarPlaceholder) avatarPlaceholder.classList.add("hidden");
      avatarImg.onerror = function () {
        avatarImg.classList.add("hidden");
        if (avatarPlaceholder) avatarPlaceholder.classList.remove("hidden");
      };
    } else {
      avatarImg.classList.add("hidden");
      if (avatarPlaceholder) avatarPlaceholder.classList.remove("hidden");
    }

    const bannerEl = document.getElementById("profile-banner");
    if (meta.banner && meta.banner.indexOf("http") === 0) {
      bannerEl.style.backgroundImage = "url('" + meta.banner + "')";
    } else {
      bannerEl.style.backgroundImage = "linear-gradient(135deg, #0b2917 0%, #166534 50%, #0f172a 100%)";
    }

    document.getElementById("orders-section-title").textContent = isAdmin ? "Все заказы магазина 👑" : "Мои заказы 📦";
    navLabel.textContent = isAdmin ? "Админка" : "Кабинет";

    if (userTg && !document.getElementById("tg-username").value) {
      document.getElementById("tg-username").value = userTg;
    }
    checkBuyerTgStatus();
    loadOrders();
    renderAdminCategories();
    renderAdminAuthors();
    renderAdminProducts();
    renderAdminPromos();
  } 
  else {
    authSection.classList.remove("hidden");
    dashboard.classList.add("hidden");
    if (cartHint) cartHint.classList.remove("hidden");
    navLabel.textContent = "Профиль";

    const adminProdSec = document.getElementById("admin-products-section");
    if (adminProdSec) adminProdSec.classList.add("hidden");

    const adminCatSec = document.getElementById("admin-categories-section");
    if (adminCatSec) adminCatSec.classList.add("hidden");

    const adminAuthSec = document.getElementById("admin-authors-section");
    if (adminAuthSec) adminAuthSec.classList.add("hidden");

    const adminPromoSec = document.getElementById("admin-promos-section");
    if (adminPromoSec) adminPromoSec.classList.add("hidden");
}
}

function openEditProfileModal() {
  if (!currentUser) return;
  const meta = currentUser.user_metadata || {};
  if (document.getElementById("edit-nickname")) document.getElementById("edit-nickname").value = meta.nickname || "";
  if (document.getElementById("edit-tg")) document.getElementById("edit-tg").value = meta.tg_username || "";
  if (document.getElementById("edit-bio")) document.getElementById("edit-bio").value = meta.bio || "";
  if (document.getElementById("edit-avatar-file")) document.getElementById("edit-avatar-file").value = "";
  if (document.getElementById("edit-banner-file")) document.getElementById("edit-banner-file").value = "";
  document.getElementById("edit-profile-modal").classList.remove("hidden");
}

function compressImage(file, maxWidth) {
  return new Promise(function (resolve) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement("canvas");
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(function (blob) {
          resolve(blob);
        }, "image/jpeg", 0.82);
      };
      img.onerror = function () { resolve(null); };
      img.src = e.target.result;
    };
    reader.onerror = function () { resolve(null); };
    reader.readAsDataURL(file);
  });
}

async function uploadStorageFile(file, folderName, maxWidth) {
  const sb = getSupabase();
  let fileToUpload = file;
  let ext = "jpg";

  const compressedBlob = await compressImage(file, maxWidth);
  if (compressedBlob) {
    fileToUpload = compressedBlob;
  } else {
    ext = file.name.split(".").pop() || "jpg";
  }

  const filePath = folderName + "/" + currentUser.id + "_" + Date.now() + "_" + Math.floor(Math.random() * 1000) + "." + ext;
  const uploadRes = await sb.storage
    .from("avatars")
    .upload(filePath, fileToUpload, { contentType: fileToUpload.type || "image/jpeg", upsert: true });

  if (uploadRes.error) {
    throw uploadRes.error;
  }

  const urlRes = sb.storage.from("avatars").getPublicUrl(filePath);
  return urlRes.data.publicUrl;
}

async function saveProfileChanges() {
  const client = getSupabase();
  if (!client || !currentUser) return;

  const meta = currentUser.user_metadata || {};
const nickname = document.getElementById("edit-nickname").value.trim();
let tg = document.getElementById("edit-tg").value.trim();
const bio = document.getElementById("edit-bio").value.trim();
if (tg && tg.charAt(0) !== "@") tg = "@" + tg;
let avatarUrl = meta.avatar || "";
let bannerUrl = meta.banner || "";
const avatarFile = document.getElementById("edit-avatar-file").files.item(0);
const bannerFile = document.getElementById("edit-banner-file").files.item(0);
try {
if (avatarFile || bannerFile) {
showToast("Загружаем изображения... ⏳");
}
if (avatarFile) {
avatarUrl = await uploadStorageFile(avatarFile, "pfp", 300);
}
if (bannerFile) {
bannerUrl = await uploadStorageFile(bannerFile, "banners", 900);
}
const res = await client.auth.updateUser({
data: {
nickname: nickname,
tg_username: tg,
avatar: avatarUrl,
banner: bannerUrl,
bio: bio
}
});
if (res.error) {
showToast("Ошибка сохранения: " + res.error.message, true);
} else {
currentUser = res.data.user;
closeModal("edit-profile-modal");
updateProfileUI();
showToast("Профиль обновлён ");
}
} catch (err) {
showToast("Ошибка загрузки фото: " + (err.message || err), true);
}
}
// === ЗАКАЗЫ ===
async function loadOrders() {
const client = getSupabase();
if (!client || !currentUser) return;
const container = document.getElementById("orders-list-container");
container.innerHTML = "";
const loadingEl = document.createElement("div");
loadingEl.className = "empty-state";
loadingEl.textContent = "Загрузка заказов...";
container.appendChild(loadingEl);
const res = await client
.from("orders")
.select("*")
.order("created_at", { ascending: false });
container.innerHTML = "";
if (res.error) {
const errEl = document.createElement("div");
errEl.className = "empty-state";
errEl.textContent = "Ошибка базы: " + res.error.message;
container.appendChild(errEl);
return;
}
const orders = res.data;
const statOrders = document.getElementById("stat-orders-count");
if (statOrders) statOrders.textContent = orders ? orders.length : 0;
if (!orders || orders.length === 0) {
const emptyEl = document.createElement("div");
emptyEl.className = "empty-state";
emptyEl.textContent = "Заказов пока нет 📦";
container.appendChild(emptyEl);
return;
}
const isAdmin = currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
orders.forEach(function (order) {
const card = document.createElement("div");
card.className = "order-card";
const header = document.createElement("div");
header.className = "order-header";
const dateSpan = document.createElement("span");
dateSpan.className = "order-date";
dateSpan.textContent = "Заказ №" + order.id + " • " + new Date(order.created_at).toLocaleString("ru-RU");
const statusBadge = document.createElement("span");
statusBadge.className = "order-status";
statusBadge.textContent = order.status;
header.appendChild(dateSpan);
header.appendChild(statusBadge);
const itemsDiv = document.createElement("div");
itemsDiv.className = "order-items-list";
const itemsArr = Array.isArray(order.items) ? order.items : new Array();
itemsArr.forEach(function (it) {
const line = document.createElement("div");
line.textContent = "• " + it.title + " (" + it.count + " шт.) — " + (it.price * it.count) + " ₽";
itemsDiv.appendChild(line);
});
if (isAdmin) {
const buyerLine = document.createElement("div");
buyerLine.style.color = "#22c55e";
buyerLine.textContent = "Покупатель: " + order.tg_username;
itemsDiv.appendChild(buyerLine);
}
if (order.comment) {
const commLine = document.createElement("div");
commLine.style.color = "#9ca3af";
commLine.textContent = "Комментарий: " + order.comment;
itemsDiv.appendChild(commLine);
}
if (order.track_number) {
const trackLine = document.createElement("div");
trackLine.style.cssText = "color: #4ade80; font-weight: bold;";
trackLine.textContent = "Трек-номер: " + order.track_number;
itemsDiv.appendChild(trackLine);
}
const footer = document.createElement("div");
footer.className = "order-footer";
const lbl = document.createElement("span");
lbl.textContent = "Итого:";
const sumVal = document.createElement("span");
sumVal.style.color = "#22c55e";
sumVal.textContent = order.total + " ₽";
footer.appendChild(lbl);
footer.appendChild(sumVal);
card.appendChild(header);
card.appendChild(itemsDiv);
card.appendChild(footer);
     const chatWrap = document.createElement("div");
    chatWrap.className = "chat-btn-wrap";

    const chatBtn = document.createElement("button");
    chatBtn.className = "btn btn-outline btn-full";
    chatBtn.style.cssText = "border-color: #22c55e; color: #4ade80;";
    chatBtn.textContent = isAdmin ? "💬 Открыть чат с покупателем" : "💬 Чат с продавцом (оплата / вопросы)";
    chatBtn.onclick = function () {
      openOrderChat(order.id, order.tg_username);
    };

    const msgBadge = document.createElement("span");
    msgBadge.className = "chat-msg-badge hidden";
    msgBadge.id = "chat-badge-" + order.id;

    chatWrap.appendChild(chatBtn);
    chatWrap.appendChild(msgBadge);
    card.appendChild(chatWrap);

    updateSingleChatBadge(order.id);

if (isAdmin) {
const adminBox = document.createElement("div");
adminBox.className = "admin-controls";
const row = document.createElement("div");
row.className = "admin-row";
const statusSelect = document.createElement("select");
const statuses = new Array("Ожидает подтверждения", "Принято", "Оплачено", "В печати", "Отправлено", "Отменено");
statuses.forEach(function (st) {
const opt = document.createElement("option");
opt.value = st;
opt.textContent = st;
if (order.status === st) opt.selected = true;
statusSelect.appendChild(opt);
});
const trackInput = document.createElement("input");
trackInput.type = "text";
trackInput.placeholder = "Трек-номер";
trackInput.value = order.track_number || "";
const saveBtn = document.createElement("button");
saveBtn.className = "btn btn-primary";
saveBtn.style.cssText = "padding: 8px 10px; font-size: 12px;";
saveBtn.textContent = "ОК";
saveBtn.onclick = function () {
updateOrderAdmin(order.id, statusSelect.value, trackInput.value.trim());
};
const delBtn = document.createElement("button");
delBtn.className = "btn btn-outline";
delBtn.style.cssText = "padding: 8px 10px; font-size: 12px; border-color: #f43f5e; color: #f43f5e;";
delBtn.textContent = "🗑️";
delBtn.onclick = function () {
deleteOrderAdmin(order.id);
};
row.appendChild(statusSelect);
row.appendChild(trackInput);
row.appendChild(saveBtn);
row.appendChild(delBtn);
adminBox.appendChild(row);
card.appendChild(adminBox);
}
container.appendChild(card);
});
}
async function updateOrderAdmin(orderId, newStatus, newTrack) {
const client = getSupabase();
if (!client) return;
const res = await client
.from("orders")
.update({ status: newStatus, track_number: newTrack })
.eq("id", orderId);
if (res.error) {
showToast("Ошибка обновления заказа", true);
} else {
showToast("Статус заказа №" + orderId + " обновлён ");
const ordRes = await client.from("orders").select("user_id").eq("id", orderId).maybeSingle();
    if (ordRes.data && ordRes.data.user_id) {
      notifyBuyerInTelegram(
        ordRes.data.user_id,
        "📦 Статус вашего заказа №" + orderId + " обновлён: " + newStatus + (newTrack ? "\n🚚 Трек-номер: " + newTrack : "")
      );
    }
loadOrders();
}
}
async function deleteOrderAdmin(orderId) {
if (!confirm("Точно удалить заказ №" + orderId + "?")) return;
const client = getSupabase();
if (!client) return;
const res = await client
.from("orders")
.delete()
.eq("id", orderId);
if (res.error) {
showToast("Ошибка удаления заказа", true);
} else {
showToast("Заказ №" + orderId + " удалён ");
loadOrders();
}
}// === КАТАЛОГ, ФИЛЬТРЫ, АВТОРЫ И FAQ ===
function initFilters() {
  const authorSelect = document.getElementById("filter-author");
  authors.forEach(function (a) {
    const opt = document.createElement("option");
    opt.value = a.id;
    opt.textContent = a.name;
    authorSelect.appendChild(opt);
  });

  const fandoms = Array.from(new Set(products.map(function (p) { return p.fandom; })));
  const fandomSelect = document.getElementById("filter-fandom");
  fandoms.forEach(function (f) {
    const opt = document.createElement("option");
    opt.value = f;
    opt.textContent = f;
    fandomSelect.appendChild(opt);
  });

  const prodCats = products.map(function (p) { return p.category; });
  const adminCats = storeCategories.map(function (c) { return c.name; });
  const categories = Array.from(new Set(adminCats.concat(prodCats)));

  const catSelect = document.getElementById("filter-category");
  categories.forEach(function (c) {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c;
    catSelect.appendChild(opt);
  });

  const materials = Array.from(new Set(products.map(function (p) { return p.material; })));
  const matSelect = document.getElementById("filter-material");
  materials.forEach(function (m) {
    const opt = document.createElement("option");
    opt.value = m;
    opt.textContent = m;
    matSelect.appendChild(opt);
  });

  renderCategoryChips();
}

function getAuthorName(authorId) {
  const author = authors.find(function (a) { return a.id === authorId; });
  return author ? author.name : "Автор";
}

function renderProducts(list, containerId) {
  const grid = document.getElementById(containerId);
  if (containerId === "products-grid") {
    document.getElementById("products-count").textContent = list.length;
  }

  grid.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Ничего не найдено . Попробуйте изменить фильтры";
    grid.appendChild(empty);
    return;
  }

  list.forEach(function (item) {
    const isFav = favorites.indexOf(item.id) !== -1;

    const card = document.createElement("div");
    card.className = "product-card";

    const topPart = document.createElement("div");

    const imgWrap = document.createElement("div");
    imgWrap.className = "card-img-wrap";
    imgWrap.onclick = function () { openProductModal(item.id); };

    const img = document.createElement("img");
    img.src = item.image;
    img.alt = item.title;
    img.onerror = function () {
      this.src = "https://" + "via.placeholder.com/300x300/132a1c/22c55e?text=MCYT.store";
      img.style.cursor = "zoom-in";
      img.onclick = function (e) {
      e.stopPropagation();
      openLightbox(img.src);
  };
    };

    const tag = document.createElement("span");
    tag.className = "fandom-tag";
    tag.textContent = item.fandom;

    const favBtn = document.createElement("button");
    favBtn.className = isFav ? "fav-btn active" : "fav-btn";
    favBtn.textContent = isFav ? "💚" : "🤍";
    favBtn.onclick = function (e) {
      e.stopPropagation();
      toggleFavorite(item.id);
    };

    imgWrap.appendChild(img);
    imgWrap.appendChild(tag);
    imgWrap.appendChild(favBtn);

    const authorEl = document.createElement("div");
    authorEl.className = "card-author";
    authorEl.textContent = getAuthorName(item.authorId);

    const titleEl = document.createElement("div");
    titleEl.className = "card-title";
    titleEl.textContent = item.title;
    titleEl.onclick = function () { openProductModal(item.id); };

    topPart.appendChild(imgWrap);
    topPart.appendChild(authorEl);
    topPart.appendChild(titleEl);

    const bottomPart = document.createElement("div");

    const priceEl = document.createElement("div");
    priceEl.className = "card-price";
    priceEl.textContent = item.price + " ₽";

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const addBtn = document.createElement("button");
    addBtn.className = "btn btn-primary";
    addBtn.textContent = "В корзину";
    addBtn.onclick = function () { addToCart(item.id); };

    const infoBtn = document.createElement("button");
    infoBtn.className = "btn btn-outline";
    infoBtn.textContent = "Подробнее";
    infoBtn.onclick = function () { openProductModal(item.id); };

    actions.appendChild(addBtn);
    actions.appendChild(infoBtn);

    bottomPart.appendChild(priceEl);
    bottomPart.appendChild(actions);

    card.appendChild(topPart);
    card.appendChild(bottomPart);
    grid.appendChild(card);
  });
}

function applyFilters() {
  const search = document.getElementById("search-input").value.toLowerCase().trim();
  const author = document.getElementById("filter-author").value;
  const fandom = document.getElementById("filter-fandom").value;
  const category = document.getElementById("filter-category").value;
  const material = document.getElementById("filter-material").value;
  const sort = document.getElementById("sort-price").value;

  let filtered = products.filter(function (p) {
    const authorName = getAuthorName(p.authorId).toLowerCase();
    const matchSearch = !search ||
      p.title.toLowerCase().indexOf(search) !== -1 ||
      p.fandom.toLowerCase().indexOf(search) !== -1 ||
      authorName.indexOf(search) !== -1;

    const matchAuthor = author === "all" || p.authorId === author;
    const matchFandom = fandom === "all" || p.fandom === fandom;
    const matchCategory = category === "all" || p.category === category;
    const matchMaterial = material === "all" || p.material === material;

    return matchSearch && matchAuthor && matchFandom && matchCategory && matchMaterial;
  });

  if (sort === "asc") filtered.sort(function (a, b) { return a.price - b.price; });
  if (sort === "desc") filtered.sort(function (a, b) { return b.price - a.price; });

  renderProducts(filtered, "products-grid");
}

function renderAuthors() {
  const container = document.getElementById("authors-list");
  container.innerHTML = "";

  authors.forEach(function (a) {
    const card = document.createElement("div");
    card.className = "author-card";

    const img = document.createElement("img");
    img.className = "author-avatar";
    img.src = a.avatar;
    img.alt = a.name;
    img.onerror = function () {
      this.src = "https://" + "via.placeholder.com/100x100/132a1c/22c55e?text=🎨";
    };

    const info = document.createElement("div");
    info.className = "author-info";

    const nameEl = document.createElement("h3");
    nameEl.textContent = a.name;

    const bioEl = document.createElement("p");
    bioEl.textContent = a.bio;

    const links = document.createElement("div");
    links.className = "author-links";

    const worksBtn = document.createElement("button");
    worksBtn.className = "btn btn-primary";
    worksBtn.style.cssText = "padding: 6px 12px; font-size: 12px;";
    worksBtn.textContent = "Работы автора";
    worksBtn.onclick = function () { filterByAuthor(a.id); };

    const tgLink = document.createElement("a");
    tgLink.href = a.tg;
    tgLink.target = "_blank";
    tgLink.className = "btn btn-outline";
    tgLink.style.cssText = "padding: 6px 12px; font-size: 12px;";
    tgLink.textContent = "ТГК автора";

    links.appendChild(worksBtn);
    links.appendChild(tgLink);

    info.appendChild(nameEl);
    info.appendChild(bioEl);
    info.appendChild(links);

    card.appendChild(img);
    card.appendChild(info);
    container.appendChild(card);
  });
}

function filterByAuthor(authorId) {
  switchTab("catalog");
  document.getElementById("filter-author").value = authorId;
  applyFilters();
}

function renderFaq() {
  const container = document.getElementById("faq-list");
  if (!container || typeof faqList === "undefined") return;
  container.innerHTML = "";

  faqList.forEach(function (item, idx) {
    const faqItem = document.createElement("div");
    faqItem.className = "faq-item";
    faqItem.id = "faq-" + idx;

    const qBtn = document.createElement("button");
    qBtn.className = "faq-question";
    qBtn.onclick = function () { toggleFaq(idx); };

    const qText = document.createElement("span");
    qText.textContent = item.question;

    const arrow = document.createElement("span");
    arrow.className = "faq-arrow";
    arrow.textContent = "▼";

    qBtn.appendChild(qText);
    qBtn.appendChild(arrow);

    const ans = document.createElement("div");
    ans.className = "faq-answer";
    ans.textContent = item.answer;

    faqItem.appendChild(qBtn);
    faqItem.appendChild(ans);
    container.appendChild(faqItem);
  });
}

function toggleFaq(idx) {
  const el = document.getElementById("faq-" + idx);
  if (el) el.classList.toggle("open");
}

function toggleMenu() {
  const menu = document.getElementById("dropdown-menu");
  if (menu) menu.classList.toggle("hidden");
}

function goToFaq() {
  const menu = document.getElementById("dropdown-menu");
  if (menu) menu.classList.add("hidden");

  if (currentTab !== "catalog") {
    switchTab("catalog");
  }

  setTimeout(function () {
    const section = document.getElementById("faq-section");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 80);
}

let toastTimer;
let toastHideTimer;

function showToast(text, isError) {
  const toast = document.getElementById("toast");
  if (!toast) return;

  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);

  toast.textContent = text;
  toast.className = isError ? "toast error toast-hide" : "toast toast-hide";

  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      toast.classList.remove("toast-hide");
    });
  });

  toastTimer = setTimeout(function () {
    toast.classList.add("toast-hide");
    toastHideTimer = setTimeout(function () {
      toast.classList.add("hidden");
    }, 260);
  }, 2800);
}

function toggleFavorite(id) {
  if (favorites.indexOf(id) !== -1) {
    favorites = favorites.filter(function (favId) { return favId !== id; });
  } else {
    favorites.push(id);
  }
  localStorage.setItem("mcyt_favs", JSON.stringify(favorites));
  applyFilters();
  renderFavorites();
  updateBadges();
}

function renderFavorites() {
  const favProducts = products.filter(function (p) { return favorites.indexOf(p.id) !== -1; });renderProducts(favProducts, "favorites-grid");
}
function addToCart(id) {
const existing = cart.find(function (item) { return item.id === id; });
if (existing) {
existing.count += 1;
} else {
cart.push({ id: id, count: 1 });
}
saveCart();
showToast("Товар добавлен в корзину ");
}
function changeQty(id, delta) {
const item = cart.find(function (i) { return i.id === id; });
if (!item) return;
item.count += delta;
if (item.count <= 0) {
cart = cart.filter(function (i) { return i.id !== id; });
}
saveCart();
}
function saveCart() {
localStorage.setItem("mcyt_cart", JSON.stringify(cart));
renderCart();
updateBadges();
}
function renderCart() {
const container = document.getElementById("cart-items-container");
const checkoutBox = document.getElementById("checkout-box");
container.innerHTML = "";
if (cart.length === 0) {
const empty = document.createElement("div");
empty.className = "empty-state";
empty.textContent = "Корзина пока пуста 🛍";
container.appendChild(empty);
checkoutBox.classList.add("hidden");
return;
}
checkoutBox.classList.remove("hidden");
let total = 0;
cart.forEach(function (item) {
const product = products.find(function (p) { return p.id === item.id; });
if (!product) return;
total += product.price * item.count;
const row = document.createElement("div");
row.className = "cart-item";
const info = document.createElement("div");
info.className = "cart-item-info";
const title = document.createElement("h4");
title.textContent = product.title;
const meta = document.createElement("div");
meta.className = "cart-item-meta";
meta.textContent = "Автор: " + getAuthorName(product.authorId) + " • " + product.price + " ₽/шт.";
info.appendChild(title);
info.appendChild(meta);
const controls = document.createElement("div");
controls.className = "qty-controls";
const btnMinus = document.createElement("button");
btnMinus.className = "qty-btn";
btnMinus.textContent = "−";
btnMinus.onclick = function () { changeQty(item.id, -1); };
const countEl = document.createElement("b");
countEl.textContent = item.count;
const btnPlus = document.createElement("button");
btnPlus.className = "qty-btn";
btnPlus.textContent = "+";
btnPlus.onclick = function () { changeQty(item.id, 1); };
controls.appendChild(btnMinus);
controls.appendChild(countEl);
controls.appendChild(btnPlus);
row.appendChild(info);
row.appendChild(controls);
container.appendChild(row);
});
  let finalTotal = total;
  const discountRow = document.getElementById("discount-row");
  const discountEl = document.getElementById("cart-discount");

  if (appliedPromo) {
    let discountAmount = 0;
    if (appliedPromo.discount_type === "percent") {
      discountAmount = Math.round((total * appliedPromo.discount_value) / 100);
    } else {
      discountAmount = Math.min(appliedPromo.discount_value, total);
    }
    finalTotal = Math.max(0, total - discountAmount);
    if (discountRow && discountEl) {
      discountRow.classList.remove("hidden");
      discountEl.textContent = "-" + discountAmount + " ₽ (" + appliedPromo.code + ")";
    }
  } else if (discountRow) {
    discountRow.classList.add("hidden");
  }

  document.getElementById("cart-total").textContent = finalTotal + " ₽";

}
function updateBadges() {
document.getElementById("fav-badge").textContent = favorites.length;
const navFav = document.getElementById("nav-fav-count");
if (navFav) navFav.textContent = favorites.length > 0 ? "(" + favorites.length + ")" : "";
const totalCount = cart.reduce(function (sum, item) { return sum + item.count; }, 0);
document.getElementById("cart-badge").textContent = totalCount;
document.getElementById("nav-cart-count").textContent = totalCount > 0 ? "(" + totalCount + ")" : "";
}
function openProductModal(id) {
const p = products.find(function (item) { return item.id === id; });
if (!p) return;
const body = document.getElementById("product-modal-body");
body.innerHTML = "";
const imgWrap = document.createElement("div");
imgWrap.className = "card-img-wrap holo-card";
imgWrap.style.marginTop = "0";
const img = document.createElement("img");
img.src = p.image;
img.alt = p.title;
img.onerror = function () {
this.src = "https://" + "placeholder.com";
};
const tag = document.createElement("span");
tag.className = "fandom-tag";
tag.textContent = p.status;
const glare = document.createElement("div");
glare.className = "holo-glare";
const autoShine = document.createElement("div");
autoShine.className = "holo-auto-shine";
imgWrap.appendChild(img);
imgWrap.appendChild(tag);
imgWrap.appendChild(glare);
imgWrap.appendChild(autoShine);
const photos = Array.isArray(p.images) && p.images.length > 0 ? p.images : new Array(p.image);
let currentPhotoIdx = 0;
if (photos.length > 1) {
const prevBtn = document.createElement("button");
prevBtn.className = "gallery-nav-btn gallery-prev";
prevBtn.textContent = "‹";
const nextBtn = document.createElement("button");
nextBtn.className = "gallery-nav-btn gallery-next";
nextBtn.textContent = "›";
const dotsBox = document.createElement("div");
dotsBox.className = "gallery-dots";
const dotEls = new Array();
photos.forEach(function (_, idx) {
const d = document.createElement("span");
d.className = idx === 0 ? "gallery-dot active" : "gallery-dot";
dotsBox.appendChild(d);
dotEls.push(d);
});
function updateSlide(newIdx) {
currentPhotoIdx = (newIdx + photos.length) % photos.length;
img.src = photos.at(currentPhotoIdx);
dotEls.forEach(function (dot, idx) {
dot.classList.toggle("active", idx === currentPhotoIdx);
});
}
prevBtn.onclick = function (e) { e.stopPropagation(); updateSlide(currentPhotoIdx - 1); };
nextBtn.onclick = function (e) { e.stopPropagation(); updateSlide(currentPhotoIdx + 1); };
imgWrap.appendChild(prevBtn);
imgWrap.appendChild(nextBtn);
imgWrap.appendChild(dotsBox);
}
function handleMove(clientX, clientY) {
const rect = imgWrap.getBoundingClientRect();
const x = clientX - rect.left;
const y = clientY - rect.top;
const percentX = (x / rect.width) * 100;
const percentY = (y / rect.height) * 100;
const rotateY = ((x / rect.width) - 0.5) * 18;
const rotateX = (0.5 - (y / rect.height)) * 18;
imgWrap.style.transform = "rotateX(" + rotateX.toFixed(1) + "deg) rotateY(" + rotateY.toFixed(1) + "deg) scale(1.02)";
glare.style.setProperty("--mx", percentX.toFixed(1) + "%");
glare.style.setProperty("--my", percentY.toFixed(1) + "%");
glare.style.opacity = "1";
}
function resetHolo() {
imgWrap.style.transform = "rotateX(0deg) rotateY(0deg) scale(1)";
glare.style.opacity = "0";
}
imgWrap.addEventListener("mousemove", function (e) { handleMove(e.clientX, e.clientY); });
imgWrap.addEventListener("mouseleave", resetHolo);
imgWrap.addEventListener("touchmove", function (e) {
if (e.touches && e.touches.item(0)) {
handleMove(e.touches.item(0).clientX, e.touches.item(0).clientY);
}
}, { passive: true });
imgWrap.addEventListener("touchend", resetHolo);
const authorEl = document.createElement("div");
authorEl.className = "card-author";
authorEl.textContent = getAuthorName(p.authorId) + " • " + p.fandom;
const titleEl = document.createElement("h3");
titleEl.style.cssText = "margin: 4px 0 8px; font-size: 20px; color: #ffffff;";
titleEl.textContent = p.title;
const priceEl = document.createElement("div");
priceEl.className = "card-price";
priceEl.style.cssText = "font-size: 22px; color: #22c55e;";
priceEl.textContent = p.price + " ₽";
const metaEl = document.createElement("div");
metaEl.style.cssText = "font-size: 13px; color: #9ca3af; margin-bottom: 10px;";
metaEl.textContent = "Категория: " + p.category + " • Материал: " + p.material;
const descEl = document.createElement("p");
descEl.className = "modal-text";
descEl.textContent = p.description;
const actionsRow = document.createElement("div");
actionsRow.style.cssText = "display: flex; gap: 10px; align-items: center;";
const addBtn = document.createElement("button");
addBtn.className = "btn btn-primary";
addBtn.style.cssText = "flex: 1; padding: 13px; font-size: 15px;";
addBtn.textContent = "Добавить в корзину";
addBtn.onclick = function () {
addToCart(p.id);
closeModal("product-modal");
};
const shareBtn = document.createElement("button");
shareBtn.className = "btn btn-outline";
shareBtn.style.cssText = "padding: 13px 16px; font-size: 16px; flex-shrink: 0;";
shareBtn.title = "Поделиться товаром";
shareBtn.textContent = "🔗";
shareBtn.onclick = function () {
shareProduct(p);
};
actionsRow.appendChild(addBtn);
actionsRow.appendChild(shareBtn);
body.appendChild(imgWrap);
body.appendChild(authorEl);
body.appendChild(titleEl);
body.appendChild(priceEl);
body.appendChild(metaEl);
body.appendChild(descEl);
body.appendChild(actionsRow);
const reviewsWrap = document.createElement("div");
reviewsWrap.id = "modal-reviews-container";
body.appendChild(reviewsWrap);
loadProductReviews(p.id);
document.getElementById("product-modal").classList.remove("hidden");
}
function shareProduct(product) {
const baseUrl = window.location.origin + window.location.pathname;
const shareUrl = baseUrl + "?item=" + product.id;
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(shareUrl).then(function () {
showToast("Ссылка на «" + product.title + "» скопирована ");
}).catch(function () {
fallbackCopy(shareUrl, product.title);
});
} else {
fallbackCopy(shareUrl, product.title);
}
}
function fallbackCopy(text, title) {
const tempInput = document.createElement("input");
tempInput.value = text;
document.body.appendChild(tempInput);
tempInput.select();
document.execCommand("copy");
document.body.removeChild(tempInput);
showToast("Ссылка на «" + title + "» скопирована ");
}
function closeModal(modalId) {
document.getElementById(modalId).classList.add("hidden");
if (window.location.search) {
window.history.replaceState({}, "", window.location.pathname);
}
}
const tabOrder = new Array("catalog", "authors", "favorites", "cart", "profile");
let currentTab = "catalog";
function switchTab(tabName) {
if (tabName === currentTab) {
window.scrollTo({ top: 0, behavior: "smooth" });
return;
}
const oldIndex = tabOrder.indexOf(currentTab);
const newIndex = tabOrder.indexOf(tabName);
const directionClass = newIndex >= oldIndex ? "slide-right" : "slide-left";
currentTab = tabName;
document.querySelectorAll(".tab-content").forEach(function (el) {
el.classList.remove("active", "slide-right", "slide-left");
});
document.querySelectorAll(".nav-item").forEach(function (el) {
el.classList.remove("active");
});
const nextTab = document.getElementById("tab-" + tabName);
if (nextTab) {
nextTab.classList.add("active", directionClass);
}
const navBtn = document.querySelector('.nav-item[data-tab="' + tabName + '"]');
if (navBtn) navBtn.classList.add("active");
window.scrollTo({ top: 0, behavior: "smooth" });
}
function setupEventListeners() {
document.getElementById("search-btn").addEventListener("click", applyFilters);
document.getElementById("search-input").addEventListener("input", applyFilters);
const filterIds = new Array("filter-author", "filter-fandom", "filter-category", "filter-material", "sort-price");
filterIds.forEach(function (id) {
document.getElementById(id).addEventListener("change", applyFilters);
});
document.getElementById("reset-filters").addEventListener("click", function () {
document.getElementById("search-input").value = "";
const resetIds = new Array("filter-author", "filter-fandom", "filter-category", "filter-material");
resetIds.forEach(function (id) {
document.getElementById(id).value = "all";
});
document.getElementById("sort-price").value = "default";
renderCategoryChips();
applyFilters();
});
document.getElementById("submit-order-btn").addEventListener("click", sendOrder);
}
  // === ОТПРАВКА ЗАКАЗА ===
async function sendOrder() {
  const submitBtn = document.getElementById("submit-order-btn");
  if (submitBtn && submitBtn.disabled) return;

  let username = document.getElementById("tg-username").value.trim();
  const comment = document.getElementById("order-comment").value.trim();

  if (!username) {
    showToast("Укажите ваш @username в Telegram!", true);
    return;
  }
  if (username.charAt(0) !== "@") {
    username = "@" + username;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Оформляем заявку... ⏳";
  }

  let total = 0;
  const orderItems = new Array();
  const itemsText = cart.map(function (item, idx) {
    const p = products.find(function (prod) { return prod.id === item.id; });
    const sum = p.price * item.count;
    total += sum;
    orderItems.push({ id: p.id, title: p.title, price: p.price, count: item.count });
    return (idx + 1) + ". " + p.title + " (" + getAuthorName(p.authorId) + ") — " + item.count + " шт. × " + p.price + " ₽ = " + sum + " ₽";
  }).join("\n");

  let finalTotal = total;
  let promoInfo = "";
  if (appliedPromo) {
    let discountAmount = 0;
    if (appliedPromo.discount_type === "percent") {
      discountAmount = Math.round((total * appliedPromo.discount_value) / 100);
    } else {
      discountAmount = Math.min(appliedPromo.discount_value, total);
    }
    finalTotal = Math.max(0, total - discountAmount);
    promoInfo = "Промокод: " + appliedPromo.code + " (-" + discountAmount + " ₽)";
  }

  const client = getSupabase();
  if (client && currentUser) {
    const dbRes = await client.from("orders").insert(new Array({
      user_id: currentUser.id,
      tg_username: username,
      comment: comment,
      items: orderItems,
      total: finalTotal
    }));

    if (dbRes.error) {
      showToast("Ошибка сохранения заказа: " + dbRes.error.message, true);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Отправить заявку";
      }
      return;
    }
  }

  const date = new Date().toLocaleString("ru-RU");
  let message = "🛍 Новый заказ в MCYT.store!\n" +
    "📅 Дата: " + date + "\n" +
    "👤 Покупатель: " + username + "\n";

  if (comment) message += "💬 Комментарий: " + comment + "\n";
  if (promoInfo) message += "🎟️ " + promoInfo + "\n";
  message += "\nСостав заказа:\n" + itemsText + "\n\n💰 Итого: " + finalTotal + " ₽";

  cart = new Array();
  appliedPromo = null;
  if (document.getElementById("promo-input")) document.getElementById("promo-input").value = "";
  if (document.getElementById("promo-status-msg")) document.getElementById("promo-status-msg").textContent = "";
  if (!currentUser) document.getElementById("tg-username").value = "";
  document.getElementById("order-comment").value = "";
  saveCart();

  showToast("Заявка оформлена! Статус можно смотреть в Профиле ");
  switchTab(currentUser ? "profile" : "catalog");
  if (currentUser) loadOrders();

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = "Отправить заявку";
  }

  // Отправка дубля в Telegram в фоне
  const apiUrl = "https://api." + "telegram.org/bot" + TG_BOT_TOKEN + "/sendMessage";

  fetch(apiUrl, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: TG_CHAT_ID,
      text: message
    })
  })
    .then(async function (r) {
      if (!r.ok) {
        const errData = await r.json();
        showToast("TG ошибка: " + (errData.description || r.status), true);
      }
    })
    .catch(function () {
      showToast("TG сеть: нет доступа к api.telegram.org (нужен VPN)", true);
    });
}


// === ОБЛАЧНАЯ ЗАГРУЗКА КАТАЛОГА, КАТЕГОРИЙ, АВТОРОВ И ТОВАРОВ ===
async function loadCatalogFromDB() {
const client = getSupabase();
if (client) {
const catRes = await client.from("categories").select("*").order("id", { ascending: true });
if (!catRes.error && catRes.data && catRes.data.length > 0) {
storeCategories = catRes.data;
}
const authRes = await client.from("authors").select("*").order("name", { ascending: true });
if (!authRes.error && authRes.data && authRes.data.length > 0) {
authors.length = 0;
authRes.data.forEach(function (row) {
authors.push({
id: row.id,
name: row.name,
avatar: row.avatar,
bio: row.bio || "",
tg: row.tg || "#"
});
});
}
const res = await client.from("products").select("*").order("id", { ascending: true });
if (!res.error && res.data && res.data.length > 0) {
products.length = 0;
res.data.forEach(function (row) {
products.push({
id: row.id,
title: row.title,
authorId: row.author_id,
fandom: row.fandom,
category: row.category,
material: row.material,
price: row.price,
status: row.status,
image: row.image,
images: Array.isArray(row.images) && row.images.length > 0 ? row.images : new Array(row.image),
description: row.description
});
});
}
}
resetFilterDropdowns();
initFilters();
renderAuthors();
renderProducts(products, "products-grid");
loadGlobalReviews();
renderFavorites();
renderCart();
updateBadges();
}
function resetFilterDropdowns() {
const map = {
"filter-author": "Все авторы",
"filter-fandom": "Все фандомы",
"filter-category": "Все категории",
"filter-material": "Все материалы"
};
Object.keys(map).forEach(function (id) {
const el = document.getElementById(id);
if (el) {
el.innerHTML = "";
const def = document.createElement("option");
def.value = "all";
def.textContent = map[id];
el.appendChild(def);
}
});
}
function renderCategoryChips() {
const container = document.getElementById("quick-categories");
if (!container) return;
const currentActive = document.getElementById("filter-category").value || "all";
container.innerHTML = "";
const allBtn = document.createElement("button");
allBtn.className = currentActive === "all" ? "chip active" : "chip";
allBtn.dataset.category = "all";
allBtn.textContent = "✨ Весь мерч";
allBtn.onclick = function () { selectCategoryChip("all"); };
container.appendChild(allBtn);
storeCategories.forEach(function (cat) {
const btn = document.createElement("button");
btn.className = currentActive === cat.name ? "chip active" : "chip";
btn.dataset.category = cat.name;
btn.textContent = (cat.icon || "✦") + " " + cat.name;
btn.onclick = function () { selectCategoryChip(cat.name); };
container.appendChild(btn);
});
}
function scrollCategories(offset) {
  const container = document.getElementById("quick-categories");
  if (container) {
    container.scrollBy({ left: offset, behavior: "smooth" });
  }
}

function selectCategoryChip(category) {
document.querySelectorAll(".chip").forEach(function (c) {
c.classList.toggle("active", c.dataset.category === category);
});
document.getElementById("filter-category").value = category;
applyFilters();
const catalogHeader = document.querySelector("#tab-catalog .section-header");
if (catalogHeader) {
catalogHeader.scrollIntoView({ behavior: "smooth", block: "start" });
}
}
function renderAdminCategories() {
const section = document.getElementById("admin-categories-section");
const list = document.getElementById("admin-categories-list");
if (!section || !list) return;
const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
section.classList.toggle("hidden", !isAdmin);
if (!isAdmin) return;
list.innerHTML = "";
storeCategories.forEach(function (cat) {
const pill = document.createElement("div");
pill.style.cssText = "background:#151b23; border:1px solid #222a35; border-radius:20px; padding:6px 12px; display:flex; align-items:center; gap:8px; font-size:13px; color:#fff;";
const label = document.createElement("span");
label.textContent = (cat.icon || "✦") + " " + cat.name;
const delBtn = document.createElement("button");
delBtn.style.cssText = "background:none; border:none; color:#f43f5e; font-weight:700; cursor:pointer; font-size:13px;";
delBtn.textContent = "✕";
delBtn.onclick = function () { deleteCategoryAdmin(cat.id, cat.name); };
pill.appendChild(label);
pill.appendChild(delBtn);
list.appendChild(pill);
});
}
async function createCategoryAdmin() {
const client = getSupabase();
if (!client) return;
const icon = document.getElementById("new-cat-icon").value.trim() || "✦";
const name = document.getElementById("new-cat-name").value.trim();
if (!name) {
showToast("Введите название категории!", true);
return;
}
const res = await client.from("categories").insert(new Array({ name: name, icon: icon }));
if (res.error) {
showToast("Ошибка: такая категория уже есть", true);
} else {
document.getElementById("new-cat-icon").value = "";
document.getElementById("new-cat-name").value = "";
showToast("Кнопка категории «" + name + "» создана ✦");
await loadCatalogFromDB();
renderAdminCategories();
}
}
async function deleteCategoryAdmin(catId, catName) {
if (!confirm("Удалить кнопку категории «" + catName + "»?")) return;
const client = getSupabase();
if (!client) return;
const res = await client.from("categories").delete().eq("id", catId);
if (res.error) {
showToast("Ошибка удаления категории", true);
} else {
showToast("Категория удалена ✦");
await loadCatalogFromDB();
renderAdminCategories();
}
}
function renderAdminAuthors() {
const section = document.getElementById("admin-authors-section");
const container = document.getElementById("admin-authors-list");
if (!section || !container) return;
const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
section.classList.toggle("hidden", !isAdmin);
if (!isAdmin) return;
container.innerHTML = "";
const syncBtn = document.createElement("button");
syncBtn.className = "btn btn-outline btn-full";
syncBtn.style.cssText = "margin-bottom: 12px; font-size: 12px;";
syncBtn.textContent = "↻ Импортировать стартовых авторов в облако";
syncBtn.onclick = importInitialAuthorsToDB;
container.appendChild(syncBtn);
authors.forEach(function (a) {
const card = document.createElement("div");
card.className = "order-card";
const top = document.createElement("div");
top.style.cssText = "display: flex; gap: 10px; align-items: center; margin-bottom: 10px;";
const thumb = document.createElement("img");
thumb.src = a.avatar;
thumb.style.cssText = "width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex-shrink: 0; border: 1px solid #22c55e;";
const info = document.createElement("div");
info.style.flex = "1";
info.innerHTML = "" + a.name + "" + (a.bio || "Без описания") + "";
top.appendChild(thumb);
top.appendChild(info);
const row = document.createElement("div");
row.className = "admin-row";
const tgInput = document.createElement("input");
tgInput.type = "text";
tgInput.placeholder = "Ссылка на ТГК";
tgInput.value = a.tg === "#" ? "" : a.tg;
const saveBtn = document.createElement("button");
saveBtn.className = "btn btn-primary";
saveBtn.style.cssText = "padding: 8px 10px; font-size: 12px;";
saveBtn.textContent = "ОК";
saveBtn.onclick = function () {
updateAuthorAdmin(a.id, tgInput.value.trim());
};
const delBtn = document.createElement("button");
delBtn.className = "btn btn-outline";
delBtn.style.cssText = "padding: 8px 10px; font-size: 12px; border-color: #f43f5e; color: #f43f5e;";
delBtn.textContent = "🗑️";
delBtn.onclick = function () {
deleteAuthorAdmin(a.id, a.name);
};
row.appendChild(tgInput);
row.appendChild(saveBtn);
row.appendChild(delBtn);
card.appendChild(top);
card.appendChild(row);
container.appendChild(card);
});
}
async function importInitialAuthorsToDB() {
const client = getSupabase();
if (!client) return;
const existingRes = await client.from("authors").select("id");
const existingIds = existingRes.data
? existingRes.data.map(function (item) { return item.id; })
: new Array();
const missingAuthors = initialDefaultAuthors.filter(function (a) {
return existingIds.indexOf(a.id) === -1;
});
if (missingAuthors.length === 0) {
showToast("Все стартовые авторы уже в облаке ✦");
return;
}
const rows = missingAuthors.map(function (a) {
return { id: a.id, name: a.name, avatar: a.avatar, bio: a.bio, tg: a.tg };
});
const res = await client.from("authors").insert(rows);
if (res.error) {
showToast("Ошибка импорта авторов: " + res.error.message, true);
} else {
showToast("Добавлено стартовых авторов: " + rows.length + " шт. ✦");
await loadCatalogFromDB();
renderAdminAuthors();
}
}
function openAddAuthorModal() {
document.getElementById("new-author-name").value = "";
document.getElementById("new-author-bio").value = "";
document.getElementById("new-author-tg").value = "";
document.getElementById("new-author-avatar").value = "";
document.getElementById("add-author-modal").classList.remove("hidden");
}
async function createAuthorAdmin() {
const sb = getSupabase();
if (!sb) return;
const name = document.getElementById("new-author-name").value.trim();
const bio = document.getElementById("new-author-bio").value.trim();
let tg = document.getElementById("new-author-tg").value.trim();
const avatarFile = document.getElementById("new-author-avatar").files.item(0);
if (!name || !avatarFile) {
showToast("Укажите имя художника и выберите аватарку!", true);
return;
}
if (tg && tg.indexOf("http") !== 0) {
tg = "https://" + "t.me/" + tg.replace("@", "");
}
try {
showToast("Загружаем аватарку автора... ⏳");
const avatarUrl = await uploadStorageFile(avatarFile, "authors", 300);
const authorId = "author_" + Date.now();
const res = await sb.from("authors").insert(new Array({
id: authorId,
name: name,
avatar: avatarUrl,
bio: bio,
tg: tg || "#"
}));
if (res.error) {
showToast("Ошибка: " + res.error.message, true);
} else {
closeModal("add-author-modal");
showToast("Автор «" + name + "» добавлен ✦");
await loadCatalogFromDB();
renderAdminAuthors();
}
} catch (err) {
showToast("Ошибка: " + (err.message || err), true);
}
}
async function updateAuthorAdmin(authorId, newTg) {
const client = getSupabase();
if (!client) return;
let formattedTg = newTg;
if (formattedTg && formattedTg.indexOf("http") !== 0) {
formattedTg = "https://" + "t.me/" + formattedTg.replace("@", "");
}
const res = await client
.from("authors")
.update({ tg: formattedTg || "#" })
.eq("id", authorId);
if (res.error) {
showToast("Ошибка обновления автора", true);
} else {
showToast("Ссылка автора обновлена ✦");
await loadCatalogFromDB();
renderAdminAuthors();
}
}
async function deleteAuthorAdmin(authorId, name) {
if (!confirm("Удалить автора «" + name + "» из списка?")) return;
const client = getSupabase();
if (!client) return;
const res = await client.from("authors").delete().eq("id", authorId);
if (res.error) {
showToast("Ошибка удаления автора", true);
} else {
showToast("Автор удалён ✦");
await loadCatalogFromDB();
renderAdminAuthors();
}
}
function renderAdminProducts() {
const section = document.getElementById("admin-products-section");
const container = document.getElementById("admin-products-list");
if (!section || !container) return;
const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
section.classList.toggle("hidden", !isAdmin);
if (!isAdmin) return;
container.innerHTML = "";
const syncBtn = document.createElement("button");
syncBtn.className = "btn btn-outline btn-full";
syncBtn.style.cssText = "margin-bottom: 12px; font-size: 12px;";
syncBtn.textContent = "↻ Импортировать стартовые товары в облако";
syncBtn.onclick = importInitialProductsToDB;
container.appendChild(syncBtn);
products.forEach(function (p) {
const card = document.createElement("div");
card.className = "order-card";
const top = document.createElement("div");
top.style.cssText = "display: flex; gap: 10px; align-items: center; margin-bottom: 10px;";
const thumb = document.createElement("img");
thumb.src = p.image;
thumb.style.cssText = "width: 48px; height: 48px; border-radius: 10px; object-fit: cover; flex-shrink: 0;";
const info = document.createElement("div");
info.style.flex = "1";
const photosCount = Array.isArray(p.images) ? p.images.length : 1;
info.innerHTML = "" + p.title + "" + getAuthorName(p.authorId) + " • " + photosCount + " фото";
top.appendChild(thumb);
top.appendChild(info);
const row = document.createElement("div");
row.className = "admin-row";
const priceInput = document.createElement("input");
priceInput.type = "number";
priceInput.value = p.price;
priceInput.title = "Цена (₽)";
const statusSelect = document.createElement("select");
const stList = new Array("В наличии", "Предзаказ", "Скоро", "Нет в наличии");
stList.forEach(function (st) {
const opt = document.createElement("option");
opt.value = st;
opt.textContent = st;
if (p.status === st) opt.selected = true;
statusSelect.appendChild(opt);
});
const saveBtn = document.createElement("button");
saveBtn.className = "btn btn-primary";
saveBtn.style.cssText = "padding: 8px 10px; font-size: 12px;";
saveBtn.textContent = "ОК";
saveBtn.onclick = function () {
updateProductAdmin(p.id, parseInt(priceInput.value, 10), statusSelect.value);
};
const delBtn = document.createElement("button");
delBtn.className = "btn btn-outline";
delBtn.style.cssText = "padding: 8px 10px; font-size: 12px; border-color: #f43f5e; color: #f43f5e;";
delBtn.textContent = "🗑️";
delBtn.onclick = function () {
deleteProductAdmin(p.id, p.title);
};
row.appendChild(priceInput);
row.appendChild(statusSelect);
row.appendChild(saveBtn);
row.appendChild(delBtn);
card.appendChild(top);
card.appendChild(row);
container.appendChild(card);
});
}
async function importInitialProductsToDB() {
const client = getSupabase();
if (!client) return;
const existingRes = await client.from("products").select("title");
const existingTitles = existingRes.data
? existingRes.data.map(function (item) { return item.title; })
: new Array();
const missingProducts = initialDefaultProducts.filter(function (p) {
return existingTitles.indexOf(p.title) === -1;
});
if (missingProducts.length === 0) {
showToast("Все стартовые товары уже в облаке ✦");
return;
}
const rows = missingProducts.map(function (p) {
return {
title: p.title,
author_id: p.authorId,
fandom: p.fandom,
category: p.category,
material: p.material,
price: p.price,
status: p.status,
image: p.image,
images: new Array(p.image),
description: p.description
};
});
const res = await client.from("products").insert(rows);
if (res.error) {
showToast("Ошибка импорта: " + res.error.message, true);
} else {
showToast("Добавлено стартовых товаров: " + rows.length + " шт. ✦");
await loadCatalogFromDB();
renderAdminProducts();
}
}
function openAddProductModal() {
const authorSelect = document.getElementById("new-prod-author");
authorSelect.innerHTML = "";
authors.forEach(function (a) {
const opt = document.createElement("option");
opt.value = a.id;
opt.textContent = a.name;
authorSelect.appendChild(opt);
});
const catSelect = document.getElementById("new-prod-category");
if (catSelect) {
catSelect.innerHTML = "";
storeCategories.forEach(function (c) {
const opt = document.createElement("option");
opt.value = c.name;
opt.textContent = (c.icon || "✦") + " " + c.name;
catSelect.appendChild(opt);
});
}
document.getElementById("new-prod-title").value = "";
document.getElementById("new-prod-fandom").value = "";
document.getElementById("new-prod-material").value = "";
document.getElementById("new-prod-price").value = "";
document.getElementById("new-prod-desc").value = "";
document.getElementById("new-prod-image").value = "";
document.getElementById("add-product-modal").classList.remove("hidden");
}
async function createNewProduct() {
const sb = getSupabase();
if (!sb) return;
const title = document.getElementById("new-prod-title").value.trim();
const authorId = document.getElementById("new-prod-author").value;
const fandom = document.getElementById("new-prod-fandom").value.trim();
const category = document.getElementById("new-prod-category").value.trim();
const material = document.getElementById("new-prod-material").value.trim();
const price = parseInt(document.getElementById("new-prod-price").value, 10);
const status = document.getElementById("new-prod-status").value;
const desc = document.getElementById("new-prod-desc").value.trim();
const filesList = document.getElementById("new-prod-image").files;
if (!title || !fandom || !category || !material || !price || !filesList || filesList.length === 0) {
showToast("Заполните все обязательные поля и выберите хотя бы 1 фото!", true);
return;
}
try {
showToast("Загружаем фото (" + filesList.length + " шт.)... ⏳");
const uploadedUrls = new Array();
for (let i = 0; i < filesList.length; i++) {
const url = await uploadStorageFile(filesList.item(i), "products", 750);
uploadedUrls.push(url);
}
const res = await sb.from("products").insert(new Array({
title: title,
author_id: authorId,
fandom: fandom,
category: category,
material: material,
price: price,
status: status,
image: uploadedUrls.at(0),
images: uploadedUrls,
description: desc
}));
if (res.error) {
showToast("Ошибка: " + res.error.message, true);
} else {
closeModal("add-product-modal");
showToast("Товар «" + title + "» добавлен (" + uploadedUrls.length + " фото) ✦");
await loadCatalogFromDB();
renderAdminProducts();
}
} catch (err) {
showToast("Ошибка загрузки фото: " + (err.message || err), true);
}
}
async function updateProductAdmin(prodId, newPrice, newStatus) {
const client = getSupabase();
if (!client || !newPrice) return;
const res = await client
.from("products")
.update({ price: newPrice, status: newStatus })
.eq("id", prodId);
if (res.error) {
showToast("Ошибка обновления товара", true);
} else {
showToast("Товар обновлён ✦");
await loadCatalogFromDB();
renderAdminProducts();
}
}
async function deleteProductAdmin(prodId, title) {
if (!confirm("Удалить товар «" + title + "» из магазина?")) return;
const client = getSupabase();
if (!client) return;
const res = await client.from("products").delete().eq("id", prodId);
if (res.error) {
showToast("Ошибка удаления товара", true);
} else {
showToast("Товар удалён ✦");
await loadCatalogFromDB();
renderAdminProducts();
}
}
// === ПОЛНОЭКРАННЫЙ ПРОСМОТР ФОТО С ЗУМОМ ===
let currentLightboxZoom = 1;

function openLightbox(src) {
  const lb = document.getElementById("image-lightbox");
  const img = document.getElementById("lightbox-img");
  if (!lb || !img) return;

  currentLightboxZoom = 1;
  img.src = src;
  img.style.transform = "scale(1)";
  img.style.cursor = "zoom-in";
  document.getElementById("lightbox-zoom-label").textContent = "100%";

  img.onclick = function (e) {
    e.stopPropagation();
    if (currentLightboxZoom === 1) {
      setLightboxZoom(2);
    } else {
      setLightboxZoom(1);
    }
  };

  lb.classList.remove("hidden");
}

function setLightboxZoom(val) {
  currentLightboxZoom = Math.min(Math.max(val, 1), 3.4);
  const img = document.getElementById("lightbox-img");
  const label = document.getElementById("lightbox-zoom-label");
  if (img) {
    img.style.transform = "scale(" + currentLightboxZoom.toFixed(1) + ")";
    img.style.cursor = currentLightboxZoom > 1 ? "zoom-out" : "zoom-in";
  }
  if (label) {
    label.textContent = Math.round(currentLightboxZoom * 100) + "%";
  }
}

function changeLightboxZoom(delta) {
  setLightboxZoom(currentLightboxZoom + delta);
}

function closeLightbox(e) {
  if (e.target.id === "image-lightbox" || e.target.id === "lightbox-stage") {
    forceCloseLightbox();
  }
}

function forceCloseLightbox() {
  const lb = document.getElementById("image-lightbox");
  if (lb) lb.classList.add("hidden");
}

// === ОТЗЫВЫ ПОКУПАТЕЛЕЙ (КАРУСЕЛЬ + ПРОВЕРКА ПОКУПКИ) ===
let selectedReviewRating = 5;

function renderReviewsCarousel(container, reviewsList, showProductTitle, reloadProductId) {
  container.innerHTML = "";
  let idx = 0;

  const wrap = document.createElement("div");
  wrap.className = "reviews-carousel";

  const slot = document.createElement("div");
  wrap.appendChild(slot);

  function showSlide(newIdx) {
    idx = (newIdx + reviewsList.length) % reviewsList.length;
    slot.innerHTML = "";
    const rev = reviewsList.at(idx);
    let pTitle = null;
    if (showProductTitle) {
      const prod = products.find(function (p) { return p.id === rev.product_id; });
      pTitle = prod ? prod.title : "Мерч MCYT.store";
    }
    slot.appendChild(buildReviewCard(rev, pTitle, reloadProductId));
    if (counterEl) {
      counterEl.textContent = (idx + 1) + " из " + reviewsList.length;
    }
  }

  let counterEl = null;
  if (reviewsList.length > 1) {
    const controls = document.createElement("div");
    controls.className = "reviews-carousel-controls";

    const prevBtn = document.createElement("button");
    prevBtn.className = "rev-nav-btn";
    prevBtn.textContent = "‹ Назад";
    prevBtn.onclick = function () { showSlide(idx - 1); };

    counterEl = document.createElement("span");
    counterEl.className = "rev-counter";

    const nextBtn = document.createElement("button");
    nextBtn.className = "rev-nav-btn";
    nextBtn.textContent = "Вперёд ›";
    nextBtn.onclick = function () { showSlide(idx + 1); };

    controls.appendChild(prevBtn);
    controls.appendChild(counterEl);
    controls.appendChild(nextBtn);
    wrap.appendChild(controls);
  }

  container.appendChild(wrap);
  showSlide(0);
}

async function loadGlobalReviews() {
  const container = document.getElementById("global-reviews-list");
  if (!container) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(15);

  container.innerHTML = "";

  if (res.error || !res.data || res.data.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Отзывов пока нет — станьте первым в карточке любого товара ";
    container.appendChild(empty);
    return;
  }

  renderReviewsCarousel(container, res.data, true, null);
}

async function checkUserBoughtProduct(productId) {
  if (!currentUser) return false;
  if (currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return true;
  }

  const client = getSupabase();
  if (!client) return false;

  const res = await client
    .from("orders")
    .select("items, status")
    .eq("user_id", currentUser.id);

  if (res.error || !res.data) return false;

  return res.data.some(function (order) {
    if (order.status === "Отменено") return false;
    const arr = Array.isArray(order.items) ? order.items : new Array();
    return arr.some(function (it) { return it.id === productId; });
  });
}

async function loadProductReviews(productId) {
  const container = document.getElementById("modal-reviews-container");
  if (!container) return;
  const client = getSupabase();
  if (!client) return;

  container.innerHTML = "";

  const box = document.createElement("div");
  box.className = "review-form-box";

  const title = document.createElement("h4");
  title.style.cssText = "color: #fff; font-size: 16px; margin-bottom: 10px;";
  title.textContent = "Отзывы о товаре ⭐";
  box.appendChild(title);

  const listDiv = document.createElement("div");
  box.appendChild(listDiv);

  const res = await client
    .from("reviews")
    .select("*")
    .eq("product_id", productId)
    .order("created_at", { ascending: false });

  if (!res.error && res.data && res.data.length > 0) {
    renderReviewsCarousel(listDiv, res.data, false, productId);
  } else {
    const empty = document.createElement("div");
    empty.style.cssText = "font-size: 13px; color: #9ca3af; margin-bottom: 10px;";
    empty.textContent = "Пока нет отзывов на этот товар.";
    listDiv.appendChild(empty);
  }

  if (currentUser) {
    const canReview = await checkUserBoughtProduct(productId);

    if (canReview) {
      selectedReviewRating = 5;
      const form = document.createElement("div");
      form.style.marginTop = "14px";

      const lbl = document.createElement("label");
      lbl.style.cssText = "font-size: 12px; color: #9ca3af; display: block;";
      lbl.textContent = "Ваша оценка:";
      form.appendChild(lbl);

      const picker = document.createElement("div");
      picker.className = "star-picker";
      const starBtns = new Array();

      for (let i = 1; i <= 5; i++) {
        const sBtn = document.createElement("button");
        sBtn.type = "button";
        sBtn.className = "star-btn active";
        sBtn.textContent = "★";
        sBtn.onclick = function () {
          selectedReviewRating = i;
          starBtns.forEach(function (b, idx) {
            b.classList.toggle("active", idx < i);
          });
        };
        picker.appendChild(sBtn);
        starBtns.push(sBtn);
      }
      form.appendChild(picker);

      const textInput = document.createElement("input");
      textInput.type = "text";
      textInput.id = "rev-comment-input";
      textInput.placeholder = "Поделитесь впечатлениями о качестве...";
      textInput.style.cssText = "width: 100%; padding: 10px 12px; border-radius: 12px; border: 1px solid #2a3441; background: #0e1217; color: #fff; font-size: 14px; margin-bottom: 8px;";
      form.appendChild(textInput);

      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.id = "rev-photo-input";
      fileInput.accept = "image/*";
      fileInput.className = "file-input";
      fileInput.style.marginBottom = "10px";
      form.appendChild(fileInput);

      const sendBtn = document.createElement("button");
      sendBtn.className = "btn btn-primary btn-full";
      sendBtn.textContent = "Оставить отзыв";
      sendBtn.onclick = function () { submitProductReview(productId); };
      form.appendChild(sendBtn);

      box.appendChild(form);
    } else {
      const buyHint = document.createElement("div");
      buyHint.style.cssText = "font-size: 12px; color: #9ca3af; margin-top: 12px; background: #0e1217; padding: 10px 12px; border-radius: 12px; border: 1px solid #222a35;";
      buyHint.textContent = "Оставлять отзывы могут только покупатели, оформившие заказ на этот товар ";
      box.appendChild(buyHint);
    }
  } else {
    const loginHint = document.createElement("div");
    loginHint.style.cssText = "font-size: 12px; color: #9ca3af; margin-top: 10px;";
    loginHint.innerHTML = "Чтобы оставить отзыв, <a href='javascript:void(0)' onclick=\"closeModal('product-modal'); switchTab('profile');\" style='color:#22c55e;'>войдите в профиль</a>.";
    box.appendChild(loginHint);
  }

  container.appendChild(box);
}

function buildReviewCard(rev, productTitle, reloadProductId) {
  const card = document.createElement("div");
  card.className = "review-card";

  const header = document.createElement("div");
  header.className = "review-header";

  const userBox = document.createElement("div");
  userBox.className = "review-user";

  if (rev.user_avatar) {
    const img = document.createElement("img");
    img.className = "review-avatar";
    img.src = rev.user_avatar;
    userBox.appendChild(img);
  } else {
    const ph = document.createElement("div");
    ph.className = "review-avatar";
    ph.textContent = (rev.user_name || "U").charAt(0).toUpperCase();
    userBox.appendChild(ph);
  }

  const nameWrap = document.createElement("div");
  const nameEl = document.createElement("div");
  nameEl.style.cssText = "font-weight: 700; font-size: 13px; color: #fff;";
  nameEl.textContent = rev.user_name;
  nameWrap.appendChild(nameEl);

  if (productTitle) {
    const prodTag = document.createElement("div");
    prodTag.style.cssText = "font-size: 11px; color: #22c55e;";
    prodTag.textContent = "Товар: " + productTitle;
    nameWrap.appendChild(prodTag);
  }

  userBox.appendChild(nameWrap);

  const rightBox = document.createElement("div");
  rightBox.style.cssText = "display: flex; align-items: center; gap: 8px;";

  const stars = document.createElement("div");
  stars.className = "review-stars";
  stars.textContent = "★".repeat(rev.rating) + "☆".repeat(5 - rev.rating);
  rightBox.appendChild(stars);
const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
const isOwner = currentUser && currentUser.id === rev.user_id;
if (isAdmin || isOwner) {
const delBtn = document.createElement("button");
delBtn.style.cssText = "background: none; border: none; color: #f43f5e; cursor: pointer; font-size: 13px;";
delBtn.title = "Удалить отзыв";
delBtn.textContent = "🗑️";
delBtn.onclick = function () { deleteReview(rev.id, reloadProductId); };
rightBox.appendChild(delBtn);
}
header.appendChild(userBox);
header.appendChild(rightBox);
const textEl = document.createElement("div");
textEl.className = "review-text";
textEl.textContent = rev.comment;
card.appendChild(header);
card.appendChild(textEl);
if (rev.photo) {
const photoImg = document.createElement("img");
photoImg.className = "review-photo";
photoImg.src = rev.photo;
photoImg.style.cursor = "zoom-in";
photoImg.onclick = function () { openLightbox(rev.photo); };
card.appendChild(photoImg);
}
return card;
}
async function submitProductReview(productId) {
const client = getSupabase();
if (!client || !currentUser) return;
const comment = document.getElementById("rev-comment-input").value.trim();
const photoFile = document.getElementById("rev-photo-input").files.item(0);
if (!comment) {
showToast("Напишите текст отзыва!", true);
return;
}
const meta = currentUser.user_metadata || {};
const userTg = meta.tg_username || "";
const defaultNick = userTg ? userTg.replace("@", "") : currentUser.email.split("@").at(0);
const userName = meta.nickname || defaultNick;
const userAvatar = meta.avatar || "";
try {
let photoUrl = "";
if (photoFile) {
showToast("Загружаем фото к отзыву... ⏳");
photoUrl = await uploadStorageFile(photoFile, "reviews", 600);
}
const res = await client.from("reviews").insert(new Array({
product_id: productId,
user_id: currentUser.id,
user_name: userName,
user_avatar: userAvatar,
rating: selectedReviewRating,
comment: comment,
photo: photoUrl
}));
if (res.error) {
showToast("Ошибка: " + res.error.message, true);
} else {
showToast("Спасибо за отзыв! ");
loadProductReviews(productId);
loadGlobalReviews();
}
} catch (err) {
showToast("Ошибка отправки отзыва", true);
}
}
async function deleteReview(reviewId, reloadProductId) {
if (!confirm("Удалить этот отзыв?")) return;
const client = getSupabase();
if (!client) return;
const res = await client.from("reviews").delete().eq("id", reviewId);
if (res.error) {
showToast("Ошибка удаления отзыва", true);
} else {
showToast("Отзыв удалён ");
if (reloadProductId) loadProductReviews(reloadProductId);
loadGlobalReviews();
}
}
// === ПРОМОКОДЫ НА СКИДКУ ===
async function applyPromoCode() {
  const input = document.getElementById("promo-input");
  const statusMsg = document.getElementById("promo-status-msg");
  const code = input.value.trim().toUpperCase();

  if (!code) {
    appliedPromo = null;
    if (statusMsg) statusMsg.textContent = "";
    renderCart();
    return;
  }

  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("promocodes")
    .select("*")
    .eq("code", code)
    .eq("active", true)
    .maybeSingle();

  if (res.error || !res.data) {
    appliedPromo = null;
    if (statusMsg) {
      statusMsg.style.color = "#f43f5e";
      statusMsg.textContent = "Промокод не найден или неактивен ✕";
    }
    showToast("Промокод недействителен", true);
  } else {
    appliedPromo = res.data;
    const label = appliedPromo.discount_type === "percent"
      ? appliedPromo.discount_value + "%"
      : appliedPromo.discount_value + " ₽";
    if (statusMsg) {
      statusMsg.style.color = "#22c55e";
      statusMsg.textContent = "Промокод «" + appliedPromo.code + "» применён! Скидка: " + label + " ";
    }
    showToast("Скидка " + label + " применена ");
  }
  renderCart();
}

async function renderAdminPromos() {
  const section = document.getElementById("admin-promos-section");
  const list = document.getElementById("admin-promos-list");
  if (!section || !list) return;

  const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  section.classList.toggle("hidden", !isAdmin);
  if (!isAdmin) return;

  const client = getSupabase();
  if (!client) return;

  const res = await client.from("promocodes").select("*").order("id", { ascending: false });
  list.innerHTML = "";

  if (res.error || !res.data || res.data.length === 0) {
    const empty = document.createElement("div");
    empty.style.cssText = "font-size: 12px; color: #9ca3af;";
    empty.textContent = "Активных промокодов пока нет";
    list.appendChild(empty);
    return;
  }

  res.data.forEach(function (promo) {
    const pill = document.createElement("div");
    pill.style.cssText = "background:#151b23; border:1px solid #222a35; border-radius:20px; padding:6px 12px; display:flex; align-items:center; gap:8px; font-size:13px; color:#fff;";

    const valText = promo.discount_type === "percent" ? promo.discount_value + "%" : promo.discount_value + " ₽";
    const label = document.createElement("span");
    label.innerHTML = "🎟️ <b style='color:#4ade80;'>" + promo.code + "</b> (−" + valText + ")";

    const delBtn = document.createElement("button");
    delBtn.style.cssText = "background:none; border:none; color:#f43f5e; font-weight:700; cursor:pointer; font-size:13px;";
    delBtn.textContent = "✕";
    delBtn.onclick = function () { deletePromoAdmin(promo.id, promo.code); };

    pill.appendChild(label);
    pill.appendChild(delBtn);
    list.appendChild(pill);
  });
}

async function createPromoAdmin() {
  const client = getSupabase();
  if (!client) return;

  const code = document.getElementById("new-promo-code").value.trim().toUpperCase();
  const type = document.getElementById("new-promo-type").value;
  const val = parseInt(document.getElementById("new-promo-value").value, 10);

  if (!code || !val || val <= 0) {
    showToast("Укажите код и размер скидки!", true);
    return;
  }

  const res = await client.from("promocodes").insert(new Array({
    code: code,
    discount_type: type,
    discount_value: val,
    active: true
  }));

  if (res.error) {
    showToast("Ошибка: такой промокод уже существует", true);
  } else {
    document.getElementById("new-promo-code").value = "";
    document.getElementById("new-promo-value").value = "";
    showToast("Промокод «" + code + "» создан ✦");
    renderAdminPromos();
  }
}

async function deletePromoAdmin(promoId, code) {
  if (!confirm("Удалить промокод «" + code + "»?")) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client.from("promocodes").delete().eq("id", promoId);
  if (res.error) {
    showToast("Ошибка удаления промокода", true);
  } else {
    showToast("Промокод удалён ✦");
    renderAdminPromos();
  }
}
// === ВСТРОЕННЫЙ ЧАТ ПО ЗАКАЗУ ===
let activeChatOrderId = null;
let chatPollTimer = null;

function openOrderChat(orderId, buyerTg) {
  activeChatOrderId = orderId;
  const isAdmin = currentUser && currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const titleEl = document.getElementById("order-chat-title");
  if (titleEl) {
    titleEl.textContent = isAdmin
      ? "Чат по заказу №" + orderId + " (" + buyerTg + ")"
      : "Чат с продавцом • Заказ №" + orderId;
  }

  document.getElementById("chat-text-input").value = "";
  document.getElementById("chat-image-input").value = "";
  document.getElementById("chat-file-preview").textContent = "";
  document.getElementById("order-chat-modal").classList.remove("hidden");

  loadOrderMessages(true);
  updateSingleChatBadge(activeChatOrderId);
  clearInterval(chatPollTimer);
  chatPollTimer = setInterval(function () {
    loadOrderMessages(false);
  }, 4000);
}

function closeOrderChat() {
  activeChatOrderId = null;
  clearInterval(chatPollTimer);
  document.getElementById("order-chat-modal").classList.add("hidden");
  cancelEditChatMessage();
}

function handleChatFileSelect() {
  const file = document.getElementById("chat-image-input").files.item(0);
  const preview = document.getElementById("chat-file-preview");
  if (preview) {
    preview.textContent = file ? "Прикреплено фото: " + file.name : "";
  }
}

let editingMessageId = null;

function startEditChatMessage(msgId, currentText) {
  editingMessageId = msgId;
  const input = document.getElementById("chat-text-input");
  const preview = document.getElementById("chat-file-preview");
  if (input) {
    input.value = currentText;
    input.focus();
  }
  if (preview) {
    preview.innerHTML = "Редактирование сообщения ✎ <a href='javascript:void(0)' onclick='cancelEditChatMessage()' style='color:#f43f5e; margin-left:6px;'>Отмена</a>";
  }
}

function cancelEditChatMessage() {
  editingMessageId = null;
  const input = document.getElementById("chat-text-input");
  const preview = document.getElementById("chat-file-preview");
  if (input) input.value = "";
  if (preview) preview.textContent = "";
}

async function deleteChatMessage(msgId) {
  if (!confirm("Удалить это сообщение?")) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client.from("order_messages").delete().eq("id", msgId);
  if (res.error) {
    showToast("Ошибка удаления: " + res.error.message, true);
  } else {
    if (editingMessageId === msgId) cancelEditChatMessage();
    loadOrderMessages(false);
    if (activeChatOrderId) updateSingleChatBadge(activeChatOrderId);
  }
}

async function loadOrderMessages(scrollToBottom) {
  if (!activeChatOrderId || !currentUser) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("order_messages")
    .select("*")
    .eq("order_id", activeChatOrderId)
    .order("created_at", { ascending: true });

  const box = document.getElementById("order-chat-messages");
  if (!box || res.error) return;

  const hasUnreadFromOther = Array.isArray(res.data) && res.data.some(function (m) {
    return !m.is_read && m.sender_id !== currentUser.id;
  });

  if (hasUnreadFromOther) {
    await client
      .from("order_messages")
      .update({ is_read: true })
      .eq("order_id", activeChatOrderId)
      .eq("is_read", false)
      .neq("sender_id", currentUser.id);

    updateSingleChatBadge(activeChatOrderId);
  }

  const wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = "";

  if (!res.data || res.data.length === 0) {
    const empty = document.createElement("div");
    empty.style.cssText = "text-align: center; color: #9ca3af; font-size: 12px; margin: auto;";
    empty.textContent = "Сообщений пока нет. Напишите сюда, чтобы обсудить оплату или доставку ✦";
    box.appendChild(empty);
    return;
  }

  const isAdmin = currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();

   res.data.forEach(function (msg) {
    const isMine = msg.sender_id === currentUser.id;

    const row = document.createElement("div");
    row.className = isMine ? "chat-msg-row mine" : "chat-msg-row theirs";

    if (!isMine) {
      const displayName = msg.is_admin ? "Продавец" : (msg.sender_name || "Покупатель");
      if (msg.sender_avatar) {
        const avImg = document.createElement("img");
        avImg.className = "chat-msg-avatar";
        avImg.src = msg.sender_avatar;
        avImg.onerror = function () {
          avImg.style.display = "none";
        };
        row.appendChild(avImg);
      } else {
        const avPh = document.createElement("div");
        avPh.className = "chat-msg-avatar";
        avPh.textContent = displayName.charAt(0).toUpperCase();
        row.appendChild(avPh);
      }
    }

    const bubble = document.createElement("div");
    bubble.className = isMine ? "chat-bubble mine" : "chat-bubble theirs";

    if (!isMine) {
      const tag = document.createElement("div");
      tag.className = "chat-sender-tag";
      tag.textContent = msg.is_admin
        ? "Продавец (MCYT.store) 👑"
        : (msg.sender_name || "Покупатель");
      bubble.appendChild(tag);
    }


    if (msg.message) {
      const txt = document.createElement("div");
      txt.textContent = msg.message;
      bubble.appendChild(txt);
    }

    if (msg.image_url) {
      const img = document.createElement("img");
      img.className = "chat-msg-img";
      img.src = msg.image_url;
      img.onclick = function () { openLightbox(msg.image_url); };
      bubble.appendChild(img);
    }

    const metaRow = document.createElement("div");
    metaRow.className = "chat-meta-row";

    if (isMine || isAdmin) {
      const actions = document.createElement("div");
      actions.className = "chat-actions-inline";

      if (isMine && msg.message) {
        const editBtn = document.createElement("button");
        editBtn.className = "chat-mini-btn";
        editBtn.title = "Редактировать";
        editBtn.textContent = "✎";
        editBtn.onclick = function () { startEditChatMessage(msg.id, msg.message); };
        actions.appendChild(editBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.className = "chat-mini-btn del";
      delBtn.title = "Удалить";
      delBtn.textContent = "🗑️";
      delBtn.onclick = function () { deleteChatMessage(msg.id); };
      actions.appendChild(delBtn);

      metaRow.appendChild(actions);
    }

    if (msg.is_edited) {
      const edTag = document.createElement("span");
      edTag.className = "chat-edited-tag";
      edTag.textContent = "ред.";
      metaRow.appendChild(edTag);
    }

    const timeEl = document.createElement("span");
    timeEl.className = "chat-time";
    timeEl.style.marginTop = "0";
    timeEl.textContent = new Date(msg.created_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    metaRow.appendChild(timeEl);

    if (isMine) {
      const ticks = document.createElement("span");
      ticks.className = msg.is_read ? "chat-ticks read" : "chat-ticks";
      ticks.title = msg.is_read ? "Прочитано" : "Отправлено";
      ticks.textContent = msg.is_read ? "✓✓" : "✓";
      metaRow.appendChild(ticks);
    }

    bubble.appendChild(metaRow);
    row.appendChild(bubble);
    box.appendChild(row);

  });

  if (scrollToBottom || wasAtBottom) {
    box.scrollTop = box.scrollHeight;
  }
}

async function sendOrderMessage() {
  if (!activeChatOrderId || !currentUser) return;
  const client = getSupabase();
  if (!client) return;

  const textInput = document.getElementById("chat-text-input");
  const fileInput = document.getElementById("chat-image-input");
  const text = textInput.value.trim();
  const file = fileInput.files.item(0);

  if (editingMessageId) {
    if (!text) {
      showToast("Текст сообщения не может быть пустым!", true);
      return;
    }
    const editId = editingMessageId;
    cancelEditChatMessage();

    const updRes = await client
      .from("order_messages")
      .update({ message: text, is_edited: true })
      .eq("id", editId);

    if (updRes.error) {
      showToast("Ошибка редактирования: " + updRes.error.message, true);
    } else {
      loadOrderMessages(false);
    }
    return;
  }

  if (!text && !file) return;

  const isAdmin = currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const meta = currentUser.user_metadata || {};
  const userTg = meta.tg_username || "";
  const defaultNick = userTg ? userTg.replace("@", "") : currentUser.email.split("@").at(0);
  const currentSenderName = meta.nickname || defaultNick;
  const currentSenderAvatar = meta.avatar || "";

  textInput.value = "";
  fileInput.value = "";
  document.getElementById("chat-file-preview").textContent = "";

  try {
    let imageUrl = "";
    if (file) {
      showToast("Отправляем фото в чат... ⏳");
      imageUrl = await uploadStorageFile(file, "chat", 800);
    }

    const res = await client.from("order_messages").insert(new Array({
      order_id: activeChatOrderId,
      sender_id: currentUser.id,
      sender_name: currentSenderName,
      sender_avatar: currentSenderAvatar,
      is_admin: isAdmin,
      message: text,
      image_url: imageUrl,
      is_read: false
    }));

    if (res.error) {
      showToast("Ошибка отправки: " + res.error.message, true);
    } else {
      loadOrderMessages(true);
      if (isAdmin) {
        const ordRes = await client.from("orders").select("user_id").eq("id", activeChatOrderId).maybeSingle();
        if (ordRes.data && ordRes.data.user_id) {
          sendWebPushToUser(
            ordRes.data.user_id,
            "Новое сообщение по заказу №" + activeChatOrderId + " 💬",
            text ? text : "Продавец отправил фото в чат"
          );
        }
      }
      updateSingleChatBadge(activeChatOrderId);
            if (isAdmin) {
        const ordRes = await client.from("orders").select("user_id").eq("id", activeChatOrderId).maybeSingle();
        if (ordRes.data && ordRes.data.user_id) {
          notifyBuyerInTelegram(
            ordRes.data.user_id,
            "💬 Продавец ответил в чате по заказу №" + activeChatOrderId + ":\n" + (text || "🖼️ Отправлено фото")
          );
        }
      } else {
        const tgNotifyText = "💬 Новое сообщение по заказу №" + activeChatOrderId +
          "\n👤 От: " + currentSenderName +
          (text ? "\n✉️ Текст: " + text : "\n🖼️ Отправлено фото");

        const apiUrl = "https://api." + "telegram.org/bot" + TG_BOT_TOKEN + "/sendMessage";
        fetch(apiUrl, {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: TG_CHAT_ID, text: tgNotifyText })
        }).catch(function () {});
      }

    }
  } catch (err) {
    showToast("Ошибка отправки фото в чат", true);
  }
}


async function updateSingleChatBadge(orderId) {
  if (!currentUser) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("order_messages")
    .select("*", { count: "exact", head: true })
    .eq("order_id", orderId)
    .eq("is_read", false)
    .neq("sender_id", currentUser.id);

  const badge = document.getElementById("chat-badge-" + orderId);
  if (!badge) return;

  if (!res.error && res.count > 0) {
    badge.textContent = res.count;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}
async function sendWebPushToUser(targetUserId, title, messageText) {
  if (!targetUserId || !ONESIGNAL_APP_ID) return;

  try {
    await fetch("https://onesignal.com", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Key " + ONESIGNAL_REST_KEY
      },
      body: JSON.stringify({
        app_id: ONESIGNAL_APP_ID,
        include_aliases: { external_id: new Array(targetUserId) },
        target_channel: "push",
        headings: { ru: title, en: title },
        contents: { ru: messageText, en: messageText },
        url: window.location.origin + window.location.pathname
      })
    });
  } catch (e) {}
}
// === УВЕДОМЛЕНИЯ ПОКУПАТЕЛЯМ В TELEGRAM (ВТОРОЙ БОТ) ===
async function checkBuyerTgStatus() {
  const btn = document.getElementById("btn-connect-tg-notify");
  if (!btn || !currentUser) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("user_tg_links")
    .select("tg_chat_id")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (res.data && res.data.tg_chat_id) {
    btn.textContent = "✅ Уведомления в Telegram подключены";
    btn.style.borderColor = "#1f5133";
    btn.style.color = "#9ca3af";
  } else {
    btn.textContent = "🔔 Подключить уведомления в Telegram";
    btn.style.borderColor = "#22c55e";
    btn.style.color = "#4ade80";
  }
}

async function connectBuyerTelegram() {
  if (!currentUser) return;
  const startCode = "MCYT-" + currentUser.id.replace(/-/g, "").slice(0, 8).toUpperCase();
  const botUrl = "https://t." + "me/" + BUYER_BOT_USERNAME;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(startCode).catch(function () {});
  }

  alert(
    "Ваш код для привязки уведомлений: " + startCode + "\n\n" +
    "Он уже скопирован! Сейчас откроется бот в Telegram — просто вставьте и отправьте ему этот код (или /start " + startCode + ")."
  );

  window.open(botUrl, "_blank");

  const apiUrl = "https://api." + "telegram.org/bot" + BUYER_BOT_TOKEN + "/getUpdates";
  let attempts = 0;

  const pollTimer = setInterval(async function () {
    attempts += 1;
    if (attempts > 30) {
      clearInterval(pollTimer);
      return;
    }

    try {
      const r = await fetch(apiUrl);
      const data = await r.json();
      if (data.ok && Array.isArray(data.result)) {
        const match = data.result.reverse().find(function (upd) {
          return upd.message && upd.message.text && upd.message.text.toUpperCase().indexOf(startCode) !== -1;
        });

        if (match && match.message && match.message.chat) {
          clearInterval(pollTimer);
          const chatId = String(match.message.chat.id);
          const client = getSupabase();
          const upRes = await client.from("user_tg_links").upsert({
            user_id: currentUser.id,
            tg_chat_id: chatId
          });

          if (upRes.error) {
            showToast("Ошибка сохранения: " + upRes.error.message, true);
          } else {
            showToast("Уведомления в Telegram успешно подключены! ✦");
            checkBuyerTgStatus();
          }
        }
      }
    } catch (e) {}
  }, 3000);
}


async function notifyBuyerInTelegram(targetUserId, text) {
  if (!targetUserId) return;
  const client = getSupabase();
  if (!client) return;

  const res = await client
    .from("user_tg_links")
    .select("tg_chat_id")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (res.data && res.data.tg_chat_id) {
    const apiUrl = "https://api." + "telegram.org/bot" + BUYER_BOT_TOKEN + "/sendMessage";
    fetch(apiUrl, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: res.data.tg_chat_id,
        text: text
      })
    }).catch(function () {});
  }
}