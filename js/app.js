const VIEWS = ["catalogo", "pedidos", "clientes", "cobros", "prendas", "cuenta"];

// ── Carrito ──────────────────────────────────────────────────────────────────

let carrito = [];
let creditoDisponible = 0; // crédito de la vendedora, refrescado al abrir el carrito

function addToCarrito(id) {
  const producto = catalogo.find((p) => p.id === id);
  if (!producto || carrito.some((p) => p.id === id)) return false;
  carrito.push(producto);
  updateCartBadge();
  return true;
}

function clearCarrito() {
  carrito = [];
  updateCartBadge();
}

function totalCarrito() {
  return carrito.reduce((sum, p) => sum + p.precioVendedora, 0);
}

async function confirmarPedido(dirId = null, creditoAplicado = 0) {
  if (!carrito.length || !VENDEDORA_ID) throw new Error('Carrito vacío o sesión inválida');

  const dir = dirId ? direcciones.find(d => d.id === dirId) : null;
  const pedidoInsert = {
    vendedora_id: VENDEDORA_ID,
    estado: 'En proceso',
    ...(dir && { direccion_entrega_id: dir.id, direccion_entrega_texto: formatDireccion(dir) }),
    ...(creditoAplicado > 0 && { credito_aplicado: creditoAplicado }),
  };

  const { data: pedido, error: errPedido } = await db
    .from('pedidos')
    .insert([pedidoInsert])
    .select()
    .single();

  if (errPedido) throw new Error(errPedido.message);

  const detalles = carrito.map(p => ({
    pedido_id: pedido.id,
    prenda_id: p.id,
    nombre:    p.nombre,
    marca:     p.marca,
    emoji:     p.emoji,
    precio:    p.precioVendedora,
  }));

  const { error: errDetalles } = await db
    .from('detalle_pedidos')
    .insert(detalles);

  if (errDetalles) throw new Error(errDetalles.message);

  const prendaIds = carrito.map((p) => p.id).filter(Boolean);
  if (prendaIds.length) {
    await db.from('prendas').update({ disponible: false }).in('id', prendaIds);
  }

  return pedido;
}

function updateCartBadge() {
  const btn = document.getElementById("cartBtn");
  const badge = document.getElementById("cartBadge");
  if (!btn) return;
  btn.hidden = carrito.length === 0;
  badge.textContent = carrito.length;
}

function buildCartWhatsappUrl() {
  const nombreVendedora = perfil ? perfil.nombre : '';
  const lines = carrito.map((p) =>
    `${p.emoji} *${p.numero || formatZtId(p.id)}* — ${p.nombre} | Talla ${p.tallaEtiqueta} | ${formatPeso(p.precioVendedora)}`
  );
  const msg =
    `Hola ZETINA! 👋 Soy *${nombreVendedora}* y quisiera hacer el siguiente pedido:\n\n` +
    lines.join("\n") +
    `\n\n💰 *Total a pagar: ${formatPeso(totalCarrito())}*\n\n¡Gracias! 🛍️`;
  return "https://wa.me/525579346962?text=" + encodeURIComponent(msg);
}

const REFRESH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>`;

const WA_PATH = "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function refreshCartSheet() {
  const body = document.getElementById("cartSheetBody");
  if (!body) return;

  if (carrito.length === 0) {
    body.innerHTML = `
      <div class="cart-head"><h3 class="cart-title">Mi Carrito</h3></div>
      <div class="cart-empty">
        <p class="cart-empty-icon">🛒</p>
        <p class="cart-empty-text">Tu carrito está vacío</p>
      </div>`;
    return;
  }

  const items = carrito.map((p) => `
    <div class="cart-item">
      <button class="cart-item-remove" data-id="${p.id}" aria-label="Eliminar ${p.nombre}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
      <div class="cart-item-thumb" style="background:${p.gradiente}">
        <span aria-hidden="true">${p.emoji}</span>
      </div>
      <div class="cart-item-info">
        <p class="cart-item-name">${p.nombre}</p>
        <p class="cart-item-meta">${p.marca} · Talla ${p.tallaEtiqueta}</p>
        <p class="prenda-id">ID: ${p.numero || formatZtId(p.id)}</p>
        <p class="cart-item-price">${formatPeso(p.precioVendedora)}</p>
      </div>
    </div>`).join("");

  body.innerHTML = `
    <div class="cart-head">
      <h3 class="cart-title">Mi Carrito</h3>
      <button class="cart-clear-btn" id="cartClearBtn">Vaciar todo</button>
    </div>
    <div class="cart-items">${items}</div>
    <div class="cart-total">
      <span class="cart-total-label">Total a pagar a ZETINA</span>
      <span class="cart-total-value">${formatPeso(totalCarrito())}</span>
    </div>
    ${creditoDisponible > 0 ? `
    <div class="cart-credito-wrap">
      <p class="cart-credito-info">Tienes <strong>${formatPeso(creditoDisponible)}</strong> de crédito disponible</p>
      <label class="cart-credito-check">
        <input type="checkbox" id="cartAplicarCredito">
        <span>Aplicar crédito a este pedido</span>
      </label>
      <p class="cart-credito-total" id="cartCreditoTotal" hidden>Total con crédito aplicado: <strong>${formatPeso(totalCarrito() - Math.min(creditoDisponible, totalCarrito()))}</strong></p>
    </div>` : ''}
    ${direcciones.length > 0 ? `
    <div class="cart-direccion-wrap">
      <p class="cart-direccion-label">📦 Dirección de entrega</p>
      <select class="cart-direccion-select" id="cartDirSelect">
        <option value="">Sin dirección especificada</option>
        ${direcciones.map(d => `<option value="${d.id}" ${d.predeterminada ? 'selected' : ''}>${d.alias} — ${d.colonia}, ${d.municipio}</option>`).join('')}
      </select>
    </div>` : ''}
    <button class="btn-confirmar-pedido" id="btnConfirmarPedido">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
      Confirmar pedido
    </button>
    <p class="cart-error" id="cartError" hidden></p>`;
}

async function openCartSheet() {
  creditoDisponible = 0;
  if (VENDEDORA_ID) {
    const { data } = await db.from('vendedoras').select('credito').eq('id', VENDEDORA_ID).maybeSingle();
    creditoDisponible = (data && data.credito) || 0;
  }
  refreshCartSheet();
  document.getElementById("cartOverlay").classList.add("open");
}

function closeCartSheet() {
  document.getElementById("cartOverlay").classList.remove("open");
}

function createCartSheet() {
  if (document.getElementById("cartOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "cartOverlay";
  overlay.className = "cart-overlay";
  overlay.innerHTML = `
    <div class="cart-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="cart-body" id="cartSheetBody"></div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeCartSheet();
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", closeCartSheet);

  overlay.querySelector("#cartSheetBody").addEventListener("click", async (e) => {
    // Toggle del crédito: mostrar/ocultar el total con crédito aplicado
    if (e.target.closest("#cartAplicarCredito")) {
      const chk = document.getElementById("cartAplicarCredito");
      const totalLine = document.getElementById("cartCreditoTotal");
      if (totalLine) totalLine.hidden = !chk.checked;
      return;
    }
    if (e.target.closest("#btnConfirmarPedido")) {
      const btn = document.getElementById("btnConfirmarPedido");
      const errEl = document.getElementById("cartError");
      if (errEl) errEl.hidden = true;
      const waUrl = buildCartWhatsappUrl();
      const dirId = document.getElementById('cartDirSelect')?.value || null;
      const aplicarChk = document.getElementById("cartAplicarCredito");
      const creditoAplicado = (aplicarChk && aplicarChk.checked)
        ? Math.min(creditoDisponible, totalCarrito())
        : 0;
      btn.disabled = true;
      btn.textContent = "Guardando pedido…";
      try {
        await confirmarPedido(dirId, creditoAplicado);
        clearCarrito();
        closeCartSheet();
        Promise.all([loadPedidos(), loadCatalogo()]).then(() => {
          renderPedidos();
          renderCatalog();
        });
        window.location.href = waUrl;
      } catch (err) {
        btn.disabled = false;
        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg> Confirmar pedido`;
        if (errEl) {
          errEl.textContent = "No se pudo guardar el pedido. Verifica tu conexión e intenta de nuevo.";
          errEl.hidden = false;
        }
      }
      return;
    }
    if (e.target.closest("#cartClearBtn")) {
      clearCarrito();
      closeCartSheet();
      return;
    }
    const removeBtn = e.target.closest(".cart-item-remove");
    if (removeBtn) {
      const id = removeBtn.dataset.id;
      carrito = carrito.filter((p) => p.id !== id);
      updateCartBadge();
      refreshCartSheet();
    }
  });
}

// ── Auth / Sesión ────────────────────────────────────────────────────────────

const SESSION_KEY = 'zetina_session';

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveSession(v) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ id: v.id, nombre: v.nombre }));
  localStorage.setItem('zetina_vendedora_id', v.id);
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('zetina_vendedora_id');
}

async function hashPassword(password) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function showLoginScreen() {
  document.getElementById('loginScreen').classList.remove('login-hidden');
}

function hideLoginScreen() {
  document.getElementById('loginScreen').classList.add('login-hidden');
}

function initLoginForm() {
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email    = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    const errorEl  = document.getElementById('loginError');
    const btn      = document.getElementById('loginBtn');

    errorEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Verificando…';

    try {
      const { data, error } = await db
        .from('vendedoras')
        .select('id, nombre, email, password_hash, password_temporal, credito, foto_url')
        .eq('email', email)
        .single();

      if (error || !data || !data.password_hash) {
        throw new Error('Email o contraseña incorrectos');
      }

      const hash = await hashPassword(password);
      if (hash !== data.password_hash) {
        throw new Error('Email o contraseña incorrectos');
      }

      hideLoginScreen();
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';

      if (data.password_temporal) {
        showChangePasswordScreen({ id: data.id, nombre: data.nombre, credito: data.credito || 0, foto_url: data.foto_url });
        return;
      }

      saveSession(data);
      VENDEDORA_ID = data.id;
      perfil = { nombre: data.nombre, credito: data.credito || 0, foto: data.foto_url || null };
      await initApp();
    } catch (err) {
      errorEl.textContent = err.message;
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';
    }
  });
}

function showChangePasswordScreen(userData) {
  const screen = document.getElementById('changePasswordScreen');
  screen.classList.remove('login-hidden');
  document.getElementById('newPassword').value     = '';
  document.getElementById('confirmPassword').value = '';
  document.getElementById('changePasswordError').textContent = '';

  document.getElementById('changePasswordForm').onsubmit = async (e) => {
    e.preventDefault();
    const newPass     = document.getElementById('newPassword').value;
    const confirmPass = document.getElementById('confirmPassword').value;
    const errEl = document.getElementById('changePasswordError');
    const btn   = document.getElementById('changePasswordBtn');

    errEl.textContent = '';

    if (newPass.length < 6) {
      errEl.textContent = 'La contraseña debe tener al menos 6 caracteres';
      return;
    }
    if (newPass !== confirmPass) {
      errEl.textContent = 'Las contraseñas no coinciden';
      return;
    }

    btn.disabled    = true;
    btn.textContent = 'Guardando…';

    try {
      const hash = await hashPassword(newPass);
      const { error } = await db.from('vendedoras')
        .update({ password_hash: hash, password_temporal: false })
        .eq('id', userData.id);

      if (error) throw new Error('Error al guardar. Intenta de nuevo.');

      screen.classList.add('login-hidden');
      saveSession(userData);
      VENDEDORA_ID = userData.id;
      perfil = { nombre: userData.nombre, credito: userData.credito || 0, foto: userData.foto_url || null };
      await initApp();
    } catch (err) {
      errEl.textContent = err.message;
      btn.disabled    = false;
      btn.textContent = 'Guardar contraseña';
    }
  };
}

// ── Catálogo desde Supabase ──────────────────────────────────────────────────

let catalogo = [];
let catalogFiltros = { categorias: new Set(), tallas: new Set(), marcas: new Set(), precio: null };
let modoClientaActivo        = false;
let modoClientaPrendasActivo = false;
let verVendidasActivo        = false;

// URL base del bucket público de fotos en Supabase Storage
const FOTOS_URL = `${SUPABASE_URL}/storage/v1/object/public/prenda-fotos`;

// Construye la URL pública correcta sin importar cómo esté guardada en la BD
function fotoPublicUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith('data:')) return raw;   // base64 de la galería de la vendedora
  if (raw.startsWith('http')) return raw;    // ya es URL completa de Supabase Storage
  return `${FOTOS_URL}/${raw}`;             // path relativo → URL pública completa
}

// Convierte cualquier URL de Supabase Storage al endpoint de transformación de imagen
function toTransformUrl(url, width, quality = 80, resize = 'contain') {
  if (!url || url.startsWith('data:')) return url;
  const m = url.match(/^(https?:\/\/[^/]+\/storage\/v1\/)(?:object\/public|render\/image\/public)\/(.+?)(\?.*)?$/);
  if (!m) return url;
  return `${m[1]}render/image/public/${m[2]}?width=${width}&quality=${quality}&resize=${resize}`;
}

async function loadCatalogo() {
  // No filtramos por 'baja' porque: a) cuando se da de baja también se pone disponible=false,
  // y b) la columna puede no existir si el schema-admin.sql no se ejecutó todavía.
  const { data, error } = await db
    .from('prendas')
    .select('id, numero, nombre, marca, categoria, emoji, gradiente, talla_etiqueta, talla_real, precio_min, precio_vendedora, precio_max, descripcion, medida_1_nombre, medida_1_valor, medida_2_nombre, medida_2_valor, medida_3_nombre, medida_3_valor, fotos_prendas(url, orden)')
    .eq('disponible', true)
    .order('created_at', { ascending: false });

  if (error) { console.error('loadCatalogo:', error.message); return; }

  catalogo = (data || []).map((p) => {
    const fotos = (p.fotos_prendas || [])
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
      .map(f => fotoPublicUrl(f.url)).filter(Boolean);
    return {
      id:            p.id,
      numero:        p.numero    || null,
      nombre:        p.nombre,
      marca:         p.marca     || '',
      categoria:     p.categoria || '',
      emoji:         p.emoji     || '👚',
      tallaEtiqueta: p.talla_etiqueta || '',
      tallaReal:     p.talla_real     || '',
      precioMin:       p.precio_min       || 0,
      precioVendedora: p.precio_vendedora || 0,
      precioMax:       p.precio_max       || 0,
      gradiente:     p.gradiente || 'linear-gradient(150deg, #130016 0%, #855AA2 100%)',
      descripcion:    p.descripcion || '',
      medida1Nombre:  p.medida_1_nombre || null,
      medida1Valor:   p.medida_1_valor  != null ? +p.medida_1_valor  : null,
      medida2Nombre:  p.medida_2_nombre || null,
      medida2Valor:   p.medida_2_valor  != null ? +p.medida_2_valor  : null,
      medida3Nombre:  p.medida_3_nombre || null,
      medida3Valor:   p.medida_3_valor  != null ? +p.medida_3_valor  : null,
      fotos,
      foto:           fotos[0] || null,
    };
  });
}

// ── Datos de pedidos (compras de la vendedora a ZETINA) ─────────────────────

let pedidosDB = [];

async function loadPedidos() {
  if (!VENDEDORA_ID) return;
  const { data, error } = await db
    .from('pedidos')
    .select(`id, estado, created_at,
             detalle_pedidos ( id, nombre, marca, emoji, precio )`)
    .eq('vendedora_id', VENDEDORA_ID)
    .order('created_at', { ascending: false });

  if (error) { console.error('loadPedidos:', error.message); return; }

  const count = (data || []).length;
  pedidosDB = (data || []).map((p, idx) => {
    const detalles = p.detalle_pedidos || [];
    return {
      id:     p.id,
      numero: String(count - idx).padStart(3, '0'),
      fecha:  p.created_at.split('T')[0],
      estado: p.estado,
      total:  detalles.reduce((sum, d) => sum + (d.precio || 0), 0),
      prendas: detalles.map(d => ({
        id:     d.id,
        nombre: d.nombre || 'Prenda',
        marca:  d.marca  || '',
        emoji:  d.emoji  || '👚',
        precio: d.precio,
      })),
    };
  });
}

// ── Inventario de la vendedora ───────────────────────────────────────────────

let inventario   = [];
let devoluciones = []; // prenda_ids con estado "Pendiente"
let prestamos    = []; // préstamos activos { id, prenda_id, clienta_id }
let direcciones  = []; // direcciones de envío de la visionaria

async function loadInventario() {
  if (!VENDEDORA_ID) return;
  const { data, error } = await db
    .from('inventario_vendedoras')
    .select('id, prenda_id, pedido_id, fecha_entrega, estado, prendas(*, fotos_prendas(*))')
    .eq('vendedora_id', VENDEDORA_ID)
    .in('estado', verVendidasActivo ? ['vendido'] : ['activo', 'prestado'])
    .order('created_at', { ascending: false });
  if (error) { console.error('loadInventario:', error); return; }

  inventario = (data || []).map(inv => {
    const p = inv.prendas || {};
    const fotos = (p.fotos_prendas || [])
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
      .map(f => ({ id: f.id, url: fotoPublicUrl(f.url) })).filter(f => f.url);
    return {
      id: inv.prenda_id,
      invId: inv.id,
      numero: p.numero || null,
      nombre: p.nombre || '',
      marca: p.marca || '',
      emoji: p.emoji || '👚',
      tallaEtiqueta: p.talla_etiqueta || '',
      tallaReal: p.talla_real || '',
      precioMin:       p.precio_min       || 0,
      precioVendedora: p.precio_vendedora || 0,
      precioMax:       p.precio_max       || 0,
      gradiente:     p.gradiente || 'linear-gradient(150deg, #130016 0%, #855AA2 100%)',
      descripcion:   p.descripcion || '',
      medida1Nombre: p.medida_1_nombre || null,
      medida1Valor:  p.medida_1_valor  != null ? +p.medida_1_valor  : null,
      medida2Nombre: p.medida_2_nombre || null,
      medida2Valor:  p.medida_2_valor  != null ? +p.medida_2_valor  : null,
      medida3Nombre: p.medida_3_nombre || null,
      medida3Valor:  p.medida_3_valor  != null ? +p.medida_3_valor  : null,
      fotos,
      fechaEntrega:  inv.fecha_entrega,
      estado:        inv.estado || 'activo',
    };
  });
}

async function loadPrestamos() {
  if (!VENDEDORA_ID) return;
  const { data } = await db
    .from('prestamos')
    .select('id, prenda_id, clienta_id')
    .eq('vendedora_id', VENDEDORA_ID)
    .eq('estado', 'activo');
  prestamos = data || [];
}

// Tasa de conversión de préstamos: cerrados (devueltos) vs. los que terminaron en venta
let prestamosConversion = { cerrados: 0, conVenta: 0 };

async function loadPrestamosConversion() {
  if (!VENDEDORA_ID) return;
  const [devueltos, ventas] = await Promise.all([
    db.from('prestamos').select('prenda_id').eq('vendedora_id', VENDEDORA_ID).eq('estado', 'devuelto'),
    db.from('ventas').select('prenda_id').eq('vendedora_id', VENDEDORA_ID),
  ]);
  const devList  = devueltos.data || [];
  const ventaIds = new Set((ventas.data || []).map(v => v.prenda_id).filter(Boolean));
  prestamosConversion = {
    cerrados: devList.length,
    conVenta: devList.filter(p => ventaIds.has(p.prenda_id)).length,
  };
}

async function loadDevoluciones() {
  if (!VENDEDORA_ID) return;
  const { data } = await db
    .from('devoluciones')
    .select('prenda_id')
    .eq('vendedora_id', VENDEDORA_ID)
    .eq('estado', 'Pendiente');
  devoluciones = (data || []).map(d => d.prenda_id);
}

async function loadDirecciones() {
  if (!VENDEDORA_ID) return;
  const { data } = await db
    .from('direcciones_vendedoras')
    .select('*')
    .eq('vendedora_id', VENDEDORA_ID)
    .order('predeterminada', { ascending: false });
  direcciones = data || [];
}

// ── Medidas de clientas ──────────────────────────────────────────────────────

const _MEDIDA_DB = { Cintura: 'medida_cintura', Busto: 'medida_busto', Cadera: 'medida_cadera' };
const _MEDIDA_LOCAL = { Cintura: 'medidaCintura', Busto: 'medidaBusto', Cadera: 'medidaCadera' };

async function actualizarMedidasClienta(clienteId, prenda) {
  const c = clientes.find(cl => cl.id === clienteId);
  if (!c) return;
  const updates = {};
  const pares = [
    { nombre: prenda.medida1Nombre, valor: prenda.medida1Valor },
    { nombre: prenda.medida2Nombre, valor: prenda.medida2Valor },
  ];
  for (const { nombre, valor } of pares) {
    if (!nombre || valor == null) continue;
    const dbField    = _MEDIDA_DB[nombre];
    const localField = _MEDIDA_LOCAL[nombre];
    if (!dbField) continue;
    updates[dbField] = valor;
    c[localField]    = valor;
  }
  if (!Object.keys(updates).length) return;
  updates.medida_actualizada_en = new Date().toISOString();
  await db.from('clientes').update(updates).eq('id', clienteId).then(({ error }) => {
    if (error) console.warn('[medidas clienta] error:', error.message);
  });
}

// ── Medidas aprendidas de compras (tabla medidas_clienta) ──────────────────
// Cada venta confirma las medidas de la prenda: confirmaciones + 1 y valor = promedio ponderado.
function _medidasDePrenda(p) {
  return [
    { nombre: p.medida1Nombre, valor: p.medida1Valor },
    { nombre: p.medida2Nombre, valor: p.medida2Valor },
    { nombre: p.medida3Nombre, valor: p.medida3Valor },
  ].filter(m => m.nombre && m.valor != null);
}

async function registrarMedidasAprendidas(clientaId, prenda) {
  const medidas = _medidasDePrenda(prenda || {});
  if (!clientaId || !medidas.length) return;
  try {
    const { data: previas, error } = await db.from('medidas_clienta')
      .select('medida_nombre, medida_valor, confirmaciones')
      .eq('clienta_id', clientaId)
      .in('medida_nombre', medidas.map(m => m.nombre));
    if (error) throw error;
    const porNombre = new Map((previas || []).map(r => [r.medida_nombre, r]));
    const ahora = new Date().toISOString();
    const filas = medidas.map(m => {
      const prev  = porNombre.get(m.nombre);
      const conf  = (prev ? +prev.confirmaciones || 0 : 0) + 1;
      const valor = prev ? ((+prev.medida_valor || 0) * (conf - 1) + m.valor) / conf : m.valor;
      return { clienta_id: clientaId, medida_nombre: m.nombre, medida_valor: Math.round(valor * 10) / 10, confirmaciones: conf, updated_at: ahora };
    });
    const { error: ue } = await db.from('medidas_clienta').upsert(filas, { onConflict: 'clienta_id,medida_nombre' });
    if (ue) throw ue;
  } catch (err) {
    console.warn('[medidas aprendidas] error:', err?.message || err);
  }
}

async function marcarVendida(prendaId) {
  await db.from('prendas').update({ disponible: false }).eq('id', prendaId);
}

const MSG_INVENTARIO_NO_ACTUALIZADO = 'La venta se registró pero no se pudo actualizar tu inventario';

// Pasa a 'vendido' todas las filas activas/prestadas de la prenda para esta vendedora
// (no depende de un invId en memoria; cubre filas duplicadas). Devuelve true si modificó al menos una fila.
async function marcarInventarioVendido(prendaId, origen) {
  const { data, error } = await db.from('inventario_vendedoras')
    .update({ estado: 'vendido' })
    .eq('prenda_id', prendaId)
    .eq('vendedora_id', VENDEDORA_ID)
    .in('estado', ['activo', 'prestado'])
    .select('id');
  const ok = !error && !!data?.length;
  if (!ok) {
    console.error(`[${origen}] la venta se registró pero falló el update de inventario_vendedoras:`,
      '| message:', error?.message || 'ninguna fila actualizada',
      '| code:', error?.code ?? null,
      '| details:', error?.details ?? null,
      '| prendaId:', prendaId);
  }
  return ok;
}

// ¿Hay una venta de esta vendedora y prenda en el ciclo actual? Es decir, creada después de
// la fila de inventario más reciente de esa prenda. Ventas de ciclos anteriores (la prenda
// regresó a ZETINA y se volvió a pedir) no cuentan. Si la consulta falla, no bloquea.
async function ventaEnCicloActual(prendaId) {
  try {
    const { data: filas, error: fe } = await db.from('inventario_vendedoras')
      .select('created_at')
      .eq('prenda_id', prendaId)
      .eq('vendedora_id', VENDEDORA_ID)
      .order('created_at', { ascending: false })
      .limit(1);
    if (fe) throw fe;
    let q = db.from('ventas')
      .select('id', { count: 'exact', head: true })
      .eq('prenda_id', prendaId)
      .eq('vendedora_id', VENDEDORA_ID);
    if (filas?.[0]?.created_at) q = q.gt('created_at', filas[0].created_at);
    const { count, error } = await q;
    if (error) throw error;
    return (count || 0) > 0;
  } catch (err) {
    console.warn('[venta ciclo actual] no se pudo verificar:', err?.message || err);
    return false;
  }
}

async function insertPrenda(prenda) {
  const { data } = await db.from('prendas').insert([{
    vendedora_id: VENDEDORA_ID,
    nombre: prenda.nombre,
    marca: prenda.marca,
    emoji: prenda.emoji,
    talla_etiqueta: prenda.tallaEtiqueta,
    talla_real: prenda.tallaReal,
    precio_costo: prenda.precioVendedora,  // precio al que la visionaria compra la prenda
    precio_min: prenda.precioMin,
    precio_max: prenda.precioMax,
    gradiente: prenda.gradiente,
  }]).select().single();
  return data;
}

const ESTADO_CONFIG = {
  "En proceso": { bg: "#855AA2", color: "#ffffff" },
  "Pagado":     { bg: "#FF9500", color: "#ffffff" },
  "En camino":  { bg: "#CCB8DD", color: "#130016" },
  "Entregado":  { bg: "#DEFF00", color: "#130016" },
};

const MESES_ES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];

function formatFecha(iso) {
  const [y, m, d] = iso.split("-");
  return `${parseInt(d)} ${MESES_ES[parseInt(m) - 1]}. ${y}`;
}

// ── Utilidades ──────────────────────────────────────────────────────────────

function showToast(msg, duration = 2800) {
  document.querySelector(".zt-toast")?.remove();
  const t = document.createElement("div");
  t.className = "zt-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("zt-toast--visible"));
  setTimeout(() => {
    t.classList.remove("zt-toast--visible");
    t.addEventListener("transitionend", () => t.remove(), { once: true });
  }, duration);
}

function formatPeso(n) {
  return "$" + n.toLocaleString("es-MX");
}

function formatZtId(id) {
  const s = String(id);
  return s.includes('-') ? 'ZT-' + s.slice(0, 8).toUpperCase() : 'ZT-' + s.padStart(3, '0');
}

function buildWhatsappUrl(p) {
  const ganMin = p.precioMin - p.precioVendedora;
  const ganMax = p.precioMax - p.precioVendedora;
  const texto =
    `✨ *${p.nombre}*\n` +
    `👗 Marca: ${p.marca}  |  Talla etiqueta: ${p.tallaEtiqueta}  |  Talla real: ${p.tallaReal}\n` +
    `💰 Precio: ${formatPeso(p.precioMin)} – ${formatPeso(p.precioMax)}\n\n` +
    `¡Escríbeme para apartar tu pieza! 🛍️`;
  return "https://wa.me/?text=" + encodeURIComponent(texto);
}

// ── Galería de fotos ────────────────────────────────────────────────────────

const gallery = {
  overlay: null, img: null, titleEl: null, dotsEl: null, waBtn: null, dlBtn: null,
  fotos: [], current: 0, touchStartX: 0, prenda: null,

  init() {
    const el = document.createElement('div');
    el.className = 'gallery-overlay';
    el.innerHTML = `
      <div class="gallery-header">
        <div class="gallery-title" id="galleryTitle"></div>
        <button class="gallery-close" id="galleryClose" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="gallery-stage" id="galleryStage">
        <img class="gallery-img" id="galleryImg" src="" alt="">
      </div>
      <div class="gallery-footer">
        <div class="gallery-dots" id="galleryDots"></div>
        <div class="gallery-actions">
          <a class="gallery-btn gallery-btn--wa" id="galleryWa" href="#" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
            Compartir
          </a>
          <button class="gallery-btn gallery-btn--dl" id="galleryDl">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Descargar
          </button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
    this.img     = document.getElementById('galleryImg');
    this.titleEl = document.getElementById('galleryTitle');
    this.dotsEl  = document.getElementById('galleryDots');
    this.waBtn   = document.getElementById('galleryWa');
    this.dlBtn   = document.getElementById('galleryDl');

    document.getElementById('galleryClose').addEventListener('click', () => this.close());
    this.dlBtn.addEventListener('click', () => this.download());

    const stage = document.getElementById('galleryStage');
    stage.addEventListener('touchstart', e => { this.touchStartX = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - this.touchStartX;
      if (Math.abs(dx) > 48) dx < 0 ? this.next() : this.prev();
    });
  },

  open(prendaId) {
    if (!this.overlay) this.init();
    const p = catalogo.find(x => String(x.id) === String(prendaId));
    if (!p) return;
    this.prenda  = p;
    this.fotos   = p.fotos && p.fotos.length ? p.fotos : (p.foto ? [p.foto] : []);
    if (!this.fotos.length) return;
    this.current = 0;
    this.titleEl.textContent = p.nombre;
    this.renderDots();
    this.showPhoto();
    this.overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  },

  close() {
    this.overlay.classList.remove('open');
    document.body.style.overflow = '';
  },

  next() { if (this.current < this.fotos.length - 1) { this.current++; this.showPhoto(); } },
  prev() { if (this.current > 0)                     { this.current--; this.showPhoto(); } },

  showPhoto() {
    const url = this.fotos[this.current];
    this.img.src = toTransformUrl(url, 800);
    this.img.alt = this.prenda.nombre;
    this.dotsEl.querySelectorAll('.gallery-dot').forEach((d, i) =>
      d.classList.toggle('active', i === this.current));
    this.waBtn.href = `https://wa.me/?text=${encodeURIComponent(this.prenda.nombre + ' - ' + this.prenda.marca + '\n' + url)}`;
    // Precargar imágenes adyacentes en segundo plano
    [this.current - 1, this.current + 1].forEach((i) => {
      if (i >= 0 && i < this.fotos.length) {
        const pre = new Image();
        pre.src = toTransformUrl(this.fotos[i], 800);
      }
    });
  },

  renderDots() {
    this.dotsEl.innerHTML = this.fotos.length > 1
      ? this.fotos.map((_, i) => `<span class="gallery-dot${i === 0 ? ' active' : ''}"></span>`).join('')
      : '';
  },

  async download() {
    const url = this.fotos[this.current];
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${this.prenda.nombre.replace(/\s+/g, '-')}-${this.current + 1}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch { window.open(url, '_blank'); }
  },
};

// ── Catálogo: helpers de filtros ─────────────────────────────────────────────

function filtrarCatalogo() {
  return catalogo.filter((p) => {
    if (catalogFiltros.categorias.size && !catalogFiltros.categorias.has(p.categoria)) return false;
    if (catalogFiltros.tallas.size && !catalogFiltros.tallas.has(p.tallaReal)) return false;
    if (catalogFiltros.marcas.size && !catalogFiltros.marcas.has(p.marca)) return false;
    if (catalogFiltros.precio) {
      const pm = p.precioMin;
      if (catalogFiltros.precio === 'lt500'     && pm >= 500)                   return false;
      if (catalogFiltros.precio === '500-1000'  && (pm < 500  || pm >= 1000))   return false;
      if (catalogFiltros.precio === '1000-2000' && (pm < 1000 || pm >= 2000))   return false;
      if (catalogFiltros.precio === 'gt2000'    && pm < 2000)                   return false;
    }
    return true;
  });
}

function buildCatalogCard(p) {
  const ganMin  = p.precioMin - p.precioVendedora;
  const ganMax  = p.precioMax - p.precioVendedora;
  const idLabel = p.numero || formatZtId(p.id);
  return `
    <article class="product-card" data-id="${p.id}">
      <div class="product-image${p.foto ? ' product-image--foto' : ''} product-image--clickable"
           data-gallery-id="${p.id}"
           ${!p.foto ? `style="background:${p.gradiente}"` : ''}>
        ${p.foto
          ? `<img class="product-img" src="${p.foto}" alt="${p.nombre}" loading="lazy">`
          : `<span class="product-emoji" aria-hidden="true">${p.emoji}</span>`}
      </div>
      <div class="product-info">
        <div class="product-meta">
          <span class="brand-chip">${p.marca}</span>
        </div>
        <h3 class="product-name">${p.nombre}</h3>
        <p class="prenda-id">ID: ${idLabel}</p>
        <div class="talla-row">
          <div class="talla-chip">
            <span class="talla-label">Talla etiqueta</span>
            <span class="talla-val">${p.tallaEtiqueta || '—'}</span>
          </div>
          <div class="talla-chip">
            <span class="talla-label">Talla real</span>
            <span class="talla-val">${p.tallaReal || '—'}</span>
          </div>
        </div>
        <div class="price-table">
          <div class="price-row">
            <span class="price-label">A ti te cuesta</span>
            <span class="price-val price-costo">${formatPeso(p.precioVendedora)}</span>
          </div>
          <div class="price-row">
            <span class="price-label">Lo puedes vender</span>
            <span class="price-val">${formatPeso(p.precioMin)} – ${formatPeso(p.precioMax)}</span>
          </div>
          <div class="price-row price-row--ganancia">
            <span class="price-label">Tu ganancia</span>
            <span class="price-val price-ganancia">+${formatPeso(ganMin)} – +${formatPeso(ganMax)}</span>
          </div>
        </div>
        <button class="btn-desc-catalogo" data-desc-id="${p.id}" type="button">Cómo vender</button>
        ${(p.medida1Valor || p.medida2Valor) ? `
        <button class="btn-matches-catalogo" data-matches-id="${p.id}" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" width="12" height="12"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          Ver matches
        </button>` : ''}
        <div class="card-actions">
          <a href="${buildWhatsappUrl(p)}"
             target="_blank" rel="noopener noreferrer"
             class="btn-whatsapp">
            <svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="${WA_PATH}"/>
            </svg>
            Compartir
          </a>
          <button class="btn-order" data-id="${p.id}">
            Agregar al carrito
          </button>
        </div>
      </div>
    </article>`;
}

function buildCatalogCards(items) {
  if (!items.length) return `<p class="catalog-empty-filtros">No se encontraron prendas</p>`;
  return items.map(buildCatalogCard).join('');
}

function buildCatalogCardClienteMode(p) {
  return `
    <article class="product-card product-card--clienta" data-id="${p.id}">
      <div class="product-image${p.foto ? ' product-image--foto' : ''} product-image--clickable product-image--clienta"
           data-gallery-id="${p.id}"
           ${!p.foto ? `style="background:${p.gradiente}"` : ''}>
        ${p.foto
          ? `<img class="product-img" src="${p.foto}" alt="${p.nombre}" loading="lazy">`
          : `<span class="product-emoji" aria-hidden="true">${p.emoji}</span>`}
      </div>
      <div class="product-info product-info--clienta">
        <div class="clienta-nombre-row">
          <h3 class="product-name product-name--clienta">${p.nombre}</h3>
          <button class="btn-ojito" aria-label="Mostrar precio" aria-pressed="false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <span class="talla-chip-clienta">Talla ${p.tallaReal || '—'}</span>
        <p class="clienta-precio" hidden>${formatPeso(p.precioMax)}</p>
      </div>
    </article>`;
}

function buildCatalogCardsClienteMode(items) {
  if (!items.length) return `<p class="catalog-empty-filtros">No se encontraron prendas</p>`;
  return items.map(buildCatalogCardClienteMode).join('');
}

function aplicarModoClientaUI(activo) {
  modoClientaActivo = activo;

  // Nav inferior y carrito
  document.querySelector('.bottom-nav').style.display   = activo ? 'none' : '';
  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.style.display = activo ? 'none' : '';

  // Toggle visual
  const btnToggle = document.getElementById('btnModoClienta');
  if (btnToggle) {
    btnToggle.setAttribute('aria-pressed', String(activo));
    btnToggle.classList.toggle('btn-modo-clienta--activo', activo);
  }

  // Filtrar y refresh: solo en modo visionaria
  const btnFiltrar = document.getElementById('btnFiltrar');
  const btnRefresh = document.getElementById('btnRefreshCatalogo');
  const filtrosPanel = document.getElementById('filtrosPanel');
  if (btnFiltrar)   btnFiltrar.hidden   = activo;
  if (btnRefresh)   btnRefresh.hidden   = activo;
  if (filtrosPanel) filtrosPanel.hidden = true;

  // Re-renderizar grid
  const grid = document.getElementById('catalogGrid');
  if (!grid) return;
  const items = filtrarCatalogo();
  grid.className = activo ? 'catalog-grid catalog-grid--clienta' : 'catalog-grid';
  grid.innerHTML = activo ? buildCatalogCardsClienteMode(items) : buildCatalogCards(items);
}

function actualizarUiFiltros(container, total) {
  const n = catalogFiltros.categorias.size + catalogFiltros.tallas.size + catalogFiltros.marcas.size + (catalogFiltros.precio ? 1 : 0);
  const btn = container.querySelector("#btnFiltrar");
  if (btn) {
    btn.classList.toggle("btn-filtrar--active", n > 0);
    btn.querySelector(".btn-filtrar-label").textContent = n > 0 ? `Filtrar · ${n}` : "Filtrar";
  }
  container.querySelector("#filtrosLimpiar")?.classList.toggle("filtros-limpiar-btn--hidden", n === 0);
  container.querySelector("#catalogGrid").innerHTML = buildCatalogCards(filtrarCatalogo());
  const sub = container.querySelector("#catalogSubtitle");
  if (sub) {
    const shown = filtrarCatalogo().length;
    sub.textContent = shown === total
      ? `${total} prenda${total !== 1 ? 's' : ''} disponible${total !== 1 ? 's' : ''}`
      : `${shown} de ${total} prenda${total !== 1 ? 's' : ''}`;
  }
}

// ── Render: Catálogo ────────────────────────────────────────────────────────

function renderCatalog() {
  const container = document.querySelector("#catalogo .view-content");
  catalogFiltros = { categorias: new Set(), tallas: new Set(), marcas: new Set(), precio: null };

  if (!catalogo.length) {
    container.innerHTML = `
      <div class="catalog-header">
        <div class="catalog-header-row">
          <h2 class="catalog-title">Catálogo</h2>
          <button class="btn-refresh" id="btnRefreshCatalogo" aria-label="Actualizar catálogo">${REFRESH_SVG}</button>
        </div>
        <div class="catalog-header-row2">
          <p class="catalog-subtitle">0 prendas disponibles</p>
        </div>
      </div>
      <div class="catalog-empty">
        <p class="catalog-empty-icon">👗</p>
        <p class="catalog-empty-text">El catálogo está vacío.<br>Pronto habrá prendas disponibles.</p>
      </div>`;
    attachRefreshBtn('btnRefreshCatalogo', loadCatalogo, renderCatalog);
    return;
  }

  const cats   = [...new Set(catalogo.map(p => p.categoria).filter(Boolean))].sort();
  const tallas = [...new Set(catalogo.map(p => p.tallaReal).filter(Boolean))].sort();
  const marcas = [...new Set(catalogo.map(p => p.marca).filter(Boolean))].sort();
  const precioOpts = [
    { label: 'Menos de $500',  valor: 'lt500' },
    { label: '$500–$1,000',    valor: '500-1000' },
    { label: '$1,000–$2,000',  valor: '1000-2000' },
    { label: 'Más de $2,000',  valor: 'gt2000' },
  ];

  const seccion = (label, chips) => chips.length ? `
    <div class="filtros-seccion">
      <p class="filtros-seccion-label">${label}</p>
      <div class="filtros-chips-row">${chips}</div>
    </div>` : '';

  const total = catalogo.length;
  container.innerHTML = `
    <div class="catalog-header">
      <div class="catalog-header-row">
        <h2 class="catalog-title">Catálogo</h2>
        <div class="header-actions">
          <button class="btn-refresh" id="btnRefreshCatalogo" aria-label="Actualizar catálogo"${modoClientaActivo ? ' hidden' : ''}>${REFRESH_SVG}</button>
          <button class="btn-filtrar" id="btnFiltrar" aria-expanded="false"${modoClientaActivo ? ' hidden' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
            </svg>
            <span class="btn-filtrar-label">Filtrar</span>
          </button>
        </div>
      </div>
      <div class="catalog-header-row2">
        <p class="catalog-subtitle" id="catalogSubtitle">${total} prenda${total !== 1 ? 's' : ''} disponible${total !== 1 ? 's' : ''}</p>
        <button class="btn-modo-clienta${modoClientaActivo ? ' btn-modo-clienta--activo' : ''}" id="btnModoClienta" aria-pressed="${modoClientaActivo}">
          <span class="modo-clienta-track"><span class="modo-clienta-thumb"></span></span>
          <span class="modo-clienta-label">Modo Clienta</span>
        </button>
      </div>
    </div>
    <div class="filtros-panel" id="filtrosPanel" hidden>
      <div class="filtros-panel-top">
        <button class="filtros-limpiar-btn filtros-limpiar-btn--hidden" id="filtrosLimpiar">Limpiar todos</button>
      </div>
      ${seccion('Categoría', cats.map(c => `<button class="filtro-chip" data-tipo="categoria" data-valor="${c}">${c}</button>`).join(''))}
      ${seccion('Talla', tallas.map(t => `<button class="filtro-chip" data-tipo="talla" data-valor="${t}">${t}</button>`).join(''))}
      ${seccion('Marca', marcas.map(m => `<button class="filtro-chip" data-tipo="marca" data-valor="${m}">${m}</button>`).join(''))}
      ${seccion('Precio', precioOpts.map(o => `<button class="filtro-chip" data-tipo="precio" data-valor="${o.valor}">${o.label}</button>`).join(''))}
    </div>
    <div class="catalog-grid${modoClientaActivo ? ' catalog-grid--clienta' : ''}" id="catalogGrid">${modoClientaActivo ? buildCatalogCardsClienteMode(catalogo) : buildCatalogCards(catalogo)}</div>`;

  attachRefreshBtn('btnRefreshCatalogo', loadCatalogo, renderCatalog);

  container.querySelector('#btnModoClienta').addEventListener('click', () => {
    aplicarModoClientaUI(!modoClientaActivo);
  });

  container.querySelector("#btnFiltrar").addEventListener("click", () => {
    const panel = container.querySelector("#filtrosPanel");
    const btn   = container.querySelector("#btnFiltrar");
    panel.hidden = !panel.hidden;
    btn.setAttribute("aria-expanded", String(!panel.hidden));
  });

  container.querySelector("#filtrosPanel").addEventListener("click", (e) => {
    if (e.target.closest("#filtrosLimpiar")) {
      catalogFiltros = { categorias: new Set(), tallas: new Set(), marcas: new Set(), precio: null };
      container.querySelectorAll(".filtro-chip.active").forEach(c => c.classList.remove("active"));
      actualizarUiFiltros(container, total);
      return;
    }
    const chip = e.target.closest(".filtro-chip");
    if (!chip) return;
    const tipo  = chip.dataset.tipo;
    const valor = chip.dataset.valor;
    if (tipo === "categoria") {
      catalogFiltros.categorias.has(valor) ? catalogFiltros.categorias.delete(valor) : catalogFiltros.categorias.add(valor);
      chip.classList.toggle("active");
    } else if (tipo === "talla") {
      catalogFiltros.tallas.has(valor) ? catalogFiltros.tallas.delete(valor) : catalogFiltros.tallas.add(valor);
      chip.classList.toggle("active");
    } else if (tipo === "marca") {
      catalogFiltros.marcas.has(valor) ? catalogFiltros.marcas.delete(valor) : catalogFiltros.marcas.add(valor);
      chip.classList.toggle("active");
    } else if (tipo === "precio") {
      if (catalogFiltros.precio === valor) {
        catalogFiltros.precio = null;
        chip.classList.remove("active");
      } else {
        container.querySelectorAll('[data-tipo="precio"]').forEach(c => c.classList.remove("active"));
        catalogFiltros.precio = valor;
        chip.classList.add("active");
      }
    }
    actualizarUiFiltros(container, total);
  });

  container.querySelector("#catalogGrid").addEventListener("click", (e) => {
    // Ojito: toggle precio por card en Modo Clienta
    const ojitoBtn = e.target.closest(".btn-ojito");
    if (ojitoBtn) {
      const card     = ojitoBtn.closest(".product-card--clienta");
      const precioEl = card?.querySelector(".clienta-precio");
      if (precioEl) {
        const visible = !precioEl.hidden;
        precioEl.hidden = visible;
        ojitoBtn.setAttribute("aria-pressed", String(!visible));
        ojitoBtn.classList.toggle("btn-ojito--activo", !visible);
      }
      return;
    }

    // En Modo Clienta: solo la galería responde, nada más
    if (modoClientaActivo) {
      const imgDiv = e.target.closest("[data-gallery-id]");
      if (imgDiv) gallery.open(imgDiv.dataset.galleryId);
      return;
    }

    const descBtn = e.target.closest(".btn-desc-catalogo");
    if (descBtn) {
      const p = catalogo.find((x) => String(x.id) === descBtn.dataset.descId);
      if (p) openPrendaDetalle(p, false);
      return;
    }
    const matchesBtn = e.target.closest(".btn-matches-catalogo");
    if (matchesBtn) {
      const p = catalogo.find(x => String(x.id) === matchesBtn.dataset.matchesId);
      if (p) openMatchesSheet(p);
      return;
    }
    const imgDiv = e.target.closest("[data-gallery-id]");
    if (imgDiv && !e.target.closest(".btn-order") && !e.target.closest(".btn-whatsapp")) {
      gallery.open(imgDiv.dataset.galleryId);
      return;
    }
    const btn = e.target.closest(".btn-order");
    if (btn) {
      const added = addToCarrito(btn.dataset.id);
      if (added) {
        btn.textContent = "✓ Agregado";
        btn.style.background = "#DEFF00";
        btn.style.color = "#130016";
        btn.disabled = true;
        setTimeout(() => {
          btn.textContent = "Agregar al carrito";
          btn.style.background = "";
          btn.style.color = "";
          btn.disabled = false;
        }, 1400);
      } else {
        btn.textContent = "Ya en carrito";
        setTimeout(() => { btn.textContent = "Agregar al carrito"; }, 1400);
      }
      return;
    }
    if (!e.target.closest(".btn-whatsapp")) {
      const card = e.target.closest(".product-card");
      if (card) {
        const p = catalogo.find((x) => x.id === card.dataset.id);
        if (p) openPrendaDetalle(p, false);
      }
    }
  });
}

// ── Bottom sheet: detalle de pedido ─────────────────────────────────────────

function createOrderDetailSheet() {
  if (document.getElementById("orderDetailOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "orderDetailOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="orderDetailBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeOrderDetail();
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", closeOrderDetail);
}

function openOrderDetail(id) {
  const p = pedidosDB.find((o) => o.id === id);
  if (!p) return;
  const { bg, color } = ESTADO_CONFIG[p.estado] || { bg: "#eee", color: "#333" };
  const total = p.total;
  const countLabel = p.prendas.length === 1 ? "1 prenda" : `${p.prendas.length} prendas`;

  const items = p.prendas.map((pr) => `
    <div class="sheet-item">
      <span class="sheet-item-emoji" aria-hidden="true">${pr.emoji}</span>
      <div class="sheet-item-info">
        <p class="sheet-item-name">${pr.nombre}</p>
        <p class="sheet-item-brand">${pr.marca}</p>
        <p class="prenda-id">ID: ${formatZtId(pr.id)}</p>
      </div>
      <span class="sheet-item-price">${formatPeso(pr.precio)}</span>
    </div>`).join("");

  document.getElementById("orderDetailBody").innerHTML = `
    <div class="sheet-header">
      <div class="sheet-title-row">
        <h3 class="sheet-order-number">Pedido #${p.numero}</h3>
        <span class="status-badge" style="background:${bg};color:${color}">${p.estado}</span>
      </div>
      <p class="sheet-date">${formatFecha(p.fecha)}</p>
    </div>
    <p class="sheet-section-label">${countLabel}</p>
    <div class="sheet-items">${items}</div>
    <div class="sheet-total">
      <span class="sheet-total-label">Total pagado a ZETINA</span>
      <span class="sheet-total-value">${formatPeso(total)}</span>
    </div>`;

  document.getElementById("orderDetailOverlay").classList.add("open");
}

function closeOrderDetail() {
  document.getElementById("orderDetailOverlay").classList.remove("open");
}

// ── Render: Pedidos ─────────────────────────────────────────────────────────

function renderPedidos() {
  const container = document.querySelector("#pedidos .view-content");

  if (!pedidosDB.length) {
    container.innerHTML = `
      <div class="pedidos-header">
        <div class="section-header-row">
          <div>
            <h2 class="catalog-title">Mis Pedidos</h2>
            <p class="catalog-subtitle">Sin pedidos realizados</p>
          </div>
          <button class="btn-refresh" id="btnRefreshPedidos" aria-label="Actualizar pedidos">${REFRESH_SVG}</button>
        </div>
      </div>
      <div class="catalog-empty">
        <p class="catalog-empty-icon">📦</p>
        <p class="catalog-empty-text">Aún no tienes pedidos</p>
      </div>`;
    attachRefreshBtn('btnRefreshPedidos', loadPedidos, renderPedidos);
    return;
  }

  const orderCards = pedidosDB.map((p) => {
    const { bg, color } = ESTADO_CONFIG[p.estado] || { bg: "#eee", color: "#333" };
    const total = p.total;
    const countLabel = p.prendas.length === 1 ? "1 prenda" : `${p.prendas.length} prendas`;

    const itemRows = p.prendas.map((pr) => `
      <div class="order-item-row">
        <span class="order-item-emoji" aria-hidden="true">${pr.emoji}</span>
        <span class="order-item-name">${pr.nombre}</span>
        <span class="order-item-sep">·</span>
        <span class="order-item-brand">${pr.marca}</span>
      </div>`).join("");

    return `
      <article class="order-card" data-id="${p.id}" data-estado="${p.estado}"
               role="button" tabindex="0" aria-label="Ver detalle Pedido #${p.numero}">
        <div class="order-card-head">
          <div class="order-number-row">
            <h3 class="order-number">Pedido #${p.numero}</h3>
            <span class="status-badge" style="background:${bg};color:${color}">${p.estado}</span>
          </div>
          <p class="order-date">${formatFecha(p.fecha)}</p>
        </div>
        <div class="order-items-preview">${itemRows}</div>
        <div class="order-card-foot">
          <span class="order-count-label">${countLabel}</span>
          <span class="order-total-amount">${formatPeso(total)}</span>
        </div>
      </article>`;
  }).join("");

  container.innerHTML = `
    <div class="pedidos-header">
      <div class="section-header-row">
        <div>
          <h2 class="catalog-title">Mis Pedidos</h2>
          <p class="catalog-subtitle">${pedidosDB.length} pedido${pedidosDB.length !== 1 ? 's' : ''} realizados a ZETINA</p>
        </div>
        <button class="btn-refresh" id="btnRefreshPedidos" aria-label="Actualizar pedidos">${REFRESH_SVG}</button>
      </div>
    </div>
    <div class="pedidos-filters">
      <button class="filter-btn active" data-filter="todos">Todos</button>
      <button class="filter-btn" data-filter="pagados">Pagados</button>
      <button class="filter-btn" data-filter="en-camino">En camino</button>
      <button class="filter-btn" data-filter="entregados">Entregados</button>
    </div>
    <div class="orders-list">${orderCards}</div>`;

  attachRefreshBtn('btnRefreshPedidos', loadPedidos, renderPedidos);

  container.querySelector(".pedidos-filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;
    container.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const filter = btn.dataset.filter;
    container.querySelectorAll(".order-card").forEach((card) => {
      const estado = card.dataset.estado;
      let visible = true;
      if (filter === "pagados")    visible = estado === "Pagado";
      if (filter === "en-camino")  visible = estado === "En camino";
      if (filter === "entregados") visible = estado === "Entregado";
      card.style.display = visible ? "" : "none";
    });
  });

  container.querySelector(".orders-list").addEventListener("click", (e) => {
    const card = e.target.closest(".order-card");
    if (!card) return;
    openOrderDetail(card.dataset.id);
  });
}

// ── Datos de clientes ────────────────────────────────────────────────────────

let clientes = [];

const AVATAR_PALETTES = [
  { bg: "#855AA2", color: "#fff"     },
  { bg: "#DEFF00", color: "#130016"  },
  { bg: "#CCB8DD", color: "#130016"  },
];

function avatarPalette(id) {
  const hash = String(id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

function iniciales(nombre) {
  return nombre.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

function tienePendiente(c) {
  const totalPrendas = (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
  const totalPagado  = (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
  return totalPrendas > totalPagado;
}

const MESES_FULL = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function formatCumpleanos(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${parseInt(d)} de ${MESES_FULL[parseInt(m) - 1]}`;
}

async function loadClientes() {
  const { data, error } = await db
    .from('clientes')
    .select('*')
    .eq('vendedora_id', VENDEDORA_ID)
    .order('created_at', { ascending: false });
  if (!error && data) {
    clientes = data.map((row) => ({
      id: row.id,
      nombre: row.nombre,
      telefono: row.telefono || '',
      tallaRopa: row.talla_ropa || '',
      tallaPantalon: row.talla_pantalon || '',
      tallaCalzado: row.talla_calzado || '',
      ocupacion: row.ocupacion || '',
      hobbies: row.hobbies || '',
      fechaCumpleanos: row.fecha_cumpleanos || '',
      notas: row.notas || '',
      medidaCintura: row.medida_cintura != null ? +row.medida_cintura : null,
      medidaBusto:   row.medida_busto   != null ? +row.medida_busto   : null,
      medidaCadera:  row.medida_cadera  != null ? +row.medida_cadera  : null,
      ultimoRecordatorioFecha: row.ultimo_recordatorio_fecha || null,
      ultimoRecordatorioTipo:  row.ultimo_recordatorio_tipo  || null,
      compras: [],
      pagos: [],
    }));
  }
}

async function loadCobrosData() {
  const clienteIds = clientes.map((c) => c.id);
  if (!clienteIds.length) return;
  const [{ data: ventas }, { data: abonos }] = await Promise.all([
    db.from('ventas').select('*, prendas(numero, nombre, precio_vendedora)').in('cliente_id', clienteIds).order('fecha', { ascending: false }),
    db.from('abonos').select('*').in('cliente_id', clienteIds).order('fecha', { ascending: false }),
  ]);
  clientes.forEach((c) => {
    c.compras = (ventas || [])
      .filter((v) => v.cliente_id === c.id)
      .map((v) => ({ id: v.id, prendaId: v.prenda_id || null, numero: v.prendas?.numero || null, prenda: v.prendas?.nombre || v.nombre_prenda || '', marca: v.marca || '', fecha: v.fecha || '', monto: v.monto || 0, precioVendedora: v.prendas?.precio_vendedora || 0 }));
    c.pagos = (abonos || [])
      .filter((a) => a.cliente_id === c.id)
      .map((a) => ({ id: a.id, fecha: a.fecha || '', monto: a.monto || 0 }));
  });
}

// ── Render: Clientes ─────────────────────────────────────────────────────────

function buildClienteCard(c) {
  const pendiente    = tienePendiente(c);
  const totalVentas  = (c.compras || []).reduce((s, v) => s + v.monto, 0);
  const totalAbonado = (c.pagos   || []).reduce((s, p) => s + p.monto, 0);
  const saldo        = totalVentas - totalAbonado;
  const tieneVentas  = (c.compras || []).length > 0;

  const saldoHtml = !tieneVentas ? '' :
    saldo > 0
      ? `<span class="cliente-saldo cliente-saldo--pendiente">${formatPeso(saldo)}</span>`
      : `<span class="cliente-saldo cliente-saldo--corriente">Al corriente</span>`;

  return `
    <article class="cliente-card" data-id="${c.id}" role="button" tabindex="0"
             aria-label="Ver detalle de ${c.nombre}">
      <div class="cliente-card-head">
        <div class="cliente-avatar">${iniciales(c.nombre)}</div>
        <div class="cliente-head-info">
          <div class="cliente-name-row">
            <p class="cliente-name">${c.nombre}</p>
            ${saldoHtml}
          </div>
          ${pendiente ? `<span class="badge-pendiente">Pago pendiente</span>` : ""}
        </div>
      </div>
      <div class="cliente-card-body">
        <p class="cliente-talla">Talla ${c.tallaRopa} · Pantalón ${c.tallaPantalon}${c.tallaCalzado ? ` · Calzado ${c.tallaCalzado}` : ""}</p>
        <p class="cliente-phone">${c.telefono}</p>
      </div>
    </article>`;
}

function renderClientesList(container, query = "") {
  const filtered = query
    ? clientes.filter((c) => c.nombre.toLowerCase().includes(query.toLowerCase()))
    : clientes;
  const list = container.querySelector(".clientes-list");
  if (!list) return;
  const emptyMsg = query
    ? "Sin resultados"
    : "Aún no tienes clientes registradas";
  list.innerHTML = filtered.length
    ? filtered.map(buildClienteCard).join("")
    : `<div class="clientes-empty"><p class="clientes-empty-text">${emptyMsg}</p></div>`;
}

function renderClientes() {
  const container = document.querySelector("#clientes .view-content");
  container.innerHTML = `
    <div class="clientes-header">
      <div class="section-header-row">
        <div>
          <h2 class="catalog-title">Clientes</h2>
          <p class="catalog-subtitle">${clientes.length} clientas registradas</p>
        </div>
        <button class="btn-refresh" id="btnRefreshClientes" aria-label="Actualizar clientes">${REFRESH_SVG}</button>
      </div>
    </div>
    <div class="clientes-toolbar">
      <div class="search-wrap">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input class="search-input" id="clienteSearch" type="search" placeholder="Buscar clienta...">
      </div>
      <button class="btn-add-cliente" id="btnAddCliente" aria-label="Agregar clienta">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
             stroke-linecap="round" aria-hidden="true">
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
      </button>
    </div>
    <div class="clientes-list"></div>`;

  attachRefreshBtn('btnRefreshClientes',
    () => loadClientes(),
    () => renderClientes());

  renderClientesList(container);

  container.querySelector("#clienteSearch").addEventListener("input", (e) => {
    renderClientesList(container, e.target.value.trim());
  });
  container.querySelector("#btnAddCliente").addEventListener("click", openClienteForm);
  container.querySelector(".clientes-list").addEventListener("click", (e) => {
    const card = e.target.closest(".cliente-card");
    if (card) openClienteDetail(card.dataset.id);
  });
}

function createClienteDetailSheet() {
  if (document.getElementById("clienteDetailOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "clienteDetailOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row">
        <div class="sheet-drag-handle"></div>
      </div>
      <div class="detail-sheet-topbar">
        <button class="btn-close-detail" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
        <button class="btn-edit-detail" aria-label="Editar clienta">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
      </div>
      <div class="sheet-body" id="clienteDetailBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-close-detail").addEventListener("click", () => {
    overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-edit-detail").addEventListener("click", () => {
    const id = overlay.dataset.currentId;
    if (id) openClienteEdit(id);
  });
  overlay.querySelector(".sheet-body").addEventListener("click", async (e) => {
    const perfilBtn = e.target.closest(".btn-perfil-completo");
    if (perfilBtn) { openPerfilInferido(perfilBtn.dataset.perfilId, perfilBtn.dataset.perfilNombre); return; }

    const ventaBtn = e.target.closest(".btn-registrar-venta");
    if (ventaBtn) openVentaForm(ventaBtn.dataset.id);

    const delVentaBtn = e.target.closest(".btn-eliminar-venta");
    if (delVentaBtn) {
      if (!confirm("¿Eliminar esta venta del historial?")) return;
      const ventaId   = delVentaBtn.dataset.ventaId;
      const clienteId = delVentaBtn.dataset.clienteId;
      delVentaBtn.disabled = true;
      const { error } = await db.from('ventas').delete().eq('id', ventaId);
      if (error) {
        console.error('[eliminar-venta]', error);
        delVentaBtn.disabled = false;
        showToast('Error al eliminar la venta.');
        return;
      }
      const c = clientes.find(cl => cl.id === clienteId);
      if (c) c.compras = (c.compras || []).filter(v => v.id !== ventaId);
      openClienteDetail(clienteId);
      renderCobros();
    }

    const delClienteBtn = e.target.closest(".btn-eliminar-cliente");
    if (delClienteBtn) {
      if (!confirm("¿Eliminar esta clienta? Esta acción no se puede deshacer.")) return;
      const id = delClienteBtn.dataset.id;
      const { error } = await db.from('clientes').delete().eq('id', id);
      if (!error) {
        clientes = clientes.filter((cl) => cl.id !== id);
        overlay.classList.remove("open");
        renderClientes();
      }
    }
  });
}

function openClienteDetail(id) {
  const c = clientes.find((cl) => cl.id === id);
  if (!c) return;
  const pendiente = tienePendiente(c);

  const comprasHTML = c.compras.length
    ? c.compras.map((comp) => `
        <div class="compra-card">
          <div class="compra-card-head">
            <span class="compra-prenda">
              ${comp.numero ? `<span class="compra-numero">${comp.numero}</span> ` : ''}${comp.prenda}
            </span>
            <button class="btn-eliminar-venta" data-venta-id="${comp.id}" data-cliente-id="${c.id}" aria-label="Eliminar venta">⚠️</button>
          </div>
          <div class="compra-card-body">
            <span class="compra-meta">${comp.marca} · ${formatFecha(comp.fecha)}</span>
            <span class="compra-monto">${formatPeso(comp.monto)}</span>
          </div>
        </div>`).join("")
    : `<p class="compras-empty">Sin compras registradas</p>`;

  document.getElementById("clienteDetailBody").innerHTML = `
    <div class="detail-nombre-row">
      <h3 class="detail-nombre">${c.nombre}</h3>
      ${pendiente ? `<span class="badge-pendiente">Pago pendiente</span>` : ""}
    </div>
    <button class="btn-perfil-completo" data-perfil-id="${c.id}" data-perfil-nombre="${c.nombre}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
      Ver perfil completo
    </button>
    <div class="detail-fields">
      <div class="detail-field">
        <span class="detail-label">Teléfono</span>
        <span class="detail-value">${c.telefono}</span>
      </div>
      <div class="detail-field">
        <span class="detail-label">Talla de ropa</span>
        <span class="detail-value" style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;">${c.tallaRopa}<span style="font-size:0.625rem;color:#aaa;font-weight:400;">Declarada</span></span>
      </div>
      <div class="detail-field">
        <span class="detail-label">Talla de pantalón</span>
        <span class="detail-value" style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;">${c.tallaPantalon}<span style="font-size:0.625rem;color:#aaa;font-weight:400;">Declarada</span></span>
      </div>
      ${c.tallaCalzado ? `
      <div class="detail-field">
        <span class="detail-label">Talla de calzado</span>
        <span class="detail-value" style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;">${c.tallaCalzado}<span style="font-size:0.625rem;color:#aaa;font-weight:400;">Declarada</span></span>
      </div>` : ""}
      ${c.ocupacion ? `
      <div class="detail-field">
        <span class="detail-label">Ocupación</span>
        <span class="detail-value">${c.ocupacion}</span>
      </div>` : ""}
      ${c.hobbies ? `
      <div class="detail-field">
        <span class="detail-label">Hobbies/Deportes</span>
        <span class="detail-value detail-notes">${c.hobbies}</span>
      </div>` : ""}
      ${c.fechaCumpleanos ? `
      <div class="detail-field">
        <span class="detail-label">Cumpleaños</span>
        <span class="detail-value">${formatCumpleanos(c.fechaCumpleanos)}</span>
      </div>` : ""}
      ${c.notas ? `
      <div class="detail-field">
        <span class="detail-label">Notas</span>
        <span class="detail-value detail-notes">${c.notas}</span>
      </div>` : ""}
    </div>
    ${(c.medidaCintura || c.medidaBusto || c.medidaCadera) ? `
    <div class="detail-medidas-bloque">
      <p class="detail-medidas-titulo">Medidas aproximadas <span class="detail-medidas-hint">(historial de compras)</span></p>
      <div class="detail-medidas-chips">
        ${c.medidaBusto   ? `<span class="medida-chip">Busto <strong>${c.medidaBusto} cm</strong></span>`   : ''}
        ${c.medidaCintura ? `<span class="medida-chip">Cintura <strong>${c.medidaCintura} cm</strong></span>` : ''}
        ${c.medidaCadera  ? `<span class="medida-chip">Cadera <strong>${c.medidaCadera} cm</strong></span>`  : ''}
      </div>
    </div>` : ''}
    <a href="https://wa.me/52${c.telefono}" target="_blank" rel="noopener noreferrer"
       class="btn-wa-cliente">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
      Contactar por WhatsApp
    </a>
    <button class="btn-registrar-venta" data-id="${c.id}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
           stroke-linecap="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
      Registrar venta
    </button>
    <p class="sheet-section-label">
      Historial de compras (${c.compras.length})
    </p>
    <div class="compras-list">${comprasHTML}</div>
    <button class="btn-eliminar-cliente" data-id="${c.id}">
      Eliminar clienta
    </button>`;

  const detailOverlay = document.getElementById("clienteDetailOverlay");
  detailOverlay.dataset.currentId = c.id;
  detailOverlay.classList.add("open");
}

// ── Perfil inferido de la clienta ───────────────────────────────────────────

const INTERACCION_LABELS = {
  no_le_quedo:        'No le quedó',
  no_le_gusto_corte:  'No le gustó el corte',
  precio:             'El precio no le funcionó',
  no_es_su_estilo:    'No es su estilo',
  no_le_gusto_color:  'No le gustó el color',
  le_gusto_no_pago:   'Le gustó pero no pagó',
  no_se_la_probo:     'No se la probó',
  otro:               'Otro motivo',
  compro:             'La compró',
};

function _perfilColorDePrenda(pr) {
  if (!pr) return null;
  if (pr.color) return String(pr.color).trim();
  try {
    const d = JSON.parse(pr.descripcion || '');
    if (d && typeof d === 'object' && d.color) return String(d.color).trim();
  } catch (_) {}
  return null;
}

function _perfilContar(items) {
  const m = new Map();
  items.filter(Boolean).forEach(k => m.set(k, (m.get(k) || 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1]); // [[valor, conteo], ...]
}

function _perfilNivel(n) {
  if (n >= 4) return 'Alta';
  if (n >= 2) return 'Media';
  return 'Baja';
}

// Query defensiva: intenta traer prendas.color; si la columna no existe, reintenta sin ella.
async function _perfilQuery(tabla, campoCliente, id) {
  let res = await db.from(tabla)
    .select(`${tabla === 'ventas' ? 'monto, ' : 'resultado, detalle_talla, '}prendas(marca, categoria, talla_real, color, descripcion)`)
    .eq(campoCliente, id);
  if (res.error) {
    res = await db.from(tabla)
      .select(`${tabla === 'ventas' ? 'monto, ' : 'resultado, detalle_talla, '}prendas(marca, categoria, talla_real, descripcion)`)
      .eq(campoCliente, id);
  }
  return res.data || [];
}

function createPerfilInferidoSheet() {
  if (document.getElementById('perfilInferidoOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'perfilInferidoOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-topbar">
        <h3 class="perfil-inf-titulo" id="perfilInfTitulo"></h3>
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="perfilInfBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
}

async function openPerfilInferido(clienteId, nombre) {
  createPerfilInferidoSheet();
  const overlay = document.getElementById('perfilInferidoOverlay');
  const body    = document.getElementById('perfilInfBody');
  document.getElementById('perfilInfTitulo').textContent = `Perfil de ${nombre}`;
  body.innerHTML = `<p class="cp-loading" style="color:#855AA2;text-align:center;padding:2rem 0">Calculando perfil…</p>`;
  overlay.classList.add('open');

  const [ventas, interacciones] = await Promise.all([
    _perfilQuery('ventas', 'cliente_id', clienteId),
    _perfilQuery('interacciones_clienta', 'clienta_id', clienteId),
  ]);

  const prendasComp = ventas.map(v => v.prendas).filter(Boolean);
  const montos      = ventas.map(v => +v.monto || 0);
  const totalCompras = ventas.length;
  const gastoProm   = totalCompras ? Math.round(montos.reduce((s, m) => s + m, 0) / totalCompras) : 0;
  const precioMin   = montos.length ? Math.min(...montos) : 0;
  const precioMax   = montos.length ? Math.max(...montos) : 0;

  const marcas     = _perfilContar(prendasComp.map(p => p.marca));
  const categorias = _perfilContar(prendasComp.map(p => p.categoria));
  const colores    = _perfilContar(prendasComp.map(_perfilColorDePrenda));

  // Tallas confirmadas por categoría (talla más frecuente de cada categoría)
  const tallasPorCat = {};
  prendasComp.forEach(p => {
    if (!p.categoria || !p.talla_real) return;
    (tallasPorCat[p.categoria] = tallasPorCat[p.categoria] || {});
    tallasPorCat[p.categoria][p.talla_real] = (tallasPorCat[p.categoria][p.talla_real] || 0) + 1;
  });
  const tallasConf = Object.entries(tallasPorCat).map(([cat, tallas]) => {
    const [talla, n] = Object.entries(tallas).sort((a, b) => b[1] - a[1])[0];
    return { cat, talla, n };
  });

  // Rechazos (interacciones con resultado != 'compro')
  const rechazos     = interacciones.filter(i => i.resultado !== 'compro');
  const prendasRech  = rechazos.map(i => i.prendas).filter(Boolean);
  const coloresRech  = _perfilContar(prendasRech.map(_perfilColorDePrenda));
  const catsRech     = _perfilContar(prendasRech.map(p => p.categoria));
  const motivos      = _perfilContar(rechazos.map(i => i.resultado));
  // Desglose de "No le quedó" por detalle_talla (chica/grande/larga/corta)
  const detalleNoQuedo = _perfilContar(rechazos
    .filter(i => i.resultado === 'no_le_quedo' && Array.isArray(i.detalle_talla))
    .flatMap(i => i.detalle_talla));
  const _ordenDetalle = ['chica', 'grande', 'larga', 'corta'];
  const desgloseNoQuedo = detalleNoQuedo
    .sort((a, b) => _ordenDetalle.indexOf(a[0]) - _ordenDetalle.indexOf(b[0]))
    .map(([k, n]) => `${k} ${n}`).join(', ');
  const _labelMotivo = val => (val === 'no_le_quedo' && desgloseNoQuedo)
    ? `${INTERACCION_LABELS[val]}: ${desgloseNoQuedo}`
    : (INTERACCION_LABELS[val] || val);

  const listaPref = (entries, conNivel) => entries.length
    ? entries.map(([val, n]) => `
        <div class="perfil-inf-row">
          <span class="perfil-inf-row-label">${val}</span>
          <span class="perfil-inf-row-meta">${n} ${n === 1 ? 'compra' : 'compras'}${conNivel ? ` · <span class="perfil-inf-nivel perfil-inf-nivel--${_perfilNivel(n).toLowerCase()}">${_perfilNivel(n)}</span>` : ''}</span>
        </div>`).join('')
    : `<p class="perfil-inf-vacio">Sin datos aún</p>`;

  const listaRech = (entries, sufijo) => entries.length
    ? entries.map(([val, n]) => `
        <div class="perfil-inf-row">
          <span class="perfil-inf-row-label">${val}</span>
          <span class="perfil-inf-row-meta">${n} ${sufijo}</span>
        </div>`).join('')
    : `<p class="perfil-inf-vacio">Sin datos aún</p>`;

  const notaSistema = totalCompras < 3
    ? `Aún hay pocos datos. El perfil mejorará con más interacciones.`
    : `Perfil basado en ${totalCompras} ${totalCompras === 1 ? 'compra' : 'compras'} y ${interacciones.length} ${interacciones.length === 1 ? 'interacción' : 'interacciones'} registradas.`;

  body.innerHTML = `
    <div class="perfil-inf-seccion">
      <h4 class="perfil-inf-subtitulo">Resumen rápido</h4>
      <div class="perfil-inf-resumen">
        <div class="perfil-inf-stat"><span class="perfil-inf-stat-num">${totalCompras}</span><span class="perfil-inf-stat-lbl">Compras</span></div>
        <div class="perfil-inf-stat"><span class="perfil-inf-stat-num">${formatPeso(gastoProm)}</span><span class="perfil-inf-stat-lbl">Gasto prom.</span></div>
        <div class="perfil-inf-stat"><span class="perfil-inf-stat-num">${totalCompras ? `${formatPeso(precioMin)}–${formatPeso(precioMax)}` : '—'}</span><span class="perfil-inf-stat-lbl">Rango</span></div>
      </div>
    </div>

    <div class="perfil-inf-seccion">
      <h4 class="perfil-inf-subtitulo">Preferencias confirmadas</h4>
      <p class="perfil-inf-grupo-label">Marcas</p>
      ${listaPref(marcas, false)}
      <p class="perfil-inf-grupo-label">Categorías</p>
      ${listaPref(categorias, false)}
      <p class="perfil-inf-grupo-label">Colores</p>
      ${listaPref(colores, true)}
      <p class="perfil-inf-grupo-label">Tallas confirmadas</p>
      ${tallasConf.length
        ? tallasConf.map(t => `<div class="perfil-inf-row"><span class="perfil-inf-row-label">${t.cat}</span><span class="perfil-inf-row-meta">talla ${t.talla} (${t.n} ${t.n === 1 ? 'compra' : 'compras'})</span></div>`).join('')
        : `<p class="perfil-inf-vacio">Sin datos aún</p>`}
    </div>

    <div class="perfil-inf-seccion">
      <h4 class="perfil-inf-subtitulo">Patrones de rechazo</h4>
      <p class="perfil-inf-grupo-label">Colores rechazados</p>
      ${listaRech(coloresRech, coloresRech.length === 1 ? 'vez' : 'veces')}
      <p class="perfil-inf-grupo-label">Categorías rechazadas</p>
      ${listaRech(catsRech, 'veces')}
      <p class="perfil-inf-grupo-label">Motivos más comunes</p>
      ${motivos.length
        ? motivos.map(([val, n]) => `<div class="perfil-inf-row"><span class="perfil-inf-row-label">${_labelMotivo(val)}</span><span class="perfil-inf-row-meta">${n} ${n === 1 ? 'vez' : 'veces'}</span></div>`).join('')
        : `<p class="perfil-inf-vacio">Sin datos aún</p>`}
    </div>

    <p class="perfil-inf-nota">${notaSistema}</p>`;
}

function createClienteFormSheet() {
  if (document.getElementById("clienteFormOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "clienteFormOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" style="margin-bottom:1.25rem">Nueva clienta</h3>
        <form id="clienteForm" class="cliente-form">
          <div class="form-group">
            <label class="form-label" for="fNombre">Nombre completo</label>
            <input class="form-input" id="fNombre" name="nombre" type="text"
                   placeholder="Ej. Ana López" required autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label" for="fTelefono">Teléfono</label>
            <input class="form-input" id="fTelefono" name="telefono" type="tel"
                   placeholder="10 dígitos" required autocomplete="off">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="fTallaRopa">Talla de ropa</label>
              <select class="form-select" id="fTallaRopa" name="tallaRopa">
                <option>XS</option><option>S</option><option selected>M</option>
                <option>L</option><option>XL</option><option>XXL</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="fTallaPant">Talla pantalón</label>
              <input class="form-input" id="fTallaPant" name="tallaPantalon" type="text"
                     placeholder="Ej. 30" autocomplete="off">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="fTallaCalzado">Talla de calzado</label>
              <input class="form-input" id="fTallaCalzado" name="tallaCalzado" type="text"
                     placeholder="Ej. 24.5" autocomplete="off">
            </div>
            <div class="form-group">
              <label class="form-label" for="fCumpleanos">Cumpleaños</label>
              <input class="form-input" id="fCumpleanos" name="fechaCumpleanos" type="date">
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="fOcupacion">Ocupación</label>
            <input class="form-input" id="fOcupacion" name="ocupacion" type="text"
                   placeholder="Ej. oficina, negocio propio, freelance, docente..." autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label" for="fHobbies">Hobbies/Deportes</label>
            <textarea class="form-textarea" id="fHobbies" name="hobbies"
                      placeholder="Ej. yoga, ciclismo, pintura, cocina..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="fNotas">Notas adicionales</label>
            <textarea class="form-textarea" id="fNotas" name="notas"
                      placeholder="Colores favoritos, estilo, forma de pago..."></textarea>
          </div>
          <button type="submit" class="btn-save-cliente">Guardar clienta</button>
        </form>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));

  overlay.querySelector("#clienteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    const data = new FormData(e.target);
    const { data: row, error } = await db.from('clientes').insert({
      vendedora_id: VENDEDORA_ID,
      nombre: data.get("nombre").trim(),
      telefono: data.get("telefono").trim(),
      talla_ropa: data.get("tallaRopa"),
      talla_pantalon: data.get("tallaPantalon").trim(),
      talla_calzado: data.get("tallaCalzado").trim(),
      ocupacion: (data.get("ocupacion") || "").trim(),
      hobbies: (data.get("hobbies") || "").trim(),
      fecha_cumpleanos: data.get("fechaCumpleanos") || null,
      notas: data.get("notas").trim(),
    }).select().single();
    btn.disabled = false;
    btn.textContent = "Guardar clienta";
    if (error || !row) return;
    clientes.unshift({
      id: row.id,
      nombre: row.nombre,
      telefono: row.telefono || '',
      tallaRopa: row.talla_ropa || '',
      tallaPantalon: row.talla_pantalon || '',
      tallaCalzado: row.talla_calzado || '',
      ocupacion: row.ocupacion || '',
      hobbies: row.hobbies || '',
      fechaCumpleanos: row.fecha_cumpleanos || '',
      notas: row.notas || '',
      compras: [],
      pagos: [],
    });
    overlay.classList.remove("open");
    e.target.reset();
    renderClientes();
  });
}

function openClienteForm() {
  document.getElementById("clienteFormOverlay").classList.add("open");
}

function createClienteEditSheet() {
  if (document.getElementById("clienteEditOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "clienteEditOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" style="margin-bottom:1.25rem">Editar clienta</h3>
        <form id="clienteEditForm" class="cliente-form">
          <div class="form-group">
            <label class="form-label" for="eNombre">Nombre completo</label>
            <input class="form-input" id="eNombre" name="nombre" type="text"
                   placeholder="Ej. Ana López" required autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label" for="eTelefono">Teléfono</label>
            <input class="form-input" id="eTelefono" name="telefono" type="tel"
                   placeholder="10 dígitos" required autocomplete="off">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="eTallaRopa">Talla de ropa</label>
              <select class="form-select" id="eTallaRopa" name="tallaRopa">
                <option>XS</option><option>S</option><option>M</option>
                <option>L</option><option>XL</option><option>XXL</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="eTallaPant">Talla pantalón</label>
              <input class="form-input" id="eTallaPant" name="tallaPantalon" type="text"
                     placeholder="Ej. 30" autocomplete="off">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="eTallaCalzado">Talla de calzado</label>
              <input class="form-input" id="eTallaCalzado" name="tallaCalzado" type="text"
                     placeholder="Ej. 24.5" autocomplete="off">
            </div>
            <div class="form-group">
              <label class="form-label" for="eCumpleanos">Cumpleaños</label>
              <input class="form-input" id="eCumpleanos" name="fechaCumpleanos" type="date">
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="eOcupacion">Ocupación</label>
            <input class="form-input" id="eOcupacion" name="ocupacion" type="text"
                   placeholder="Ej. oficina, negocio propio, freelance, docente..." autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label" for="eHobbies">Hobbies/Deportes</label>
            <textarea class="form-textarea" id="eHobbies" name="hobbies"
                      placeholder="Ej. yoga, ciclismo, pintura, cocina..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="eNotas">Notas adicionales</label>
            <textarea class="form-textarea" id="eNotas" name="notas"
                      placeholder="Colores favoritos, estilo, forma de pago..."></textarea>
          </div>
          <button type="submit" class="btn-save-cliente">Guardar cambios</button>
        </form>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));

  overlay.querySelector("#clienteEditForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    const id = overlay.dataset.editId;
    const data = new FormData(e.target);
    const updates = {
      nombre: data.get("nombre").trim(),
      telefono: data.get("telefono").trim(),
      talla_ropa: data.get("tallaRopa"),
      talla_pantalon: data.get("tallaPantalon").trim(),
      talla_calzado: data.get("tallaCalzado").trim(),
      ocupacion: (data.get("ocupacion") || "").trim(),
      hobbies: (data.get("hobbies") || "").trim(),
      fecha_cumpleanos: data.get("fechaCumpleanos") || null,
      notas: data.get("notas").trim(),
    };
    const { error } = await db.from('clientes').update(updates).eq('id', id);
    btn.disabled = false;
    btn.textContent = "Guardar cambios";
    if (error) return;
    const c = clientes.find((cl) => cl.id === id);
    if (c) {
      c.nombre = updates.nombre;
      c.telefono = updates.telefono;
      c.tallaRopa = updates.talla_ropa;
      c.tallaPantalon = updates.talla_pantalon;
      c.tallaCalzado = updates.talla_calzado;
      c.ocupacion = updates.ocupacion;
      c.hobbies = updates.hobbies;
      c.fechaCumpleanos = updates.fecha_cumpleanos || '';
      c.notas = updates.notas;
    }
    overlay.classList.remove("open");
    renderClientes();
    openClienteDetail(id);
  });
}

function openClienteEdit(id) {
  const c = clientes.find((cl) => cl.id === id);
  if (!c) return;
  const overlay = document.getElementById("clienteEditOverlay");
  overlay.dataset.editId = id;

  overlay.querySelector("#eNombre").value = c.nombre;
  overlay.querySelector("#eTelefono").value = c.telefono;
  overlay.querySelector("#eTallaRopa").value = c.tallaRopa;
  overlay.querySelector("#eTallaPant").value = c.tallaPantalon;
  overlay.querySelector("#eTallaCalzado").value = c.tallaCalzado;
  overlay.querySelector("#eOcupacion").value = c.ocupacion || "";
  overlay.querySelector("#eHobbies").value = c.hobbies || "";
  overlay.querySelector("#eCumpleanos").value = c.fechaCumpleanos;
  overlay.querySelector("#eNotas").value = c.notas;

  overlay.classList.add("open");
}

// ── Venta ────────────────────────────────────────────────────────────────────

function getMisPrendas() {
  return inventario;
}

let currentVentaClienteId = null;

function createVentaFormSheet() {
  if (document.getElementById("ventaFormOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "ventaFormOverlay";
  overlay.className = "venta-form-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" style="margin-bottom:1.25rem">Registrar venta</h3>
        <form id="ventaForm" class="cliente-form">
          <div class="form-group">
            <label class="form-label" for="fPrenda">Prenda vendida</label>
            <select class="form-select" id="fPrenda" name="prendaKey" required></select>
          </div>
          <div class="form-group">
            <label class="form-label" for="fMonto">Precio de venta</label>
            <input class="form-input" id="fMonto" name="monto" type="number"
                   min="1" step="1" placeholder="Ej. 350" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="fFechaVenta">Fecha de venta</label>
            <input class="form-input" id="fFechaVenta" name="fecha" type="date" required>
          </div>
          <button type="submit" class="btn-save-cliente">Guardar venta</button>
          <p id="ventaFormError" style="display:none;color:#e53e3e;font-size:0.875rem;margin-top:0.5rem;text-align:center"></p>
        </form>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));

  overlay.querySelector("#ventaForm").addEventListener("submit", async (e) => {
    console.log('[ventaForm] submit disparado');
    e.preventDefault();
    const form  = e.target;
    const btn   = form.querySelector("button[type=submit]");
    const errEl = form.querySelector("#ventaFormError");

    const showErr = (msg) => {
      console.error('[ventaForm]', msg);
      if (errEl) { errEl.textContent = msg; errEl.style.display = "block"; }
    };

    if (errEl) errEl.style.display = "none";
    btn.disabled = true;
    btn.textContent = "Guardando…";

    try {
      const formData   = new FormData(form);
      const parts      = formData.get("prendaKey").split("|");
      const prendaIdStr = parts[0] || '';
      const nombre      = parts[1] || '';
      const marca       = parts[2] || '';
      const numero      = parts[3] || null;
      const UUID_RE     = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const prendaId    = UUID_RE.test(prendaIdStr) ? prendaIdStr : null;

      const c = clientes.find((cl) => cl.id === currentVentaClienteId);
      if (!c) {
        showErr('Clienta no encontrada, id: ' + currentVentaClienteId);
        btn.disabled = false; btn.textContent = "Guardar venta"; return;
      }

      // Dedup: solo bloquea si ya hay una venta de esta prenda en el ciclo actual
      if (prendaId && await ventaEnCicloActual(prendaId)) {
        showErr('Esta prenda ya tiene una venta registrada.');
        btn.disabled = false; btn.textContent = "Guardar venta"; return;
      }

      const payload = {
        cliente_id:    currentVentaClienteId,
        vendedora_id:  VENDEDORA_ID,
        prenda_id:     prendaId,
        nombre_prenda: nombre,
        marca,
        fecha:  formData.get("fecha"),
        monto:  parseFloat(formData.get("monto")) || 0,
        estado: 'pendiente',
      };
      console.log('[ventaForm] payload:', payload);

      const { data: venta, error } = await db.from('ventas').insert(payload).select().single();

      btn.disabled = false;
      btn.textContent = "Guardar venta";

      if (error) {
        showErr(`Error Supabase (${error.code}): ${error.message}`);
        return;
      }
      if (!venta) {
        showErr('Sin respuesta de Supabase. Intenta de nuevo.');
        return;
      }

      console.log('[ventaForm] guardado:', venta);
      c.compras.unshift({ id: venta.id, prendaId: venta.prenda_id, numero: numero || null, prenda: venta.nombre_prenda || nombre, marca: venta.marca || '', fecha: venta.fecha, monto: venta.monto });
      let inventarioFallo = false;
      if (prendaId) {
        await marcarVendida(prendaId);

        // Inventario → 'vendido' (filas activas/prestadas de esta prenda y vendedora)
        inventarioFallo = !(await marcarInventarioVendido(prendaId, 'ventaForm'));

        // Cerrar préstamo activo de la prenda, igual que vpConfirmar
        const { error: pe } = await db.from('prestamos')
          .update({ estado: 'devuelto', fecha_devolucion: new Date().toISOString() })
          .eq('prenda_id', prendaId)
          .eq('vendedora_id', VENDEDORA_ID)
          .eq('estado', 'activo');
        if (pe) console.error('[ventaForm] error al cerrar préstamo:', pe.message, '| code:', pe.code, '| details:', pe.details, '| prendaId:', prendaId);
        else prestamos = prestamos.filter(x => x.prenda_id !== prendaId);

        const pVendida = inventario.find(x => x.id === prendaId);
        if (pVendida) {
          actualizarMedidasClienta(currentVentaClienteId, pVendida);
          await registrarMedidasAprendidas(currentVentaClienteId, pVendida);
        }
        inventario = inventario.filter((p) => p.id !== prendaId);
        renderMisPrendas();
      }
      overlay.classList.remove("open");
      form.reset();
      openClienteDetail(currentVentaClienteId);
      renderCobros();
      if (inventarioFallo) showToast(MSG_INVENTARIO_NO_ACTUALIZADO, 6000);
    } catch (err) {
      console.error('[ventaForm] excepción inesperada:', err);
      btn.disabled = false;
      btn.textContent = "Guardar venta";
      showErr('Error inesperado: ' + err.message);
    }
  });
}

function openVentaForm(clienteId) {
  currentVentaClienteId = clienteId;
  const select = document.getElementById("fPrenda");
  const prendas = getMisPrendas();
  select.innerHTML = prendas.length
    ? prendas.map((p) => `<option value="${p.id}|${p.nombre || ''}|${p.marca || ''}|${p.numero || ''}">${p.emoji} ${p.numero ? p.numero + ' — ' : ''}${p.nombre} | ${p.marca}</option>`).join("")
    : `<option value="Otra prenda||">Sin prendas en inventario</option>`;
  document.getElementById("fFechaVenta").value = new Date().toISOString().split("T")[0];
  document.getElementById("ventaFormOverlay").classList.add("open");
}

// ── Devoluciones ────────────────────────────────────────────────────────────

function createDevolucionSheet() {
  if (document.getElementById("devolucionOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "devolucionOverlay";
  overlay.className = "venta-form-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" style="margin-bottom:0.25rem">Reportar devolución</h3>
        <p class="devolucion-prenda-info" id="devolucionPrendaInfo"></p>
        <form id="devolucionForm" class="cliente-form">
          <div class="form-group">
            <label class="form-label" for="fMotivo">Motivo</label>
            <select class="form-select" id="fMotivo" name="motivo" required>
              <option value="">Selecciona un motivo…</option>
              <option value="no_encontre_clienta">No encontré clienta</option>
              <option value="defecto">Defecto</option>
              <option value="otro">Otro</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="fNota">Nota adicional (opcional)</label>
            <textarea class="form-textarea" id="fNota" name="nota" placeholder="Describe el problema…"></textarea>
          </div>
          <button type="submit" class="btn-save-cliente">Enviar solicitud</button>
        </form>
        <div class="devolucion-confirmacion" id="devolucionConfirmacion">
          <span class="devolucion-check" aria-hidden="true">✅</span>
          <p class="devolucion-msg">Tu solicitud fue enviada, ZETINA te contactará por WhatsApp para coordinar el envío</p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));

  overlay.querySelector("#devolucionForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Enviando…";

    const formData = new FormData(e.target);
    const prendaId = overlay.dataset.prendaId;
    const motivo = formData.get("motivo");
    const nota = formData.get("nota") || null;

    // Construir mensaje WA antes del await para tenerlo listo siempre
    const p = inventario.find(x => x.id === prendaId);
    const motivoLabel = { no_encontre_clienta: "No encontré clienta", defecto: "Defecto", otro: "Otro" }[motivo] || motivo;
    const waTexto = [
      `Hola ZETINA, quiero reportar una devolución:`,
      `Vendedora: ${perfil.nombre}`,
      `ID prenda: ${formatZtId(prendaId)}`,
      `Prenda: ${p ? p.nombre : prendaId}`,
      `Motivo: ${motivoLabel}`,
      nota ? `Nota: ${nota}` : null,
    ].filter(Boolean).join("\n");
    const waUrl = `https://wa.me/525579346962?text=${encodeURIComponent(waTexto)}`;

    // Guardar en Supabase (error no bloquea el flujo)
    const payload = {
      prenda_id:    prendaId,
      vendedora_id: VENDEDORA_ID,
      motivo,
      nota,
      estado:       "Pendiente",
    };
    console.log('[devolucion] payload:', payload);
    const { data: devData, error } = await db.from("devoluciones").insert([payload]).select();
    console.log('[devolucion] respuesta Supabase — data:', devData, '| error:', error);
    if (error) console.error('[devolucion] error completo:', JSON.stringify(error));

    btn.disabled = false;
    btn.textContent = "Enviar solicitud";

    if (!error && !devoluciones.includes(prendaId)) devoluciones.push(prendaId);
    if (!error) { renderMisPrendas(); actualizarStats('devolucion'); }

    // Abrir WhatsApp siempre, haya o no error en Supabase
    e.target.reset();
    overlay.querySelector("#devolucionForm").style.display = "none";
    overlay.querySelector("#devolucionConfirmacion").style.display = "flex";
    window.location.href = waUrl;
  });
}

function openDevolucionForm(prendaId) {
  const overlay = document.getElementById("devolucionOverlay");
  overlay.dataset.prendaId = prendaId;
  const p = inventario.find(x => x.id === prendaId);
  document.getElementById("devolucionPrendaInfo").textContent = p ? `${p.emoji} ${p.nombre} — ${p.marca}` : "";
  overlay.querySelector("#devolucionForm").style.display = "";
  overlay.querySelector("#devolucionConfirmacion").style.display = "none";
  overlay.querySelector("#fMotivo").value = "";
  overlay.querySelector("#fNota").value = "";
  overlay.classList.add("open");
}

// ── Sheet: Prestada ─────────────────────────────────────────────────────────

function renderPrestadaClientasList(overlay, query) {
  const list = overlay.querySelector("#prestadaClientesList");
  if (!clientes.length) {
    list.innerHTML = `<p class="vendida-empty">No tienes clientas registradas.<br>
      <a class="vendida-empty-link" href="#clientes">Ir a Clientes →</a></p>`;
    list.querySelector(".vendida-empty-link").addEventListener("click", () => overlay.classList.remove("open"));
    return;
  }
  const filtered = query
    ? clientes.filter(c => c.nombre.toLowerCase().includes(query))
    : clientes;
  if (!filtered.length) {
    list.innerHTML = `<p class="vendida-empty">Sin resultados</p>`;
    return;
  }
  list.innerHTML = filtered.map(c => {
    const pal = avatarPalette(c.id);
    return `<button class="vendida-cliente-item prestada-cliente-item" data-cliente-id="${c.id}">
      <div class="vendida-cliente-avatar" style="background:${pal.bg};color:${pal.color}">${iniciales(c.nombre)}</div>
      <span class="vendida-cliente-nombre">${c.nombre}</span>
    </button>`;
  }).join("");
}

function createPrestadaSheet() {
  if (document.getElementById("prestadaOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "prestadaOverlay";
  overlay.className = "venta-form-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="vendida-sheet-title" id="prestadaTitulo"></h3>
        <input class="search-input vendida-busqueda" id="prestadaBusqueda" type="search"
               placeholder="Buscar clienta…" autocomplete="off" autocorrect="off" spellcheck="false">
        <div class="vendida-clientes-list" id="prestadaClientesList"></div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.querySelector("#prestadaBusqueda").addEventListener("input", (e) => {
    renderPrestadaClientasList(overlay, e.target.value.trim().toLowerCase());
  });

  overlay.querySelector("#prestadaClientesList").addEventListener("click", async (e) => {
    const item = e.target.closest(".prestada-cliente-item");
    if (!item || item.disabled) return;
    const c = clientes.find(x => x.id === item.dataset.clienteId);
    const p = inventario.find(x => x.id === overlay.dataset.prendaId);

    console.log("[prestar] clienta seleccionada:", c);
    console.log("[prestar] prenda:", p);

    if (!c || !p) {
      console.error("[prestar] c o p es null:", { clienteId: item.dataset.clienteId, prendaId: overlay.dataset.prendaId, c, p });
      showToast("Error: datos incompletos. Cierra y vuelve a intentar.");
      return;
    }

    item.disabled = true;

    const prestamoPayload = {
      vendedora_id: VENDEDORA_ID,
      prenda_id:    p.id,
      clienta_id:   c.id,
      estado:       'activo',
    };
    console.log("[prestar] payload:", prestamoPayload);

    try {
      const { data: pr, error: pe } = await db.from("prestamos").insert([prestamoPayload]).select().single();
      if (pe) {
        console.error("[prestar] error insert prestamos:", pe.message, "| code:", pe.code, "| details:", pe.details, "| hint:", pe.hint);
        console.error("[prestar] error completo:", JSON.stringify(pe));
        alert("Error: " + pe.message + " | code: " + pe.code);
        throw pe;
      }

      const { error: ie } = await db.from("inventario_vendedoras").update({ estado: 'prestado' }).eq("id", p.invId);
      if (ie) {
        console.error("[prestar] error update inventario:", ie.message, "| code:", ie.code, "| details:", ie.details);
        throw ie;
      }

      if (pr) prestamos.push({ id: pr.id, prenda_id: p.id, clienta_id: c.id });
      const inv = inventario.find(x => x.invId === p.invId);
      if (inv) inv.estado = 'prestado';

      overlay.classList.remove("open");
      renderMisPrendas();
      showToast("¡Prenda registrada como prestada!");
    } catch (err) {
      console.error("[prestar] excepción:", err?.message || err);
      console.error("[prestar] error completo:", JSON.stringify(err));
      item.disabled = false;
      // alert temporal para diagnóstico — revertir a showToast una vez identificado el error
      alert("Error: " + (err?.message || "desconocido") + " | code: " + (err?.code || "?"));
    }
  });
}

function openPrestadaSheet(prendaId) {
  createPrestadaSheet();
  const overlay = document.getElementById("prestadaOverlay");
  const p = inventario.find(x => x.id === prendaId);
  if (!p) return;
  overlay.dataset.prendaId = prendaId;
  overlay.querySelector("#prestadaTitulo").textContent = `¿A quién le prestas ${p.nombre}?`;
  overlay.querySelector("#prestadaBusqueda").value = "";
  renderPrestadaClientasList(overlay, "");
  overlay.classList.add("open");
}

async function marcarDevuelta(prestamoId, invId) {
  if (!confirm("¿Confirmas que te devolvieron la prenda?")) return;

  const prestamo = prestamos.find(x => x.id === prestamoId);
  console.log("[devolucion prestamo] prestamoId:", prestamoId, "| invId:", invId, "| prestamo:", prestamo, "| VENDEDORA_ID:", VENDEDORA_ID);

  // Paso 1: UPDATE prestamos
  const { data: r1, error: pe } = await db.from("prestamos")
    .update({ estado: 'devuelto', fecha_devolucion: new Date().toISOString() })
    .eq("id", prestamoId)
    .eq("estado", "activo")
    .select();
  console.log("[devolucion prestamo] resultado UPDATE prestamos:", r1, "| error:", pe);
  if (pe) { console.error("[devolucion prestamo] error en prestamos:", pe); showToast("Error al actualizar préstamo."); return; }

  // Paso 2: UPDATE inventario_vendedoras por prenda_id + vendedora_id
  const prendaId = prestamo?.prenda_id;
  console.log("[devolucion prestamo] UPDATE inventario — prenda_id:", prendaId, "| vendedora_id:", VENDEDORA_ID);

  // Si la prenda ya tiene una venta en el ciclo actual, no regresa a 'activo': queda como vendida
  if (prendaId && await ventaEnCicloActual(prendaId)) {
    await marcarInventarioVendido(prendaId, 'devolucion prestamo');
    prestamos = prestamos.filter(p => p.id !== prestamoId);
    inventario = inventario.filter(x => x.id !== prendaId);
    renderMisPrendas();
    showToast("Esta prenda ya tiene una venta registrada; quedó como vendida", 6000);
    return;
  }

  const { data: r2, error: ie } = await db.from("inventario_vendedoras")
    .update({ estado: 'activo' })
    .eq("prenda_id", prendaId)
    .eq("vendedora_id", VENDEDORA_ID)
    .eq("estado", "prestado")
    .select();
  console.log("[devolucion prestamo] resultado UPDATE inventario_vendedoras:", r2, "| error:", ie);
  if (ie) { console.error("[devolucion prestamo] error en inventario:", ie); showToast("Error al actualizar inventario."); return; }

  // Datos para el registro de interacción (antes de mutar el estado local)
  const clientaId  = prestamo?.clienta_id || null;
  const invPrenda  = inventario.find(x => x.invId === invId);
  const nombrePren = invPrenda ? invPrenda.nombre : '';

  // Actualizar estado local
  prestamos = prestamos.filter(p => p.id !== prestamoId);
  const inv = inventario.find(x => x.invId === invId);
  if (inv) inv.estado = 'activo';
  renderMisPrendas();
  showToast("¡Prenda marcada como devuelta!");

  // Registrar qué pasó con la prenda prestada
  openIntentoDevuelta(prendaId, nombrePren, clientaId);
}

// ── Mini-sheet: WhatsApp post-venta ─────────────────────────────────────────

function showVentaWhatsAppSheet(c, p, precioVenta) {
  let overlay = document.getElementById("ventaWaOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "ventaWaOverlay";
    overlay.className = "venta-wa-overlay";
    overlay.innerHTML = `
      <div class="venta-wa-sheet">
        <div class="sheet-drag-handle"></div>
        <div class="venta-wa-body">
          <p class="venta-wa-msg" id="ventaWaMsg"></p>
          <a class="btn-venta-wa" id="ventaWaBtn" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" width="18" height="18"><path d="${WA_PATH}"/></svg>
            Enviar WhatsApp
          </a>
          <button class="btn-venta-wa-skip" id="ventaWaSkip">Ahora no</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });
    overlay.querySelector("#ventaWaSkip").addEventListener("click", () => overlay.classList.remove("open"));
    overlay.querySelector("#ventaWaBtn").addEventListener("click", () => {
      setTimeout(() => overlay.classList.remove("open"), 300);
    });
  }

  overlay.querySelector("#ventaWaMsg").textContent =
    `¡Venta registrada! ¿Quieres enviarle un mensaje a ${c.nombre}?`;

  const tel = (c.telefono || "").replace(/\D/g, "");
  const waBtn = overlay.querySelector("#ventaWaBtn");
  if (tel) {
    const numero = tel.startsWith('521') ? tel : tel.startsWith('52') ? '521' + tel.slice(2) : '521' + tel;
    const nombrePrenda = p.nombre || p.numero || 'la prenda';
    const mensaje = encodeURIComponent(`Hola ${c.nombre}, te confirmo que te quedas con ${nombrePrenda} con un precio de ${formatPeso(precioVenta)}. Cualquier duda estoy al pendiente 🙏`);
    waBtn.href = `https://wa.me/${numero}?text=${mensaje}`;
    waBtn.style.display = "";
  } else {
    waBtn.style.display = "none";
  }

  overlay.classList.add("open");
}

// ── Sheet: Vendida ──────────────────────────────────────────────────────────

function renderVendidaClientasList(overlay, query) {
  const list = overlay.querySelector("#vendidaClientesList");
  if (!clientes.length) {
    list.innerHTML = `<p class="vendida-empty">No tienes clientas registradas.<br>
      <a class="vendida-empty-link" href="#clientes">Ir a Clientes →</a></p>`;
    list.querySelector(".vendida-empty-link").addEventListener("click", () => overlay.classList.remove("open"));
    return;
  }
  const filtered = query
    ? clientes.filter(c => c.nombre.toLowerCase().includes(query))
    : clientes;
  if (!filtered.length) {
    list.innerHTML = `<p class="vendida-empty">Sin resultados</p>`;
    return;
  }
  list.innerHTML = filtered.map(c => {
    const pal = avatarPalette(c.id);
    return `<button class="vendida-cliente-item" data-cliente-id="${c.id}">
      <div class="vendida-cliente-avatar" style="background:${pal.bg};color:${pal.color}">${iniciales(c.nombre)}</div>
      <span class="vendida-cliente-nombre">${c.nombre}</span>
    </button>`;
  }).join("");
}

function createVendidaSheet() {
  if (document.getElementById("vendidaOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "vendidaOverlay";
  overlay.className = "venta-form-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div class="sheet-body" id="vendidaStep1">
        <h3 class="vendida-sheet-title" id="vendidaTitulo"></h3>
        <input class="search-input vendida-busqueda" id="vendidaBusqueda" type="search"
               placeholder="Buscar clienta…" autocomplete="off" autocorrect="off" spellcheck="false">
        <div class="vendida-clientes-list" id="vendidaClientesList"></div>
      </div>

      <div class="sheet-body" id="vendidaStep2" hidden>
        <button class="vendida-back-btn" id="vendidaBack">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="16" height="16"><polyline points="15 18 9 12 15 6"/></svg>
          Volver
        </button>
        <div class="vendida-resumen" id="vendidaResumen"></div>
        <div class="form-group" style="margin-top:1rem">
          <label class="form-label" for="vendidaPrecio">Precio de venta</label>
          <input class="form-input" type="number" id="vendidaPrecio" min="0" step="1" inputmode="numeric">
        </div>
        <button class="btn-confirmar-venta" id="vendidaConfirmar">Confirmar venta</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));

  overlay.querySelector("#vendidaBusqueda").addEventListener("input", (e) => {
    renderVendidaClientasList(overlay, e.target.value.trim().toLowerCase());
  });

  overlay.querySelector("#vendidaClientesList").addEventListener("click", (e) => {
    const item = e.target.closest(".vendida-cliente-item");
    if (!item) return;
    const c = clientes.find(x => x.id === item.dataset.clienteId);
    const p = inventario.find(x => x.id === overlay.dataset.prendaId);
    if (!c || !p) return;
    overlay.dataset.clienteId = c.id;
    const pal = avatarPalette(c.id);
    overlay.querySelector("#vendidaResumen").innerHTML = `
      <div class="vendida-resumen-row">
        <div class="vendida-resumen-avatar" style="background:${pal.bg};color:${pal.color}">${iniciales(c.nombre)}</div>
        <div>
          <p class="vendida-resumen-clienta">${c.nombre}</p>
          <p class="vendida-resumen-prenda">${p.nombre} — ${p.marca}</p>
        </div>
      </div>`;
    overlay.querySelector("#vendidaPrecio").value = p.precioMax || "";
    overlay.querySelector("#vendidaStep1").hidden = true;
    overlay.querySelector("#vendidaStep2").hidden = false;
  });

  overlay.querySelector("#vendidaBack").addEventListener("click", () => {
    overlay.querySelector("#vendidaStep1").hidden = false;
    overlay.querySelector("#vendidaStep2").hidden = true;
  });

  overlay.querySelector("#vendidaConfirmar").addEventListener("click", async () => {
    const btn = overlay.querySelector("#vendidaConfirmar");

    // Deshabilitar inmediatamente para evitar doble clic
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "Registrando…";

    const p = inventario.find(x => x.id === overlay.dataset.prendaId);
    const c = clientes.find(x => x.id === overlay.dataset.clienteId);

    if (!p || !c) {
      console.error("[vendida] p o c es null:", { prendaId: overlay.dataset.prendaId, clienteId: overlay.dataset.clienteId, p, c });
      showToast("Error: datos incompletos. Cierra y vuelve a intentar.");
      btn.disabled = false;
      btn.textContent = "Confirmar venta";
      return;
    }

    const precioVenta = parseFloat(overlay.querySelector("#vendidaPrecio").value) || p.precioMax;

    try {
      // Dedup: solo bloquea si ya hay una venta de esta prenda en el ciclo actual
      if (await ventaEnCicloActual(p.id)) {
        showToast("Esta prenda ya tiene una venta registrada.");
        btn.disabled = false;
        btn.textContent = "Confirmar venta";
        return;
      }

      const ventaPayload = {
        vendedora_id:  VENDEDORA_ID,
        cliente_id:    c.id,
        prenda_id:     p.id,
        nombre_prenda: p.nombre || p.numero || '',
        marca:         p.marca,
        fecha:         new Date().toISOString().split("T")[0],
        monto:         precioVenta,
        estado:        "pendiente",
      };
      console.log("[vendida] payload ventas:", ventaPayload);
      console.log("[vendida] invId para borrar:", p.invId);

      const { error: ve } = await db.from("ventas").insert([ventaPayload]);
      if (ve) {
        console.error("[vendida] error insert ventas:", ve.message, "| code:", ve.code, "| details:", ve.details, "| hint:", ve.hint);
        throw ve;
      }

      // La venta ya quedó registrada: si falla el inventario no se borra la venta, solo se avisa.
      // Filtra por prenda + vendedora + estado (no por invId en memoria) y valida filas modificadas.
      const inventarioFallo = !(await marcarInventarioVendido(p.id, 'vendida'));

      inventario = inventario.filter(x => x.id !== p.id);
      overlay.classList.remove("open");
      renderMisPrendas();
      renderCobros();
      actualizarMedidasClienta(c.id, p);
      await registrarMedidasAprendidas(c.id, p);

      // Puntos: check compras BEFORE this sale was added to local state
      const comprasAnteriores = (c.compras || []).length;
      await actualizarStats('match_valido');
      if (comprasAnteriores > 0) {
        await actualizarStats('clienta_recurrente', { primeraVezRecurrente: comprasAnteriores === 1 });
      } else {
        await actualizarStats('clienta_nueva_con_venta');
      }

      showVentaWhatsAppSheet(c, p, precioVenta);

      // Al final para que ningún otro toast lo reemplace
      if (inventarioFallo) showToast(MSG_INVENTARIO_NO_ACTUALIZADO, 6000);
    } catch (err) {
      console.error("[vendida] excepción:", err?.message || err);
      btn.disabled = false;
      btn.textContent = "Confirmar venta";
      showToast(`Error: ${err?.message || "intenta de nuevo"}`);
    }
  });
}

function openVendidaSheet(prendaId) {
  createVendidaSheet();
  const overlay = document.getElementById("vendidaOverlay");
  const p = inventario.find(x => x.id === prendaId);
  if (!p) return;
  overlay.dataset.prendaId = prendaId;
  overlay.dataset.clienteId = "";
  overlay.querySelector("#vendidaTitulo").textContent = `¿A quién le vendiste ${p.nombre}?`;
  overlay.querySelector("#vendidaBusqueda").value = "";
  overlay.querySelector("#vendidaStep1").hidden = false;
  overlay.querySelector("#vendidaStep2").hidden = true;
  renderVendidaClientasList(overlay, "");
  overlay.classList.add("open");
}

// ── Matches de prendas con clientas ─────────────────────────────────────────

function _matchScore(prendaMedida, clientaVal) {
  if (clientaVal == null || prendaMedida == null) return null;
  const diff = Math.abs(clientaVal - prendaMedida);
  if (diff <= 2) return 'perfect';
  if (diff <= 5) return 'possible';
  return 'none';
}

function calcularMatchPrenda(prenda, clienta) {
  const pares = [
    { nombre: prenda.medida1Nombre, valor: prenda.medida1Valor },
    { nombre: prenda.medida2Nombre, valor: prenda.medida2Valor },
  ];
  let hasPerfect = false;
  let hasPossible = false;
  for (const { nombre, valor } of pares) {
    if (!nombre || valor == null) continue;
    const localField = _MEDIDA_LOCAL[nombre];
    if (!localField) continue;
    const score = _matchScore(valor, clienta[localField]);
    if (score === 'perfect') hasPerfect = true;
    else if (score === 'possible') hasPossible = true;
  }
  if (hasPerfect)  return 'perfect';
  if (hasPossible) return 'possible';
  return 'none';
}

function createMatchesSheet() {
  if (document.getElementById('matchesOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'matchesOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="matchesSheetBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
}

// Trae ventas o interacciones de toda la vendedora, con retry defensivo por prendas.color
async function _matchesFetch(tabla) {
  const idField = tabla === 'ventas' ? 'cliente_id' : 'clienta_id';
  const extra   = tabla === 'ventas' ? 'monto' : 'resultado';
  let res = await db.from(tabla)
    .select(`${idField}, ${extra}, prendas(marca, categoria, color, descripcion)`)
    .eq('vendedora_id', VENDEDORA_ID);
  if (res.error) {
    res = await db.from(tabla)
      .select(`${idField}, ${extra}, prendas(marca, categoria, descripcion)`)
      .eq('vendedora_id', VENDEDORA_ID);
  }
  return { rows: res.data || [], idField };
}

function _agruparPorCliente(rows, idField) {
  const m = new Map();
  rows.forEach(r => { const arr = m.get(r[idField]) || []; arr.push(r); m.set(r[idField], arr); });
  return m;
}

function _prefsClienta(ventasCli) {
  const marcas = new Map(), categorias = new Map(), colores = new Map();
  const montos = [];
  ventasCli.forEach(v => {
    const p = v.prendas || {};
    if (p.marca)     marcas.set(p.marca, (marcas.get(p.marca) || 0) + 1);
    if (p.categoria) categorias.set(p.categoria, (categorias.get(p.categoria) || 0) + 1);
    const col = _perfilColorDePrenda(p);
    if (col) colores.set(col, (colores.get(col) || 0) + 1);
    if (v.monto != null) montos.push(+v.monto);
  });
  return { marcas, categorias, colores, montos };
}

function _rechazosClienta(interCli) {
  const catsRech = new Set(), colsRech = new Set();
  interCli.filter(i => i.resultado !== 'compro').forEach(i => {
    const p = i.prendas || {};
    if (p.categoria) catsRech.add(p.categoria);
    const col = _perfilColorDePrenda(p);
    if (col) colsRech.add(col);
  });
  return { catsRech, colsRech };
}

function calcularScoreCompat(prenda, clienta, prefs, rech, medidasAprendidas) {
  const razones = [];

  // MEDIDAS (40) — medidas aprendidas de compras (medidas_clienta), prorrateado entre las comparables.
  // Confianza por confirmaciones: 1 → 1x, 2-3 → 1.2x, 4+ → 1.5x.
  // Las medidas además son filtro de entrada en openMatchesSheet (ver `comparables` y `tallaCompatible`).
  const fracs = [];
  let hayFull = false, hayPartial = false;
  _medidasDePrenda(prenda).forEach(m => {
    const aprendida = medidasAprendidas?.get(m.nombre);
    if (!aprendida || aprendida.valor == null) return;
    const peso = aprendida.confirmaciones >= 4 ? 1.5 : aprendida.confirmaciones >= 2 ? 1.2 : 1;
    const diff = Math.abs(aprendida.valor - m.valor);
    if (diff <= 2)      { fracs.push(1 * peso);   hayFull = true; }
    else if (diff <= 5) { fracs.push(0.5 * peso); hayPartial = true; }
    else                { fracs.push(0); }
  });
  const medidasScore = fracs.length ? (fracs.reduce((s, f) => s + f, 0) / fracs.length) * 40 : 0;
  if (hayFull)         razones.push('Talla confirmada ✅');
  else if (hayPartial) razones.push('Medidas cercanas 🟡');

  // CATEGORÍA (20)
  const catCount = prefs.categorias.get(prenda.categoria) || 0;
  let catScore = catCount >= 4 ? 20 : catCount >= 2 ? 15 : catCount === 1 ? 8 : 10;
  const catRechazada = prenda.categoria && rech.catsRech.has(prenda.categoria);
  if (catRechazada) { catScore -= 10; razones.push('Categoría que rechazó ⚠️'); }
  else if (catCount >= 4) razones.push('Categoría que suele comprar ✅');

  // COLOR (15)
  const prendaColor = _perfilColorDePrenda({ color: prenda.color, descripcion: prenda.descripcion });
  let colScore = 8;
  if (prendaColor) {
    const colCount = prefs.colores.get(prendaColor) || 0;
    colScore = colCount >= 4 ? 15 : colCount >= 1 ? 10 : 8;
    if (rech.colsRech.has(prendaColor)) { colScore -= 10; razones.push('Color rechazado antes ⚠️'); }
    else if (colCount >= 4) razones.push('Su color favorito ✅');
  }

  // PRECIO (15)
  let precioScore = 10;
  if (prefs.montos.length) {
    const maxHab = Math.max(...prefs.montos);
    const precio = prenda.precioMax || prenda.precioMin || 0;
    if (precio <= maxHab)            { precioScore = 15; razones.push('Dentro de su rango de precio ✅'); }
    else if (precio <= maxHab * 1.2) { precioScore = 8;  razones.push('Algo sobre su rango de precio 🟡'); }
    else                             { precioScore = 0;  razones.push('Sobre su rango de precio ⚠️'); }
  }

  // MARCA (10)
  const compróMarca = (prefs.marcas.get(prenda.marca) || 0) >= 1;
  const marcaScore = compróMarca ? 10 : 5;
  if (compróMarca) razones.push('Marca que ya compró ✅');

  const total = Math.max(0, Math.min(100, Math.round(medidasScore + catScore + colScore + precioScore + marcaScore)));
  // comparables: medidas aprendidas con el mismo nombre que las de la prenda
  // tallaCompatible: al menos una de ellas dentro de ±5 cm
  return { total, razones, comparables: fracs.length, tallaCompatible: hayFull || hayPartial };
}

function _clasifCompat(score) {
  if (score >= 80) return { emoji: '🟢', label: 'Match excelente',      clase: 'excelente' };
  if (score >= 60) return { emoji: '🟡', label: 'Match posible',        clase: 'posible' };
  if (score >= 40) return { emoji: '🟠', label: 'Match con reservas',   clase: 'reservas' };
  return             { emoji: '🔴', label: 'Poco probable',          clase: 'improbable' };
}

async function openMatchesSheet(prenda) {
  createMatchesSheet();
  const overlay = document.getElementById('matchesOverlay');
  const body    = document.getElementById('matchesSheetBody');
  body.innerHTML = `
    <h3 class="cart-title" style="margin-bottom:0.25rem">Ver matches</h3>
    <p class="cp-loading" style="color:#855AA2;text-align:center;padding:1.5rem 0">Calculando compatibilidad…</p>`;
  overlay.classList.add('open');

  const idsClientas = clientes.map(c => c.id);
  const [ventasRes, interRes, medidasRes] = await Promise.all([
    _matchesFetch('ventas'),
    _matchesFetch('interacciones_clienta'),
    idsClientas.length
      ? db.from('medidas_clienta').select('clienta_id, medida_nombre, medida_valor, confirmaciones').in('clienta_id', idsClientas)
      : Promise.resolve({ data: [] }),
  ]);
  if (medidasRes.error) console.warn('[matches] error medidas_clienta:', medidasRes.error.message);
  const ventasPorCli = _agruparPorCliente(ventasRes.rows, ventasRes.idField);
  const interPorCli  = _agruparPorCliente(interRes.rows,  interRes.idField);

  // clienta_id → Map(medida_nombre → { valor, confirmaciones })
  const medidasPorCli = new Map();
  (medidasRes.data || []).forEach(r => {
    const m = medidasPorCli.get(r.clienta_id) || new Map();
    m.set(r.medida_nombre, { valor: r.medida_valor != null ? +r.medida_valor : null, confirmaciones: +r.confirmaciones || 1 });
    medidasPorCli.set(r.clienta_id, m);
  });

  const evaluadas = clientes.map(c => {
    const prefs = _prefsClienta(ventasPorCli.get(c.id) || []);
    const rech  = _rechazosClienta(interPorCli.get(c.id) || []);
    const medidas = medidasPorCli.get(c.id);
    const { total, razones, comparables, tallaCompatible } = calcularScoreCompat(prenda, c, prefs, rech, medidas);
    // Cada compra con medidas suma 1 confirmación a cada medida de la prenda → el máximo ≈ compras con medidas
    const comprasMedidas = medidas ? Math.max(...[...medidas.values()].map(x => x.confirmaciones)) : 0;
    return { clienta: c, total, razones, comprasMedidas, comparables, tallaCompatible };
  });
  // Filtro de entrada: medida aprendida comparable y al menos una dentro de ±5 cm
  const compatibles = evaluadas.filter(x => x.comparables > 0 && x.tallaCompatible);
  const scoradas = compatibles
  .filter(x => x.total >= 40)
  // Empate de score: primero las clientas con medidas aprendidas
  .sort((a, b) => b.total - a.total || (b.comprasMedidas > 0) - (a.comprasMedidas > 0));

  const _msgSinMatches = () => {
    if (!evaluadas.some(x => x.comprasMedidas > 0)) return 'Aún no hay medidas registradas. Las medidas se aprenden automáticamente cuando registras ventas de prendas con medidas.';
    if (!compatibles.length) return 'Ninguna clienta tiene talla compatible con esta prenda.';
    return 'Ninguna clienta tiene alta compatibilidad con esta prenda por ahora.';
  };

  const buildRow = ({ clienta, total, razones, comprasMedidas }) => {
    const pal = avatarPalette(clienta.id);
    const cl  = _clasifCompat(total);
    return `
      <div class="match-score-item">
        <div class="match-score-head">
          <div class="match-avatar" style="background:${pal.bg};color:${pal.color}">${iniciales(clienta.nombre)}</div>
          <div class="match-score-info">
            <p class="match-nombre">${clienta.nombre}</p>
            <p class="match-clasif match-clasif--${cl.clase}">${cl.emoji} ${cl.label}</p>
            ${comprasMedidas ? `<p class="match-medidas-src">Medidas aprendidas de ${comprasMedidas} compra${comprasMedidas === 1 ? '' : 's'}</p>` : ''}
          </div>
          <span class="match-score-pct">${total}%</span>
        </div>
        ${razones.length ? `<div class="match-razones">${razones.slice(0, 3).map(r => `<span class="match-razon">${r}</span>`).join('')}</div>` : ''}
      </div>`;
  };

  body.innerHTML = `
    <h3 class="cart-title" style="margin-bottom:0.25rem">Ver matches</h3>
    <p class="matches-prenda-info">${prenda.nombre}${prenda.medida1Nombre ? ` · ${prenda.medida1Nombre} ${prenda.medida1Valor}cm` : ''}${prenda.medida2Nombre ? ` / ${prenda.medida2Nombre} ${prenda.medida2Valor}cm` : ''}</p>
    ${scoradas.length
      ? scoradas.map(buildRow).join('')
      : `<p class="matches-empty-msg">${_msgSinMatches()}</p>`}`;
}

// ── Vender prenda prestada ────────────────────────────────────────────────────

function createVenderPrestadaSheet() {
  if (document.getElementById('venderPrestadaOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'venderPrestadaOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-topbar">
        <h3 class="melaquedo-titulo">Confirmar venta</h3>
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" style="padding:0 1.25rem 2rem">
        <p class="vp-prenda-nombre" id="vpPrendaNombre"></p>
        <p class="vp-clienta-nombre" id="vpClientaNombre"></p>
        <div class="form-group" style="margin-top:1rem">
          <label class="form-label" for="vpPrecio">Precio de venta</label>
          <input class="form-input" type="number" id="vpPrecio" min="0" step="1" inputmode="numeric">
        </div>
        <button class="btn-confirmar-venta" id="vpConfirmar" style="margin-top:1.25rem">Confirmar venta</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));

  overlay.querySelector('#vpConfirmar').addEventListener('click', async () => {
    const btn       = overlay.querySelector('#vpConfirmar');
    if (btn.disabled) return; // guard doble clic
    const prendaId  = overlay.dataset.prendaId;
    const prestamoId = overlay.dataset.prestamoId;
    const invId     = overlay.dataset.invId;
    const p         = inventario.find(x => x.id === prendaId);
    const prestamo  = prestamos.find(x => x.id === prestamoId);
    const c         = clientes.find(x => x.id === prestamo?.clienta_id);
    const precio    = parseFloat(overlay.querySelector('#vpPrecio').value) || p?.precioMax || 0;

    if (!p || !c) { showToast('Error: datos incompletos.'); return; }

    btn.disabled = true;
    btn.textContent = 'Registrando…';

    try {
      // a) Cerrar préstamo
      const { error: pe } = await db.from('prestamos')
        .update({ estado: 'devuelto', fecha_devolucion: new Date().toISOString() })
        .eq('id', prestamoId);
      if (pe) throw pe;

      // b) Registrar venta
      const { error: ve } = await db.from('ventas').insert([{
        vendedora_id:  VENDEDORA_ID,
        cliente_id:    c.id,
        prenda_id:     p.id,
        nombre_prenda: p.nombre || p.numero || 'Prenda',
        marca:         p.marca || '',
        fecha:         new Date().toISOString().split('T')[0],
        monto:         precio,
        estado:        'pendiente',
      }]);
      if (ve) throw ve;

      // b2) Medidas aprendidas de la clienta
      await registrarMedidasAprendidas(c.id, p);

      // c) Marcar inventario como vendido (por prenda + vendedora + estado; valida filas modificadas)
      const inventarioFallo = !(await marcarInventarioVendido(prendaId, 'vender-prestada'));

      // d) Stats y logros
      const comprasAnteriores = (c.compras || []).length;
      await actualizarStats('match_valido');
      if (comprasAnteriores > 0) {
        await actualizarStats('clienta_recurrente', { primeraVezRecurrente: comprasAnteriores === 1 });
      } else {
        await actualizarStats('clienta_nueva_con_venta');
      }

      // e) Actualizar memoria y re-render
      inventario = inventario.filter(x => x.id !== prendaId);
      overlay.classList.remove('open');
      showToast(inventarioFallo ? MSG_INVENTARIO_NO_ACTUALIZADO : '¡Venta registrada! 🎉', inventarioFallo ? 6000 : 2800);
      renderMisPrendas();
      renderCobros();

      // f) WhatsApp
      const waMsg = `Hola ${c.nombre}, te confirmo que te quedas con ${p.nombre} con un precio de ${formatPeso(precio)}. Cualquier duda estoy al pendiente 🙏`;
      const tel   = (c.telefono || '').replace(/\D/g, '');
      const waUrl = `https://wa.me/52${tel}?text=${encodeURIComponent(waMsg)}`;
      window.location.href = waUrl;

    } catch (err) {
      console.error('[vender-prestada]', err);
      btn.disabled = false;
      btn.textContent = 'Confirmar venta';
      showToast(`Error: ${err?.message || 'intenta de nuevo'}`);
    }
  });
}

function openVenderPrestadaSheet(prendaId, prestamoId, invId) {
  createVenderPrestadaSheet();
  const overlay = document.getElementById('venderPrestadaOverlay');
  const p       = inventario.find(x => x.id === prendaId);
  const prestamo = prestamos.find(x => x.id === prestamoId);
  const c       = clientes.find(x => x.id === prestamo?.clienta_id);
  if (!p || !c) return;
  overlay.dataset.prendaId   = prendaId;
  overlay.dataset.prestamoId = prestamoId;
  overlay.dataset.invId      = invId;
  document.getElementById('vpPrendaNombre').textContent = `${p.emoji} ${p.nombre} — ${p.marca}`;
  document.getElementById('vpClientaNombre').textContent = `📦 En poder de: ${c.nombre}`;
  document.getElementById('vpPrecio').value = p.precioMax || '';
  overlay.classList.add('open');
}

// ── Registrar intento (interacción prenda-clienta) tras devolución ──────────

// No incluye 'compro': una venta se registra con el botón "Vender".
const INTENTO_RESULTADOS = [
  { valor: 'no_le_quedo',        label: 'No le quedó' },
  { valor: 'no_le_gusto_corte',  label: 'No le gustó el corte' },
  { valor: 'precio',             label: 'El precio no le funcionó' },
  { valor: 'no_es_su_estilo',    label: 'No es su estilo' },
  { valor: 'no_le_gusto_color',  label: 'No le gustó el color' },
  { valor: 'otro',               label: 'Otro motivo' },
];

function createIntentoSheet() {
  if (document.getElementById('intentoOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'intentoOverlay';
  overlay.className = 'venta-form-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" id="intentoTitulo" style="margin-bottom:1rem"></h3>
        <p class="form-label" style="margin-bottom:0.5rem">¿Qué pasó?</p>
        <div class="intento-chips" id="intentoChips">
          ${INTENTO_RESULTADOS.map(r => `<button type="button" class="intento-chip" data-resultado="${r.valor}">${r.label}</button>`).join('')}
        </div>
        <div class="intento-detalle" id="intentoDetalle" hidden>
          <p class="intento-detalle-ayuda">¿En qué falló? (opcional)</p>
          <div class="intento-detalle-fila">
            <span class="intento-detalle-label">Talla</span>
            <div class="intento-chips">
              <button type="button" class="intento-chip intento-chip--detalle" data-grupo="talla" data-detalle="chica">Chica</button>
              <button type="button" class="intento-chip intento-chip--detalle" data-grupo="talla" data-detalle="grande">Grande</button>
            </div>
          </div>
          <div class="intento-detalle-fila">
            <span class="intento-detalle-label">Largo</span>
            <div class="intento-chips">
              <button type="button" class="intento-chip intento-chip--detalle" data-grupo="largo" data-detalle="larga">Larga</button>
              <button type="button" class="intento-chip intento-chip--detalle" data-grupo="largo" data-detalle="corta">Corta</button>
            </div>
          </div>
        </div>
        <div class="form-group" style="margin-top:1rem">
          <label class="form-label" for="intentoNota">Nota (opcional)</label>
          <textarea class="form-textarea" id="intentoNota" placeholder="Observaciones…"></textarea>
        </div>
        <button class="btn-save-cliente" id="intentoGuardar">Guardar</button>
        <button class="btn-melaquedo-cancelar" id="intentoOmitir" style="width:100%;margin-top:0.5rem">Omitir</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.querySelector('#intentoOmitir').addEventListener('click', () => overlay.classList.remove('open'));

  overlay.querySelector('#intentoChips').addEventListener('click', e => {
    const chip = e.target.closest('.intento-chip');
    if (!chip) return;
    overlay.dataset.resultado = chip.dataset.resultado;
    overlay.querySelectorAll('#intentoChips .intento-chip').forEach(el =>
      el.classList.toggle('intento-chip--sel', el === chip));
    const detalle = overlay.querySelector('#intentoDetalle');
    const esNoLeQuedo = chip.dataset.resultado === 'no_le_quedo';
    detalle.hidden = !esNoLeQuedo;
    if (!esNoLeQuedo) detalle.querySelectorAll('.intento-chip--detalle').forEach(el => el.classList.remove('intento-chip--sel'));
  });

  // Detalle de "No le quedó": selección única por fila (Talla / Largo); tocar de nuevo la quita
  overlay.querySelector('#intentoDetalle').addEventListener('click', e => {
    const chip = e.target.closest('.intento-chip--detalle');
    if (!chip) return;
    const yaSel = chip.classList.contains('intento-chip--sel');
    overlay.querySelectorAll(`.intento-chip--detalle[data-grupo="${chip.dataset.grupo}"]`).forEach(el =>
      el.classList.remove('intento-chip--sel'));
    if (!yaSel) chip.classList.add('intento-chip--sel');
  });

  overlay.querySelector('#intentoGuardar').addEventListener('click', async () => {
    const btn = overlay.querySelector('#intentoGuardar');
    const clienteId = overlay.dataset.clienteId;
    const resultado = overlay.dataset.resultado;
    if (!resultado) { showToast('Selecciona qué pasó.'); return; }
    if (!clienteId) { overlay.classList.remove('open'); return; }

    btn.disabled = true;
    btn.textContent = 'Guardando…';

    const detalleTalla = resultado === 'no_le_quedo'
      ? [...overlay.querySelectorAll('#intentoDetalle .intento-chip--sel')].map(el => el.dataset.detalle)
      : [];

    const payload = {
      clienta_id:   clienteId,
      prenda_id:    overlay.dataset.prendaId,
      vendedora_id: VENDEDORA_ID,
      resultado,
      nota:         overlay.querySelector('#intentoNota').value.trim() || null,
      fecha:        new Date().toISOString().split('T')[0],
      detalle_talla: detalleTalla.length ? detalleTalla : null,
    };
    const { error } = await db.from('interacciones_clienta').insert([payload]);

    btn.disabled = false;
    btn.textContent = 'Guardar';

    if (error) { console.error('[intento] error:', error); showToast('Error al registrar el intento.'); return; }

    overlay.classList.remove('open');
    showToast('¡Intento registrado!');
  });
}

function openIntentoDevuelta(prendaId, nombre, clienteId) {
  createIntentoSheet();
  const overlay = document.getElementById('intentoOverlay');
  overlay.dataset.prendaId  = prendaId;
  overlay.dataset.clienteId = clienteId || '';
  overlay.dataset.resultado = '';
  overlay.querySelector('#intentoTitulo').textContent = `¿Qué pasó con ${nombre}?`;
  overlay.querySelector('#intentoNota').value = '';
  overlay.querySelectorAll('.intento-chip').forEach(el => el.classList.remove('intento-chip--sel'));
  overlay.querySelector('#intentoDetalle').hidden = true;
  overlay.classList.add('open');
}

// ── Me la quedo ──────────────────────────────────────────────────────────────

function createMeLaQuedoSheet() {
  if (document.getElementById('meLaQuedoOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'meLaQuedoOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-body" style="padding:1.5rem 1.25rem 2rem">
        <h3 class="melaquedo-titulo">¿Me la quedo?</h3>
        <p class="melaquedo-prenda" id="meLaQuedoPrendaNombre"></p>
        <p class="melaquedo-desc">¿Deseas registrar esta prenda como compra personal? Esta acción retirará la prenda de tu inventario comercial y la agregará a tu historial de compras personales.</p>
        <p class="melaquedo-nota">Esta acción no contará como Match.</p>
        <div class="melaquedo-actions">
          <button class="btn-melaquedo-cancelar" id="btnMeLaQuedoCancelar">Cancelar</button>
          <button class="btn-melaquedo-confirmar" id="btnMeLaQuedoConfirmar">Confirmar</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
  overlay.querySelector('#btnMeLaQuedoCancelar').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.querySelector('#btnMeLaQuedoConfirmar').addEventListener('click', async () => {
    const btn   = overlay.querySelector('#btnMeLaQuedoConfirmar');
    const invId = overlay.dataset.invId;
    btn.disabled = true;
    btn.textContent = 'Guardando…';

    const { error: e1 } = await db.from('inventario_vendedoras')
      .update({ estado: 'personal' }).eq('id', invId);
    if (e1) { console.error('[melaquedo] error inventario:', e1); btn.disabled = false; btn.textContent = 'Confirmar'; return; }

    // Incrementar compras_personales en visionaria_stats
    await ensureVisionariaStats();
    const nuevasCompras = (visionariaStats.compras_personales || 0) + 1;
    const { error: e2 } = await db.from('visionaria_stats')
      .update({ compras_personales: nuevasCompras }).eq('vendedora_id', VENDEDORA_ID);
    if (!e2) visionariaStats.compras_personales = nuevasCompras;

    overlay.classList.remove('open');
    showToast('¡Prenda registrada como compra personal! 🛍️');

    // Quitar de inventario en memoria y re-renderizar
    inventario = inventario.filter(p => p.invId !== invId);
    renderMisPrendas();
    verificarLogros();

    btn.disabled = false;
    btn.textContent = 'Confirmar';
  });
}

function openMeLaQuedo(invId, nombre) {
  createMeLaQuedoSheet();
  const overlay = document.getElementById('meLaQuedoOverlay');
  overlay.dataset.invId = invId;
  document.getElementById('meLaQuedoPrendaNombre').textContent = nombre;
  overlay.classList.add('open');
}

function createDetalleVendidaSheet() {
  if (document.getElementById('detalleVendidaOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'detalleVendidaOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-body" style="padding:1.5rem 1.25rem 2rem">
        <h3 class="melaquedo-titulo">Detalle de venta</h3>
        <div id="detalleVendidaBody"></div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
}

async function openDetalleVendida(prendaId) {
  createDetalleVendidaSheet();
  const overlay = document.getElementById('detalleVendidaOverlay');
  const body    = document.getElementById('detalleVendidaBody');
  body.innerHTML = `<p class="melaquedo-desc">Cargando…</p>`;
  overlay.classList.add('open');

  const { data, error } = await db.from('ventas')
    .select('cliente_id, monto, fecha')
    .eq('prenda_id', prendaId)
    .eq('vendedora_id', VENDEDORA_ID)
    .order('fecha', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    body.innerHTML = `<p class="melaquedo-desc">No se encontró el registro de venta.</p>`;
    return;
  }

  const clienta = clientes.find(c => c.id === data.cliente_id)?.nombre || '—';
  body.innerHTML = `
    <p class="melaquedo-prenda">Clienta: ${clienta}</p>
    <p class="melaquedo-desc">Precio de venta: ${formatPeso(data.monto || 0)}</p>
    <p class="melaquedo-desc">Fecha de venta: ${formatFecha(data.fecha)}</p>`;
}

// ── Render: Mis Prendas ─────────────────────────────────────────────────────

function buildInvCardClienteMode(p) {
  const fotos = p.fotos || [];
  const primeraFoto = fotos.find(f => f.url);
  return `
    <article class="inv-card inv-card--clienta" data-id="${p.id}">
      <div class="inv-card-img inv-card-img--clienta" style="background:${p.gradiente}"${fotos.length ? ` data-galeria-id="${p.id}"` : ''}>
        ${primeraFoto
          ? `<img class="inv-card-foto" src="${primeraFoto.url}" alt="${p.nombre}" loading="lazy">`
          : `<span class="inv-card-emoji" aria-hidden="true">${p.emoji}</span>`}
      </div>
      <div class="inv-card-body inv-card-body--clienta">
        <div class="clienta-nombre-row">
          <p class="inv-card-nombre">${p.nombre}</p>
          <button class="btn-ojito" aria-label="Mostrar precio" aria-pressed="false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <span class="talla-chip-clienta">Talla ${p.tallaReal || '—'}</span>
        <p class="clienta-precio" hidden>${formatPeso(p.precioMax)}</p>
      </div>
    </article>`;
}

function aplicarModoClientaPrendasUI(activo) {
  modoClientaPrendasActivo = activo;

  document.querySelector('.bottom-nav').style.display = activo ? 'none' : '';
  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.style.display = activo ? 'none' : '';

  const btnToggle  = document.getElementById('btnModoClientaPrendas');
  const btnRefresh = document.getElementById('btnRefreshPrendas');
  const searchRow  = document.querySelector('#prendas .clientes-search-row');
  if (btnToggle)  { btnToggle.setAttribute('aria-pressed', String(activo)); btnToggle.classList.toggle('btn-modo-clienta--activo', activo); }
  if (btnRefresh) btnRefresh.hidden = activo;
  if (searchRow)  searchRow.hidden  = activo;

  const grid = document.getElementById('invGrid');
  if (!grid) return;
  grid.className = activo ? 'inv-grid inv-grid--clienta' : 'inv-grid';
  grid.innerHTML = activo
    ? inventario.map(buildInvCardClienteMode).join('') || `<p class="inv-empty">Sin prendas disponibles</p>`
    : inventario.map(buildInvCard).join('') || `<p class="inv-empty">Sin prendas disponibles</p>`;
}

function buildInvCard(p) {
  const fotos = p.fotos || [];
  const primeraFoto  = fotos.find(f => f.url);
  const pendiente    = devoluciones.includes(p.id);
  const prestamo     = prestamos.find(pr => pr.prenda_id === p.id);
  const isPrestada   = p.estado === 'prestado' || !!prestamo;
  const prestadaClientaNombre = isPrestada && prestamo
    ? (clientes.find(c => c.id === prestamo.clienta_id)?.nombre || '—')
    : null;

  return `
    ${(() => {
    const diasTranscurridos = p.fechaEntrega
      ? Math.floor((Date.now() - new Date(p.fechaEntrega).getTime()) / 86400000)
      : null;
    const diasRestantes = diasTranscurridos !== null ? 15 - diasTranscurridos : null;
    const mostrarAlerta = diasRestantes !== null && diasRestantes <= 5;
    const alertaClass   = diasRestantes <= 2 ? 'inv-tiempo-badge--urgente' : 'inv-tiempo-badge--aviso';
    const alertaBadge   = mostrarAlerta
      ? `<span class="inv-tiempo-badge ${alertaClass}">⏰ ${Math.max(0, diasRestantes)}d</span>`
      : '';
    return `
    <article class="inv-card" data-id="${p.id}" role="button" tabindex="0">
      <div class="inv-card-img" style="background:${p.gradiente}"${fotos.length ? ` data-galeria-id="${p.id}"` : ''}>
        ${primeraFoto
          ? `<img class="inv-card-foto" src="${primeraFoto.url}" alt="${p.nombre}" loading="lazy">`
          : `<span class="inv-card-emoji" aria-hidden="true">${p.emoji}</span>`}
        ${isPrestada ? `<span class="inv-prestada-badge">Prestada · ${prestadaClientaNombre}</span>` : (p.estado === 'vendido' ? `<span class="inv-prestada-badge">Vendida</span>` : "")}
        ${pendiente ? `<span class="inv-devolucion-badge">Devolución pendiente</span>` : ""}
        ${alertaBadge}
      </div>`;
  })()}
      <div class="inv-card-body">
        <p class="inv-card-id">${p.numero || formatZtId(p.id)}</p>
        <p class="inv-card-nombre">${p.nombre}</p>
        <p class="inv-card-marca">${p.marca}</p>
        <div class="inv-tallas">
          <span class="inv-talla-chip">Etq&nbsp;<strong>${p.tallaEtiqueta}</strong></span>
          <span class="inv-talla-chip">Real&nbsp;<strong>${p.tallaReal}</strong></span>
        </div>
        <p class="inv-precio-rango">${formatPeso(p.precioVendedora)}</p>
        <p class="inv-precio-rango-venta">Venta: ${formatPeso(p.precioMin)} – ${formatPeso(p.precioMax)}</p>

        <div class="inv-btn-stack">
          ${p.estado === 'vendido'
            ? `<button class="inv-btn inv-btn--ver-detalle" data-detalle-vendida="${p.id}">Ver detalle</button>
               <button class="inv-btn inv-btn--regresar" data-regresar-id="${p.id}" data-inv-id="${p.invId}">Regresar al stock</button>`
            : `<button class="inv-btn inv-btn--desc" data-info="${p.id}">Cómo vender</button>
               ${isPrestada
                 ? `<button class="inv-btn inv-btn--vendida" data-vender-prestada-id="${p.id}" data-prestamo-id="${prestamo?.id}" data-inv-id="${p.invId}">Vender</button>
                    <button class="inv-btn inv-btn--devolver" data-prestamo-id="${prestamo?.id}" data-inv-id="${p.invId}">Devuelta</button>`
                 : `<button class="inv-btn inv-btn--vendida" data-vendida-id="${p.id}">Vender</button>
                    <button class="inv-btn inv-btn--prestar" data-prestada-id="${p.id}">Prestar</button>
                    ${!pendiente ? `<button class="inv-btn inv-btn--melaquedo" data-inv-id="${p.invId}" data-prenda-id="${p.id}" data-nombre="${p.nombre}">Me la quedo</button>` : ''}`}`}
        </div>

        ${(p.estado !== 'vendido' && (p.medida1Valor || p.medida2Valor)) ? `
        <button class="btn-inv-matches" data-matches-id="${p.id}" aria-label="Ver matches">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" width="12" height="12"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          Ver matches
        </button>` : ''}

        ${p.estado !== 'vendido' ? `
        <div class="inv-card-secondary-actions">
          ${!isPrestada && !pendiente ? `<button class="btn-inv-devolucion" data-devolucion="${p.id}">Devolución</button>` : ""}
          <button class="btn-inv-eliminar" data-inv-id="${p.invId}" data-prenda-id="${p.id}">Eliminar</button>
        </div>` : ''}
      </div>
    </article>`;
}

function renderMisPrendas() {
  const container = document.querySelector("#prendas .view-content");

  const renderGrid = (items) => items.length
    ? items.map(buildInvCard).join("")
    : `<p class="inv-empty">Sin prendas disponibles</p>`;

  container.innerHTML = `
    <div class="catalog-header">
      <div class="catalog-header-row">
        <h2 class="catalog-title">Mis Prendas</h2>
        <div class="header-actions">
          <button class="btn-refresh" id="btnRefreshPrendas" aria-label="Actualizar prendas"${modoClientaPrendasActivo ? ' hidden' : ''}>${REFRESH_SVG}</button>
        </div>
      </div>
      <div class="catalog-header-row2">
        <p class="catalog-subtitle">${inventario.length} prenda${inventario.length !== 1 ? "s" : ""} disponible${inventario.length !== 1 ? "s" : ""}</p>
        <button class="btn-modo-clienta${modoClientaPrendasActivo ? ' btn-modo-clienta--activo' : ''}" id="btnModoClientaPrendas" aria-pressed="${modoClientaPrendasActivo}">
          <span class="modo-clienta-track"><span class="modo-clienta-thumb"></span></span>
          <span class="modo-clienta-label">Modo Clienta</span>
        </button>
        <button class="btn-ver-vendidas${verVendidasActivo ? ' btn-ver-vendidas--activo' : ''}" id="btnVerVendidas" aria-pressed="${verVendidasActivo}">
          <span class="modo-clienta-track"><span class="modo-clienta-thumb"></span></span>
          <span class="modo-clienta-label">Ver vendidas</span>
        </button>
      </div>
    </div>
    <div class="clientes-search-row"${modoClientaPrendasActivo ? ' hidden' : ''}>
      <input class="search-input" id="prendasBusqueda" type="search"
             placeholder="Buscar por ID, nombre o marca…" autocomplete="off"
             autocorrect="off" spellcheck="false">
    </div>
    <div class="inv-grid${modoClientaPrendasActivo ? ' inv-grid--clienta' : ''}" id="invGrid">${modoClientaPrendasActivo ? inventario.map(buildInvCardClienteMode).join('') || `<p class="inv-empty">Sin prendas disponibles</p>` : renderGrid(inventario)}</div>`;

  attachRefreshBtn('btnRefreshPrendas',
    () => Promise.all([loadInventario(), loadPrestamos(), loadDevoluciones()]),
    renderMisPrendas);

  container.querySelector('#btnModoClientaPrendas').addEventListener('click', () => {
    aplicarModoClientaPrendasUI(!modoClientaPrendasActivo);
  });

  container.querySelector('#btnVerVendidas').addEventListener('click', async () => {
    verVendidasActivo = !verVendidasActivo;
    await loadInventario();
    renderMisPrendas();
  });

  container.querySelector("#prendasBusqueda")?.addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    const filtradas = q
      ? inventario.filter((p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.marca.toLowerCase().includes(q) ||
          formatZtId(p.id).toLowerCase().includes(q))
      : inventario;
    container.querySelector("#invGrid").innerHTML = renderGrid(filtradas);
  });

  container.onclick = (e) => {
    // Ojito: toggle precio individual en Modo Clienta
    const ojitoBtn = e.target.closest(".btn-ojito");
    if (ojitoBtn) {
      const card     = ojitoBtn.closest(".inv-card--clienta");
      const precioEl = card?.querySelector(".clienta-precio");
      if (precioEl) {
        const visible = !precioEl.hidden;
        precioEl.hidden = visible;
        ojitoBtn.setAttribute("aria-pressed", String(!visible));
        ojitoBtn.classList.toggle("btn-ojito--activo", !visible);
      }
      return;
    }

    // En Modo Clienta: solo galería responde
    if (modoClientaPrendasActivo) {
      const imgDiv = e.target.closest(".inv-card-img[data-galeria-id]");
      if (imgDiv) openGaleria(imgDiv.dataset.galeriaId);
      return;
    }

    const imgDiv = e.target.closest(".inv-card-img[data-galeria-id]");
    if (imgDiv) { openGaleria(imgDiv.dataset.galeriaId); return; }

    // Prendas vendidas: Ver detalle / Regresar al stock
    const detalleVendidaBtn = e.target.closest("[data-detalle-vendida]");
    if (detalleVendidaBtn) { openDetalleVendida(detalleVendidaBtn.dataset.detalleVendida); return; }
    const regresarBtn = e.target.closest("[data-regresar-id]");
    if (regresarBtn) {
      if (!confirm("¿Regresar esta prenda a tu inventario? Esto cancelará la venta registrada.")) return;
      const prendaId = regresarBtn.dataset.regresarId;
      const invId    = regresarBtn.dataset.invId;
      regresarBtn.disabled = true;
      (async () => {
        const { error: e1 } = await db.from('inventario_vendedoras').update({ estado: 'activo' }).eq('id', invId);
        if (e1) { console.error('[regresar] inventario:', e1); regresarBtn.disabled = false; showToast('Error al regresar la prenda.'); return; }
        const { error: e2 } = await db.from('ventas').delete().eq('prenda_id', prendaId).eq('vendedora_id', VENDEDORA_ID);
        if (e2) { console.error('[regresar] ventas:', e2); }
        clientes.forEach(c => { c.compras = (c.compras || []).filter(v => v.prendaId !== prendaId); });
        inventario = inventario.filter(p => p.invId !== invId);
        showToast('Prenda regresada a tu inventario');
        await loadInventario();
        renderMisPrendas();
      })();
      return;
    }

    const infoBtn = e.target.closest(".btn-inv-info, .inv-btn--desc");
    if (infoBtn) {
      const p = inventario.find((x) => x.id === (infoBtn.dataset.info || infoBtn.closest('.inv-card')?.dataset.id));
      if (p) openPrendaDetalle(p, true);
      return;
    }
    const matchesBtn = e.target.closest(".btn-inv-matches");
    if (matchesBtn) {
      const p = inventario.find(x => x.id === matchesBtn.dataset.matchesId);
      if (p) openMatchesSheet(p);
      return;
    }
    const vendidaBtn = e.target.closest(".btn-inv-vendida, .inv-btn--vendida");
    if (vendidaBtn) {
      if (vendidaBtn.dataset.venderPrestadaId) {
        openVenderPrestadaSheet(vendidaBtn.dataset.venderPrestadaId, vendidaBtn.dataset.prestamoId, vendidaBtn.dataset.invId);
      } else {
        openVendidaSheet(vendidaBtn.dataset.vendidaId);
      }
      return;
    }
    const prestadaBtn = e.target.closest(".btn-inv-prestada, .inv-btn--prestar");
    if (prestadaBtn) { openPrestadaSheet(prestadaBtn.dataset.prestadaId); return; }
    const devolverBtn = e.target.closest(".btn-inv-devolver, .inv-btn--devolver");
    if (devolverBtn) { marcarDevuelta(devolverBtn.dataset.prestamoId, devolverBtn.dataset.invId); return; }
    const mlqBtn = e.target.closest(".btn-inv-melaquedo, .inv-btn--melaquedo");
    if (mlqBtn) { openMeLaQuedo(mlqBtn.dataset.invId, mlqBtn.dataset.nombre); return; }
    const devBtn = e.target.closest(".btn-inv-devolucion");
    if (devBtn) { openDevolucionForm(devBtn.dataset.devolucion); return; }
    const eliminarBtn = e.target.closest(".btn-inv-eliminar");
    if (eliminarBtn) {
      if (!confirm("¿Seguro que quieres eliminar esta prenda de tu inventario?")) return;
      const invId = eliminarBtn.dataset.invId;
      db.from('inventario_vendedoras').delete().eq('id', invId).then(({ error }) => {
        if (error) { console.error('eliminar prenda:', error.message); return; }
        inventario = inventario.filter((p) => p.invId !== invId);
        renderMisPrendas();
      });
      return;
    }
    const card = e.target.closest(".inv-card");
    if (!card) return;
    const p = inventario.find((x) => x.id === card.dataset.id);
    if (p) openPrendaDetalle(p, true);
  };
}

// ── Detalle de prenda (descripción) ─────────────────────────────────────────

function buildDescripcionSections(rawDesc) {
  const text = (rawDesc || '').trim();
  if (!text) return `<p class="pd-empty">Sin descripción disponible</p>`;

  // El admin guarda la descripción como JSON estructurado
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) {}

  if (parsed && typeof parsed === 'object') {
    const { por_que_vale, cliente_ideal, como_presentarla,
            general, material, composicion, cuidado, como_usar } = parsed;
    let html = '';

    if (por_que_vale) html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Por qué vale lo que cuesta</h4>
        <p class="pd-section-text">${por_que_vale.replace(/\n/g, '<br>')}</p>
      </div>`;

    if (cliente_ideal) html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Cliente ideal</h4>
        <p class="pd-section-text">${cliente_ideal.replace(/\n/g, '<br>')}</p>
      </div>`;

    if (como_presentarla) html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Cómo presentarla</h4>
        <p class="pd-section-text">${como_presentarla.replace(/\n/g, '<br>')}</p>
      </div>`;

    if (general) html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Descripción general</h4>
        <p class="pd-section-text">${general.replace(/\n/g, '<br>')}</p>
      </div>`;

    const fichaItems = [
      material    && { key: 'Material',    val: material },
      composicion && { key: 'Composición', val: composicion },
      cuidado     && { key: 'Cuidados',    val: cuidado },
    ].filter(Boolean);

    if (fichaItems.length) {
      const rows = fichaItems.map(({ key, val }) =>
        `<div class="pd-ficha-row"><span class="pd-ficha-key">${key}</span><span class="pd-ficha-val">${val}</span></div>`
      ).join('');
      html += `
        <div class="pd-section">
          <h4 class="pd-section-title">Ficha técnica</h4>
          <div class="pd-ficha">${rows}</div>
        </div>`;
    }

    if (como_usar) html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Cómo usar y combinar</h4>
        <p class="pd-section-text">${como_usar.replace(/\n/g, '<br>')}</p>
      </div>`;

    return html || `<div class="pd-section"><p class="pd-section-text">${text}</p></div>`;
  }

  // Fallback: texto libre — detectar marcadores si los hay
  const FICHA_RE = /^(material|composici[oó]n|cuidados?|instrucciones?|tela|tejido|lavado)\s*:/i;
  const USO_RE   = /^c[oó]mo\s+(usar|combinar|llevarlo?|usarlo?)/i;

  const lines    = text.split('\n');
  const hasFicha = lines.some(l => FICHA_RE.test(l.trim()));
  const hasUso   = lines.some(l => USO_RE.test(l.trim()));

  if (!hasFicha && !hasUso) {
    return `<div class="pd-section"><p class="pd-section-text">${text.replace(/\n/g, '<br>')}</p></div>`;
  }

  const general = [], ficha = [], uso = [];
  let mode = 'general';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (USO_RE.test(line)) {
      mode = 'uso';
      const afterColon = line.includes(':') ? line.slice(line.indexOf(':') + 1).trim() : '';
      if (afterColon) uso.push(afterColon);
    } else if (FICHA_RE.test(line)) {
      mode = 'ficha';
      ficha.push(line);
    } else if (mode === 'uso')   { uso.push(line);     }
    else if  (mode === 'ficha')  { ficha.push(line);   }
    else                         { general.push(line); }
  }

  let html = '';

  if (general.length) html += `
    <div class="pd-section">
      <h4 class="pd-section-title">Descripción general</h4>
      <p class="pd-section-text">${general.join('<br>')}</p>
    </div>`;

  if (ficha.length) {
    const rows = ficha.map(line => {
      const idx = line.indexOf(':');
      return idx > 0
        ? `<div class="pd-ficha-row"><span class="pd-ficha-key">${line.slice(0, idx)}</span><span class="pd-ficha-val">${line.slice(idx + 1).trim()}</span></div>`
        : `<div class="pd-ficha-row"><span class="pd-ficha-val">${line}</span></div>`;
    }).join('');
    html += `
      <div class="pd-section">
        <h4 class="pd-section-title">Ficha técnica</h4>
        <div class="pd-ficha">${rows}</div>
      </div>`;
  }

  if (uso.length) html += `
    <div class="pd-section">
      <h4 class="pd-section-title">Cómo usar y combinar</h4>
      <p class="pd-section-text">${uso.join('<br>')}</p>
    </div>`;

  return html || `<div class="pd-section"><p class="pd-section-text">${text.replace(/\n/g, '<br>')}</p></div>`;
}

function createPrendaDetalleSheet() {
  if (document.getElementById("prendaDetalleOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "prendaDetalleOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row">
        <div class="sheet-drag-handle"></div>
      </div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <span class="pd-sheet-title" id="prendaDetalleTitle"></span>
      </div>
      <div class="sheet-body" id="prendaDetalleBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.querySelector(".sheet-body").addEventListener("click", (e) => {
    if (e.target.closest(".btn-ver-fotos")) {
      overlay.classList.remove("open");
      openGaleria(overlay.dataset.prendaId);
    }
  });
}

function openPrendaDetalle(p, fromInventario = false) {
  const overlay = document.getElementById("prendaDetalleOverlay");
  overlay.dataset.prendaId = p.id;
  document.getElementById("prendaDetalleTitle").textContent =
    fromInventario ? 'Descripción' : 'Cómo vender esta prenda';
  document.getElementById("prendaDetalleBody").innerHTML = `
    <div class="pd-header">
      <span class="pd-marca">${p.marca}</span>
      <h3 class="pd-nombre">${p.nombre}</h3>
    </div>
    <div class="pd-chips">
      <span class="pd-chip">Talla etiq. <strong>${p.tallaEtiqueta || '—'}</strong></span>
      <span class="pd-chip">Talla real <strong>${p.tallaReal || '—'}</strong></span>
    </div>
    ${buildMedidasSection(p)}
    ${buildDescripcionSections(p.descripcion)}`;
  overlay.classList.add("open");
}

// Sección "Medidas" del detalle de prenda: solo las medidas con valor; vacía si no hay ninguna.
function buildMedidasSection(p) {
  const medidas = [
    { nombre: p.medida1Nombre, valor: p.medida1Valor },
    { nombre: p.medida2Nombre, valor: p.medida2Valor },
    { nombre: p.medida3Nombre, valor: p.medida3Valor },
  ].filter(m => m.nombre && m.valor != null && m.valor !== '');
  if (!medidas.length) return '';
  return `
    <div class="pd-section pd-medidas">
      <h4 class="pd-section-title">Medidas</h4>
      ${medidas.map(m => `<p class="pd-medida-row">${m.nombre} · ${m.valor} cm</p>`).join('')}
    </div>`;
}

// ── Galería de fotos ────────────────────────────────────────────────────────

let galeriaCurrentIdx = 0;
let galeriaTotalSlides = 0;

function loadGaleriaSlide(idx) {
  const carousel = document.getElementById("galeriaCarousel");
  if (!carousel) return;
  const slide = carousel.children[idx];
  if (!slide) return;
  const img = slide.querySelector("img[data-src]");
  if (img) { img.src = img.dataset.src; img.removeAttribute("data-src"); }
}

function goToGaleriaSlide(idx) {
  if (idx < 0 || idx >= galeriaTotalSlides) return;
  const carousel = document.getElementById("galeriaCarousel");
  if (!carousel) return;
  Array.from(carousel.children).forEach((slide, i) => {
    slide.classList.remove("active", "prev");
    if (i === idx) slide.classList.add("active");
    else if (i < idx) slide.classList.add("prev");
  });
  galeriaCurrentIdx = idx;
  document.querySelectorAll(".galeria-dot").forEach((d, i) =>
    d.classList.toggle("galeria-dot--active", i === idx));
  loadGaleriaSlide(idx - 1);
  loadGaleriaSlide(idx);
  loadGaleriaSlide(idx + 1);
}

function createGaleriaSheet() {
  const overlay = document.createElement("div");
  overlay.className = "order-detail-overlay";
  overlay.id = "galeriaOverlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet galeria-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar galería">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="galeria-prenda-info" id="galeriaPrendaInfo"></div>
      <div class="galeria-carousel-wrap">
        <div class="galeria-carousel" id="galeriaCarousel"></div>
        <div class="galeria-dots" id="galeriaDots"></div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });

  const carousel = document.getElementById("galeriaCarousel");

  // Touch swipe navigation
  let touchStartX = 0;
  let touchStartY = 0;
  let swiping = false;

  carousel.addEventListener("touchstart", (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    swiping = false;
  }, { passive: true });

  carousel.addEventListener("touchmove", (e) => {
    const dx = Math.abs(e.touches[0].clientX - touchStartX);
    const dy = Math.abs(e.touches[0].clientY - touchStartY);
    if (dx > dy && dx > 8) swiping = true;
  }, { passive: true });

  carousel.addEventListener("touchend", (e) => {
    if (!swiping) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (dx < -40) goToGaleriaSlide(galeriaCurrentIdx + 1);
    else if (dx > 40) goToGaleriaSlide(galeriaCurrentIdx - 1);
  }, { passive: true });

  carousel.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const prendaId = overlay.dataset.prendaId;
    const p = inventario.find((item) => item.id === prendaId);
    if (!p) return;
    const fotoId = btn.dataset.fotoId;
    const foto = (p.fotos || []).find((f) => String(f.id) === fotoId);
    if (!foto) return;

    if (btn.dataset.action === "descargar") {
      const a = document.createElement("a");
      a.href = foto.url;
      a.download = `${p.nombre.replace(/\s+/g, "_")}_${fotoId}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else if (btn.dataset.action === "compartir") {
      compartirFotoWA(p, foto);
    }
  });
}

async function compartirFotoWA(p, foto) {
  if (!navigator.share) return;
  try {
    const res = await fetch(foto.url);
    const blob = await res.blob();
    const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    const file = new File([blob], `${p.nombre.replace(/\s+/g, "_")}.${ext}`, { type: blob.type });
    const data = { files: [file], text: `${p.emoji} *${p.nombre}*\n${p.marca} · Talla ${p.tallaReal}` };
    if (navigator.canShare && navigator.canShare(data)) {
      await navigator.share(data);
    } else {
      await navigator.share({ text: data.text });
    }
  } catch (_) {}
}

function refreshGaleriaCarousel(p) {
  const carousel = document.getElementById("galeriaCarousel");
  const dots     = document.getElementById("galeriaDots");
  const fotos    = p.fotos || [];

  if (fotos.length === 0) {
    carousel.innerHTML = `
      <div class="galeria-empty">
        <p class="galeria-empty-icon">📷</p>
        <p class="galeria-empty-text">Esta prenda aún no tiene fotos</p>
      </div>`;
    dots.innerHTML = "";
    return;
  }

  carousel.innerHTML = fotos.map((foto, i) => {
    const transformUrl = toTransformUrl(foto.url, 800);
    const imgAttr = i === 0 ? `src="${transformUrl}"` : `data-src="${transformUrl}"`;
    return `
    <div class="galeria-slide${i === 0 ? " active" : ""}">
      <div class="galeria-img-wrap">
        <img class="galeria-img" ${imgAttr} alt="">
      </div>
      <div class="galeria-slide-actions">
        <button class="btn-galeria-action btn-galeria-dl" data-action="descargar" data-foto-id="${foto.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Descargar
        </button>
        <button class="btn-galeria-action btn-galeria-wa" data-action="compartir" data-foto-id="${foto.id}">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
          Compartir
        </button>
      </div>
    </div>`;
  }).join("");

  galeriaTotalSlides = fotos.length;
  galeriaCurrentIdx = 0;

  dots.innerHTML = fotos.map((_, i) =>
    `<span class="galeria-dot${i === 0 ? " galeria-dot--active" : ""}"></span>`).join("");
}

function openGaleria(prendaId) {
  const overlay = document.getElementById("galeriaOverlay");
  const p = inventario.find((item) => item.id === prendaId);
  if (!p) return;
  overlay.dataset.prendaId = prendaId;

  document.getElementById("galeriaPrendaInfo").innerHTML = `
    <p class="galeria-prenda-id">ID: ${p.numero || formatZtId(p.id)}</p>
    <h3 class="galeria-prenda-nombre">${p.nombre}</h3>`;

  refreshGaleriaCarousel(p);
  overlay.classList.add("open");
  loadGaleriaSlide(1);
}

// ── Perfil (Mi Cuenta) ──────────────────────────────────────────────────────

let VENDEDORA_ID = null;
let perfil = { nombre: "Vendedora Zetina", credito: 0 };
let visionariaStats = null;

async function loadPerfil() {
  if (!VENDEDORA_ID) return;
  const { data } = await db.from('vendedoras').select('*').eq('id', VENDEDORA_ID).single();
  if (data) {
    perfil = { nombre: data.nombre, credito: data.credito || 0, foto: data.foto_url || null, createdAt: data.created_at || null, slug: data.slug || null };
  }
}

// SELECT fresco del crédito; sincroniza perfil.credito (mostrado en Mi Negocio)
// y la variable global creditoDisponible (usada en el carrito).
async function loadCreditoVendedora() {
  if (!VENDEDORA_ID) return;
  const { data } = await db.from('vendedoras').select('credito').eq('id', VENDEDORA_ID).maybeSingle();
  const credito = (data && data.credito) || 0;
  perfil.credito = credito;
  creditoDisponible = credito;
}

function parseLogrosArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  return [];
}

function buildInitialStatsRow() {
  const now = new Date();
  return {
    vendedora_id:         VENDEDORA_ID,
    puntos_historicos:    0,
    puntos_temporada:     0,
    matches_historicos:   0,
    matches_temporada:    0,
    clientas_recurrentes: 0,
    record_personal:      0,
    racha_activa:         0,
    compras_personales:   0,
    logros_obtenidos:     [],
    temporada_mes:        now.getMonth() + 1,
    temporada_anio:       now.getFullYear(),
  };
}

async function ensureVisionariaStats() {
  if (!VENDEDORA_ID) return;
  const { data, error } = await db.from('visionaria_stats')
    .select('*')
    .eq('vendedora_id', VENDEDORA_ID)
    .single();

  if (data && !error) {
    visionariaStats = { ...data, logros_obtenidos: parseLogrosArray(data.logros_obtenidos) };
    console.log('[stats completos]', JSON.stringify(data));
    console.log('[logros raw]', data?.logros_obtenidos);
    console.log('[logros tipo]', typeof data?.logros_obtenidos);
    console.log('[logros parseados]', parseLogrosArray(data?.logros_obtenidos));
    return;
  }

  // No existe el registro → INSERT con valores iniciales
  const row = buildInitialStatsRow();
  const { data: nuevo, error: errIns } = await db.from('visionaria_stats')
    .insert([row]).select('*').single();

  if (!errIns && nuevo) {
    visionariaStats = { ...nuevo, logros_obtenidos: [] };
    console.log('[stats] registro creado:', nuevo);
  } else {
    console.error('[stats] error al crear registro:', errIns?.message);
    visionariaStats = { ...row };
  }
}

async function loadVisionariaStats() {
  if (!VENDEDORA_ID) return;
  try {
    await ensureVisionariaStats();
    console.log('[logros] en memoria tras load:', visionariaStats.logros_obtenidos);
  } catch (err) {
    console.error('[stats] excepción en load:', err);
    visionariaStats = { ...buildInitialStatsRow(), logros_obtenidos: [] };
  }
}

async function savePerfil() {
  if (!VENDEDORA_ID) return;
  await db.from('vendedoras').update({
    nombre: perfil.nombre,
    credito: perfil.credito || 0,
    foto_url: perfil.foto || null,
  }).eq('id', VENDEDORA_ID);
}

// ── Sistema de puntos ────────────────────────────────────────────────────────

const PUNTOS_REGLAS = {
  match_valido:            { puntos_historicos: 10,  puntos_temporada: 10,  matches_historicos: 1, matches_temporada: 1 },
  clienta_nueva_con_venta: { puntos_temporada: 5 },
  clienta_recurrente:      { puntos_historicos: 15,  puntos_temporada: 15 },
  venta_cobrada_completa:  { puntos_historicos: 5,   puntos_temporada: 5 },
  record_superado:         { puntos_historicos: 30,  puntos_temporada: 30 },
  mes_activo:              { puntos_historicos: 10 },
  devolucion:              { puntos_historicos: -5,  puntos_temporada: -5 },
};

async function actualizarStats(evento, contexto = {}) {
  if (!VENDEDORA_ID) return;
  const regla = PUNTOS_REGLAS[evento];
  if (!regla) return;

  // Si no hay registro en memoria, crearlo antes de intentar el UPDATE
  if (!visionariaStats) {
    await ensureVisionariaStats();
    if (!visionariaStats) return;
  }

  const updates = {};
  for (const [campo, delta] of Object.entries(regla)) {
    updates[campo] = Math.max(0, (visionariaStats[campo] ?? 0) + delta);
  }
  if (contexto.primeraVezRecurrente) {
    updates.clientas_recurrentes = (visionariaStats.clientas_recurrentes ?? 0) + 1;
  }
  if (contexto.nuevoRecord !== undefined) {
    updates.record_personal = contexto.nuevoRecord;
  }

  try {
    const { error, data } = await db.from('visionaria_stats')
      .update(updates)
      .eq('vendedora_id', VENDEDORA_ID)
      .select();
    if (!error && (!data || data.length === 0)) {
      console.error('[puntos] UPDATE no afectó ninguna fila, reintentando con upsert');
      await db.from('visionaria_stats').upsert({ vendedora_id: VENDEDORA_ID, ...updates });
    }
    if (!error) {
      Object.assign(visionariaStats, updates);
      verificarLogros();
    } else console.error('[puntos] error DB:', error.message, error.code);
  } catch (err) {
    console.error('[puntos] excepción:', err);
  }
}

// ── Logros ───────────────────────────────────────────────────────────────────

const LOGROS_NOMBRES = {
  primer_match:                   'Primer Match',
  diez_matches:                   '10 Matches',
  veinticinco_matches:            '25 Matches',
  cincuenta_matches:              '50 Matches',
  cien_matches:                   '100 Matches',
  primera_clienta_recurrente:     'Primera Clienta Recurrente',
  diez_clientas_recurrentes:      '10 Clientas Recurrentes',
  record_superado:                'Récord Personal Superado',
  mes_perfecto:                   'Mes Perfecto',
  primer_anio:                    'Primer Año Activa',
  primera_compra_personal:        'Primera Compra Personal',
  cinco_compras_personales:       '5 Compras Personales',
  diez_compras_personales:        '10 Compras Personales',
  veinticinco_compras_personales: 'Curadora Activa',
  cincuenta_compras_personales:   'Coleccionista Zetina',
};

function showToastLogro(msg) {
  document.querySelector(".zt-toast-logro")?.remove();
  const t = document.createElement("div");
  t.className = "zt-toast zt-toast-logro";
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("zt-toast--visible"));
  setTimeout(() => {
    t.classList.remove("zt-toast--visible");
    t.addEventListener("transitionend", () => t.remove(), { once: true });
  }, 4000);
}

let _verificandoLogros = false;

async function verificarLogros(contexto = {}) {
  if (!VENDEDORA_ID || !visionariaStats) return;
  // Guard: evita que dos llamadas concurrentes (ej. ventas rápidas) dupliquen toasts
  if (_verificandoLogros) return;
  _verificandoLogros = true;

  try {
    const vs = visionariaStats;
    const logrosObtenidos = parseLogrosArray(vs.logros_obtenidos);
    const idsObtenidos = new Set(logrosObtenidos.map(l => l.id));

    const antiguedadMeses = (() => {
      if (!perfil.createdAt) return 0;
      const cr = new Date(perfil.createdAt);
      const ahora = new Date();
      return (ahora.getFullYear() - cr.getFullYear()) * 12 + (ahora.getMonth() - cr.getMonth());
    })();

    const condiciones = {
      primer_match:               (vs.matches_historicos || 0) >= 1,
      diez_matches:               (vs.matches_historicos || 0) >= 10,
      veinticinco_matches:        (vs.matches_historicos || 0) >= 25,
      cincuenta_matches:          (vs.matches_historicos || 0) >= 50,
      cien_matches:               (vs.matches_historicos || 0) >= 100,
      primera_clienta_recurrente: (vs.clientas_recurrentes || 0) >= 1,
      diez_clientas_recurrentes:  (vs.clientas_recurrentes || 0) >= 10,
      record_superado:            (vs.record_personal || 0) > 0,
      mes_perfecto:               contexto.mes_perfecto === true,
      primer_anio:                antiguedadMeses >= 12,
      primera_compra_personal:       (vs.compras_personales || 0) >= 1,
      cinco_compras_personales:      (vs.compras_personales || 0) >= 5,
      diez_compras_personales:       (vs.compras_personales || 0) >= 10,
      veinticinco_compras_personales: (vs.compras_personales || 0) >= 25,
      cincuenta_compras_personales:  (vs.compras_personales || 0) >= 50,
    };

    // Solo logros que cumplen la condición Y no están ya en logros_obtenidos
    const nuevos = Object.entries(condiciones)
      .filter(([id, cumple]) => cumple && !idsObtenidos.has(id))
      .map(([id]) => ({ id, fecha: new Date().toISOString().split('T')[0] }));

    if (!nuevos.length) return;

    const actualizados = [...logrosObtenidos, ...nuevos];
    console.log('[logros] guardando en DB:', actualizados);

    const { error } = await db.from('visionaria_stats')
      .update({ logros_obtenidos: actualizados })
      .eq('vendedora_id', VENDEDORA_ID);

    if (!error) {
      visionariaStats.logros_obtenidos = actualizados;
      console.log('[logros] guardado OK, nuevos:', nuevos.map(l => l.id));
      nuevos.forEach((l, i) => {
        setTimeout(() => showToastLogro(`🏅 ¡Nuevo logro desbloqueado! ${LOGROS_NOMBRES[l.id] || l.id}`), i * 1800);
      });
    } else {
      console.error('[logros] error al guardar en DB:', error.message, error);
    }
  } catch (err) {
    console.error('[logros] excepción al guardar:', err);
  } finally {
    _verificandoLogros = false;
  }
}

async function checkResetTemporada() {
  if (!visionariaStats || !VENDEDORA_ID) return;

  const ahora      = new Date();
  const mesActual  = ahora.getMonth() + 1;
  const anioActual = ahora.getFullYear();
  const mesGuardado  = visionariaStats.temporada_mes  || 0;
  const anioGuardado = visionariaStats.temporada_anio || 0;

  if (!mesGuardado) {
    const init = { temporada_mes: mesActual, temporada_anio: anioActual };
    await db.from('visionaria_stats').update(init).eq('vendedora_id', VENDEDORA_ID);
    Object.assign(visionariaStats, init);
    return;
  }

  if (mesActual === mesGuardado && anioActual === anioGuardado) return;

  // El mes cambió: procesar cierre de temporada anterior
  const matchesTemp  = visionariaStats.matches_temporada || 0;
  const recordActual = visionariaStats.record_personal   || 0;

  // Calcular mes_perfecto: total abonos del mes que cerró >= total ventas del mes
  const mesKey = `${anioGuardado}-${String(mesGuardado).padStart(2, '0')}`;
  const todasVentas = clientes.flatMap(c => c.compras || []);
  const todosAbonos = clientes.flatMap(c => c.pagos   || []);
  const ventasMesCerrado = todasVentas.filter(v => v.fecha?.slice(0, 7) === mesKey);
  const abonosMesCerrado = todosAbonos.filter(a => a.fecha?.slice(0, 7) === mesKey);
  const totalVentasCerrado = ventasMesCerrado.reduce((s, v) => s + v.monto, 0);
  const totalAbonosCerrado = abonosMesCerrado.reduce((s, a) => s + a.monto, 0);
  const mesPerfecto = totalVentasCerrado > 0 && totalAbonosCerrado >= totalVentasCerrado;

  if (matchesTemp > 0) await actualizarStats('mes_activo');

  if (matchesTemp > recordActual) {
    await actualizarStats('record_superado', { nuevoRecord: matchesTemp });
  }

  const reset = { puntos_temporada: 0, matches_temporada: 0, temporada_mes: mesActual, temporada_anio: anioActual };
  await db.from('visionaria_stats').update(reset).eq('vendedora_id', VENDEDORA_ID);
  Object.assign(visionariaStats, reset);
  console.log('[puntos] temporada reseteada → mes', mesActual, anioActual);

  await verificarLogros({ mes_perfecto: mesPerfecto });
}

const NIVELES = ["Stylist", "Estrella", "Líder", "Directora"];

function getNivel() {
  const totalVendido = clientes.reduce((sum, c) =>
    sum + (c.compras || []).reduce((s, comp) => s + comp.monto, 0), 0);
  if (totalVendido >= 50000) return "Directora";
  if (totalVendido >= 20000) return "Líder";
  if (totalVendido >= 5000)  return "Estrella";
  return "Stylist";
}

function getCuentaStats() {
  let totalVendido = 0, totalCobrado = 0;
  clientes.forEach((c) => {
    totalVendido += (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
    totalCobrado += (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
  });
  const totalPorCobrar = Math.max(0, totalVendido - totalCobrado);
  return { totalVendido, totalCobrado, totalPorCobrar, totalClientas: clientes.length, prendas: inventario.length };
}

// ── Direcciones de envío ─────────────────────────────────────────────────────

function formatDireccion(d) {
  return `${d.calle} ${d.num_exterior}${d.num_interior ? ' Int. ' + d.num_interior : ''}, ${d.colonia}, ${d.municipio}, ${d.estado_dir} ${d.codigo_postal}`;
}

function createDireccionSheet() {
  if (document.getElementById('dirOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'dirOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="dirSheetBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
}

function openDireccionForm(dirId = null) {
  createDireccionSheet();
  const overlay = document.getElementById('dirOverlay');
  const body    = document.getElementById('dirSheetBody');
  const d = dirId ? direcciones.find(x => x.id === dirId) : null;

  body.innerHTML = `
    <h3 class="cart-title" style="margin-bottom:1.25rem">${d ? 'Editar dirección' : 'Nueva dirección'}</h3>
    <form id="dirForm" class="cliente-form">
      <div class="form-group">
        <label class="form-label" for="dAlias">Alias</label>
        <input class="form-input" id="dAlias" name="alias" type="text" placeholder="Ej. Casa, Trabajo" required value="${d?.alias || ''}">
      </div>
      <div class="form-group">
        <label class="form-label" for="dCalle">Calle y número exterior</label>
        <input class="form-input" id="dCalle" name="calle" type="text" placeholder="Ej. Av. Insurgentes 1234" required value="${d?.calle || ''}">
      </div>
      <div class="dir-grid-2">
        <div class="form-group">
          <label class="form-label" for="dNumExt">Núm. exterior</label>
          <input class="form-input" id="dNumExt" name="num_exterior" type="text" placeholder="1234" required value="${d?.num_exterior || ''}">
        </div>
        <div class="form-group">
          <label class="form-label" for="dNumInt">Núm. interior <span class="form-opt">(opcional)</span></label>
          <input class="form-input" id="dNumInt" name="num_interior" type="text" placeholder="Apt 5B" value="${d?.num_interior || ''}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="dColonia">Colonia</label>
        <input class="form-input" id="dColonia" name="colonia" type="text" required value="${d?.colonia || ''}">
      </div>
      <div class="dir-grid-2">
        <div class="form-group">
          <label class="form-label" for="dMunicipio">Municipio / Alcaldía</label>
          <input class="form-input" id="dMunicipio" name="municipio" type="text" required value="${d?.municipio || ''}">
        </div>
        <div class="form-group">
          <label class="form-label" for="dEstado">Estado</label>
          <input class="form-input" id="dEstado" name="estado_dir" type="text" required value="${d?.estado_dir || ''}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="dCP">Código postal</label>
        <input class="form-input" id="dCP" name="codigo_postal" type="text" inputmode="numeric" maxlength="5" required value="${d?.codigo_postal || ''}">
      </div>
      <div class="form-group">
        <label class="form-label" for="dRefs">Referencias <span class="form-opt">(opcional)</span></label>
        <input class="form-input" id="dRefs" name="referencias" type="text" placeholder="Ej. Frente al parque" value="${d?.referencias || ''}">
      </div>
      <label class="dir-predeterminada-check">
        <input type="checkbox" id="dPredeterminada" name="predeterminada" ${d?.predeterminada ? 'checked' : ''}>
        Marcar como dirección predeterminada
      </label>
      <p id="dirFormError" class="form-error" hidden></p>
      <button type="submit" class="btn-save-cliente">${d ? 'Guardar cambios' : 'Agregar dirección'}</button>
    </form>`;

  document.getElementById('dirForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn  = e.target.querySelector('[type=submit]');
    const errEl = document.getElementById('dirFormError');
    errEl.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Guardando…';

    const fd = new FormData(e.target);
    const predeterminada = document.getElementById('dPredeterminada').checked;
    const payload = {
      vendedora_id:  VENDEDORA_ID,
      alias:         fd.get('alias').trim(),
      calle:         fd.get('calle').trim(),
      num_exterior:  fd.get('num_exterior').trim(),
      num_interior:  fd.get('num_interior').trim() || null,
      colonia:       fd.get('colonia').trim(),
      municipio:     fd.get('municipio').trim(),
      estado_dir:    fd.get('estado_dir').trim(),
      codigo_postal: fd.get('codigo_postal').trim(),
      referencias:   fd.get('referencias').trim() || null,
      predeterminada,
    };

    if (predeterminada) {
      await db.from('direcciones_vendedoras').update({ predeterminada: false }).eq('vendedora_id', VENDEDORA_ID);
    }

    let error;
    if (dirId) {
      ({ error } = await db.from('direcciones_vendedoras').update(payload).eq('id', dirId));
    } else {
      ({ error } = await db.from('direcciones_vendedoras').insert(payload));
    }

    if (error) {
      errEl.textContent = error.message;
      errEl.hidden = false;
      btn.disabled = false;
      btn.textContent = d ? 'Guardar cambios' : 'Agregar dirección';
      return;
    }

    await loadDirecciones();
    overlay.classList.remove('open');
    renderCuenta();
    showToast(dirId ? 'Dirección actualizada' : 'Dirección agregada');
  });

  overlay.classList.add('open');
}

async function eliminarDireccion(id) {
  if (!confirm('¿Eliminar esta dirección?')) return;
  const { error } = await db.from('direcciones_vendedoras').delete().eq('id', id);
  if (error) { showToast('Error al eliminar'); return; }
  await loadDirecciones();
  renderCuenta();
  showToast('Dirección eliminada');
}

async function marcarPredeterminada(id) {
  await db.from('direcciones_vendedoras').update({ predeterminada: false }).eq('vendedora_id', VENDEDORA_ID);
  await db.from('direcciones_vendedoras').update({ predeterminada: true  }).eq('id', id);
  await loadDirecciones();
  renderCuenta();
}

// ── Mi Visión: helpers ───────────────────────────────────────────────────────

function getNivelMaestria(puntos) {
  if (puntos >= 3000) return 'Maestra de Afinidades';
  if (puntos >= 1500) return 'Curadora Zetina';
  if (puntos >= 800)  return 'Curadora Emergente';
  if (puntos >= 300)  return 'Ojo para el Valor';
  if (puntos >= 100)  return 'Visionaria de Afinidades';
  return 'Candidata';
}

function getVisionStats() {
  const ahora   = new Date();
  const mesIdx  = ahora.getMonth();
  const anio    = ahora.getFullYear();
  const mesKey  = `${anio}-${String(mesIdx + 1).padStart(2, '0')}`;

  const todasVentas = clientes.flatMap(c => c.compras || []);
  const todosAbonos = clientes.flatMap(c => c.pagos   || []);

  const ventasMes = todasVentas.filter(v => v.fecha?.slice(0, 7) === mesKey);
  const abonosMes = todosAbonos.filter(a => a.fecha?.slice(0, 7) === mesKey);

  const gananciaMes      = ventasMes.reduce((s, v) => s + v.monto, 0);
  const costoVendedoraMesActual = ventasMes.reduce((s, v) => s + (v.precioVendedora || 0), 0);
  const miGananciaMesActual = gananciaMes - costoVendedoraMesActual;
  const ventasAnio        = todasVentas.filter(v => v.fecha?.slice(0, 4) === String(anio));
  const ventasAnioMonto   = ventasAnio.reduce((s, v) => s + v.monto, 0);
  const costoVendedoraAnio = ventasAnio.reduce((s, v) => s + (v.precioVendedora || 0), 0);
  const miGananciaMes    = ventasAnioMonto - costoVendedoraAnio;
  const cobradoMes       = abonosMes.reduce((s, a) => s + a.monto, 0);
  const porCobrarMes     = Math.max(0, gananciaMes - cobradoMes);
  const matchesMes       = ventasMes.length;
  const gananciaHistorica = todasVentas.reduce((s, v) => s + v.monto, 0);
  const matchesHistoricos = todasVentas.length;

  const ventasPorMes = {};
  todasVentas.forEach(v => {
    if (!v.fecha) return;
    const k = v.fecha.slice(0, 7);
    ventasPorMes[k] = (ventasPorMes[k] || 0) + 1;
  });
  const mejorMesEntry = Object.entries(ventasPorMes).sort((a, b) => b[1] - a[1])[0] || null;

  const ventasMontoPorMes = {};
  todasVentas.forEach(v => {
    if (!v.fecha) return;
    const k = v.fecha.slice(0, 7);
    ventasMontoPorMes[k] = (ventasMontoPorMes[k] || 0) + v.monto;
  });
  const mejorMontoMesEntry = Object.entries(ventasMontoPorMes).sort((a, b) => b[1] - a[1])[0] || null;

  const clientasRecurrentes = clientes.filter(c => (c.compras || []).length > 1).length;

  let antiguedadMeses = 0;
  if (perfil.createdAt) {
    const cr = new Date(perfil.createdAt);
    antiguedadMeses = Math.max(0, (anio - cr.getFullYear()) * 12 + (mesIdx - cr.getMonth()));
  }

  const recordDB = visionariaStats?.record_personal || 0;
  const prevCounts = Object.entries(ventasPorMes).filter(([k]) => k < mesKey).map(([, c]) => c);
  const recordCalculado = prevCounts.length ? Math.max(...prevCounts) : 0;
  const recordPersonal = Math.max(recordDB, recordCalculado);

  const cobradoMesCompleto = gananciaMes > 0 && cobradoMes >= gananciaMes;

  // Tasa de aciertos de préstamos
  const prestamosCerrados = prestamosConversion.cerrados;
  const prestamosConVenta = prestamosConversion.conVenta;
  const tasaAciertos = prestamosCerrados > 0
    ? Math.round((prestamosConVenta / prestamosCerrados) * 100 * 10) / 10
    : null;

  return {
    gananciaMes, miGananciaMes, miGananciaMesActual, cobradoMes, porCobrarMes, matchesMes,
    gananciaHistorica, matchesHistoricos,
    mejorMontoMesEntry, clientasRecurrentes, antiguedadMeses,
    recordPersonal, cobradoMesCompleto,
    prestamosCerrados, prestamosConVenta, tasaAciertos,
    mesNombre: MESES_FULL[mesIdx], anio,
  };
}

function getLogros() {
  // Usa los mismos datos calculados que "Mi Maestría" (getVisionStats),
  // no depende de visionaria_stats.logros_obtenidos para determinar si está obtenido.
  const stats = getVisionStats();
  const logrosGuardados = parseLogrosArray((visionariaStats || {}).logros_obtenidos);
  const fechaMap = Object.fromEntries(logrosGuardados.map(l => [l.id, l.fecha]));
  const fecha = (id) => fechaMap[id] || null;

  const cp = (visionariaStats || {}).compras_personales || 0;

  const condiciones = {
    primer_match:               stats.matchesHistoricos >= 1,
    diez_matches:               stats.matchesHistoricos >= 10,
    veinticinco_matches:        stats.matchesHistoricos >= 25,
    cincuenta_matches:          stats.matchesHistoricos >= 50,
    cien_matches:               stats.matchesHistoricos >= 100,
    primera_clienta_recurrente: stats.clientasRecurrentes >= 1,
    diez_clientas_recurrentes:  stats.clientasRecurrentes >= 10,
    record_superado:            stats.recordPersonal > 0,
    mes_perfecto:               stats.cobradoMesCompleto === true,
    primer_anio:                stats.antiguedadMeses >= 12,
    primera_compra_personal:        cp >= 1,
    cinco_compras_personales:       cp >= 5,
    diez_compras_personales:        cp >= 10,
    veinticinco_compras_personales: cp >= 25,
    cincuenta_compras_personales:   cp >= 50,
  };

  return [
    { id: 'primer_match',               nombre: 'Primer Match',               icono: '🎯', desc: 'Encontraste a la persona correcta para tu primera prenda',   obtenido: condiciones.primer_match,               fecha: fecha('primer_match') },
    { id: 'diez_matches',               nombre: '10 Matches',                 icono: '💫', desc: 'Tu criterio empieza a tomar forma',                          obtenido: condiciones.diez_matches,               fecha: fecha('diez_matches') },
    { id: 'veinticinco_matches',        nombre: '25 Matches',                 icono: '✨', desc: 'Tu ojo para las afinidades es evidente',                     obtenido: condiciones.veinticinco_matches,        fecha: fecha('veinticinco_matches') },
    { id: 'cincuenta_matches',          nombre: '50 Matches',                 icono: '🏆', desc: 'Medio centenar de conexiones perfectas',                     obtenido: condiciones.cincuenta_matches,          fecha: fecha('cincuenta_matches') },
    { id: 'cien_matches',               nombre: '100 Matches',                icono: '👑', desc: 'Leyenda de afinidades',                                      obtenido: condiciones.cien_matches,               fecha: fecha('cien_matches') },
    { id: 'primera_clienta_recurrente', nombre: 'Primera Clienta Recurrente', icono: '💜', desc: 'Alguien confiará en ti más de una vez',                      obtenido: condiciones.primera_clienta_recurrente, fecha: fecha('primera_clienta_recurrente') },
    { id: 'diez_clientas_recurrentes',  nombre: '10 Clientas Recurrentes',    icono: '🌸', desc: 'Construiste una comunidad fiel',                              obtenido: condiciones.diez_clientas_recurrentes,  fecha: fecha('diez_clientas_recurrentes') },
    { id: 'record_superado',            nombre: 'Récord Personal Superado',   icono: '⚡', desc: 'Mejor que nunca',                                             obtenido: condiciones.record_superado,            fecha: fecha('record_superado') },
    { id: 'mes_perfecto',               nombre: 'Mes Perfecto',               icono: '💰', desc: '100% cobrado en un mes',                                     obtenido: condiciones.mes_perfecto,               fecha: fecha('mes_perfecto') },
    { id: 'primer_anio',                nombre: 'Primer Año Activa',          icono: '🌟', desc: 'Una Visionaria comprometida',                                obtenido: condiciones.primer_anio,                fecha: fecha('primer_anio') },
    { id: 'primera_compra_personal',        nombre: 'Primera Compra Personal',   icono: '🛍️', desc: 'Registraste tu primera prenda como compra personal',        obtenido: condiciones.primera_compra_personal,        fecha: fecha('primera_compra_personal') },
    { id: 'cinco_compras_personales',       nombre: '5 Compras Personales',       icono: '👗', desc: 'Has incorporado 5 prendas Zetina a tu guardarropa',          obtenido: condiciones.cinco_compras_personales,       fecha: fecha('cinco_compras_personales') },
    { id: 'diez_compras_personales',        nombre: '10 Compras Personales',      icono: '✨', desc: 'Has incorporado 10 prendas Zetina a tu guardarropa',         obtenido: condiciones.diez_compras_personales,        fecha: fecha('diez_compras_personales') },
    { id: 'veinticinco_compras_personales', nombre: 'Curadora Activa',            icono: '💎', desc: 'Tu guardarropa habla de tu criterio',                       obtenido: condiciones.veinticinco_compras_personales, fecha: fecha('veinticinco_compras_personales') },
    { id: 'cincuenta_compras_personales',   nombre: 'Coleccionista Zetina',       icono: '👑', desc: '50 prendas que cuentan tu historia de estilo',              obtenido: condiciones.cincuenta_compras_personales,   fecha: fecha('cincuenta_compras_personales') },
  ];
}

function openComoPuntosSheet() {
  let overlay = document.getElementById('comoPuntosOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'comoPuntosOverlay';
    overlay.className = 'order-detail-overlay';
    overlay.innerHTML = `
      <div class="order-detail-sheet">
        <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
        <div class="sheet-topbar">
          <h3 class="como-puntos-titulo">¿Cómo acumulo puntos?</h3>
          <button class="btn-sheet-close" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="sheet-body" style="padding:0 1.25rem 2rem">
          <ul class="como-puntos-lista">
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Por cada prenda vendida</span><span class="como-puntos-valor">+10 pts</span></li>
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Si es una clienta nueva</span><span class="como-puntos-valor">+5 pts adicionales</span></li>
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Si es una clienta recurrente</span><span class="como-puntos-valor">+15 pts</span></li>
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Por cada venta cobrada completamente</span><span class="como-puntos-valor">+5 pts</span></li>
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Al superar tu récord personal del mes</span><span class="como-puntos-valor">+30 pts</span></li>
            <li class="como-puntos-item"><span class="como-puntos-regla">✅ Por cada mes que vendas al menos una prenda</span><span class="como-puntos-valor">+10 pts</span></li>
            <li class="como-puntos-item como-puntos-item--resta"><span class="como-puntos-regla">❌ Por cada devolución aprobada</span><span class="como-puntos-valor">-5 pts</span></li>
          </ul>
          <p class="como-puntos-nota">La clienta recurrente otorga +15 pts en lugar de los +10 base.</p>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
    overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
  }
  overlay.classList.add('open');
}

function renderCuenta() {
  const container = document.querySelector("#cuenta .view-content");
  const stats     = getVisionStats();
  const vs        = visionariaStats || {};
  const puntos    = vs.puntos_historicos || 0;
  const nivel     = getNivelMaestria(puntos);
  const objetivo  = vs.objetivo_mensual || 15;
  const progreso  = Math.min(1, objetivo > 0 ? stats.matchesMes / objetivo : 0);
  const racha     = vs.racha_activa || 0;
  const recordPersonal = stats.recordPersonal;

  const iniciales_ = perfil.nombre.trim().split(" ").slice(0, 2).map(w => w[0].toUpperCase()).join("");
  const avatarContent = perfil.foto
    ? `<img src="${perfil.foto}" alt="${perfil.nombre}" class="cuenta-avatar-img">`
    : `<span class="vision-avatar-iniciales">${iniciales_}</span>`;
  const ayudaUrl = `https://wa.me/525579346962?text=${encodeURIComponent(`Hola ZETINA, soy ${perfil.nombre} y necesito ayuda con mi cuenta. 😊`)}`;

  let mejorMesStr = '—';
  if (stats.mejorMontoMesEntry) {
    const [key, monto] = stats.mejorMontoMesEntry;
    const [y, m] = key.split('-');
    mejorMesStr = `${MESES_FULL[parseInt(m) - 1]} ${y} · ${formatPeso(monto)}`;
  }

  const progresoAncho = Math.round(progreso * 100);
  const recordMsg = recordPersonal > 0
    ? stats.matchesMes >= recordPersonal
      ? `¡Superaste tu récord personal este mes! 🌟`
      : `Te faltan ${recordPersonal - stats.matchesMes} matches para superar tu récord personal`
    : '';

  console.log('[stats completos]', JSON.stringify(vs));
  console.log('[logros raw]', vs?.logros_obtenidos);
  console.log('[logros tipo]', typeof vs?.logros_obtenidos);
  console.log('[logros parseados]', parseLogrosArray(vs?.logros_obtenidos));
  const logrosResueltos = getLogros();
  console.log('[logros obtenidos en render]', logrosResueltos.filter(l => l.obtenido).map(l => l.id));
  const logrosHTML = logrosResueltos.map(l => `
    <div class="vision-logro${l.obtenido ? ' vision-logro--obtenido' : ''}">
      <span class="vision-logro-icono">${l.icono}</span>
      <p class="vision-logro-nombre">${l.nombre}</p>
      <p class="vision-logro-desc">${l.desc}</p>
      ${l.obtenido ? `<span class="vision-logro-tag">${l.fecha ? l.fecha.slice(0, 7).replace('-', '/') : '✓'}</span>` : ''}
    </div>`).join('');

  container.innerHTML = `
    <div class="vision-dashboard">

      <div class="vision-perfil-header">
        <button class="vision-avatar-btn" id="btnAvatarFoto" aria-label="Cambiar foto">
          ${avatarContent}
          <span class="vision-avatar-cam" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>
            </svg>
          </span>
        </button>
        <div class="vision-perfil-info">
          <h1 class="vision-nombre">${perfil.nombre}</h1>
          <span class="vision-nivel-badge">${nivel}</span>
        </div>
        <button class="btn-refresh" id="btnRefreshVision" aria-label="Actualizar Mi Visión" style="align-self:flex-start;margin-left:auto;">${REFRESH_SVG}</button>
      </div>

      <button class="btn-compartir-catalogo" id="btnCompartirCatalogo">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" width="18" height="18"><path d="${WA_PATH}"/></svg>
        Compartir mi catálogo
      </button>

      ${(() => {
        const ahora = Date.now();
        const prendasPorVencer = inventario.filter(p => {
          if (!p.fechaEntrega) return false;
          const dias = Math.floor((ahora - new Date(p.fechaEntrega).getTime()) / 86400000);
          return (15 - dias) <= 5;
        });
        return prendasPorVencer.length ? `
      <div class="vision-alerta-tiempo">
        <span class="vision-alerta-tiempo-ico">⏰</span>
        <span>Tienes <strong>${prendasPorVencer.length}</strong> prenda${prendasPorVencer.length !== 1 ? 's' : ''} a punto de cumplir 15 días en tu inventario</span>
      </div>` : '';
      })()}

      <div class="vision-bloque">
        <h2 class="vision-bloque-titulo">Mi Negocio</h2>
        <div class="vision-negocio-grid">
          <div class="vision-stat-card">
            <span class="vision-stat-label">Vendido este mes</span>
            <span class="vision-stat-valor">${formatPeso(stats.gananciaMes)}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Cobrado este mes</span>
            <span class="vision-stat-valor">${formatPeso(stats.cobradoMes)}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Por cobrar</span>
            <span class="vision-stat-valor${stats.porCobrarMes > 0 ? ' vision-stat-valor--alerta' : ''}">${formatPeso(stats.porCobrarMes)}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Mi ganancia del mes</span>
            <span class="vision-stat-valor"${stats.miGananciaMesActual > 0 ? ' style="color:#855AA2;font-weight:700;"' : ''}>${formatPeso(stats.miGananciaMesActual)}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Ventas históricas</span>
            <span class="vision-stat-valor">${formatPeso(stats.gananciaHistorica)}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Mi ganancia ${stats.anio}</span>
            <span class="vision-stat-valor"${stats.miGananciaMes > 0 ? ' style="color:#855AA2;font-weight:700;"' : ''}>${formatPeso(stats.miGananciaMes)}</span>
          </div>
          <div class="vision-stat-card vision-stat-card--full">
            <span class="vision-stat-label">Mejor mes</span>
            <span class="vision-stat-valor">${mejorMesStr}</span>
          </div>
          <div class="vision-stat-card vision-stat-card--full vision-stat-card--credito">
            <span class="vision-stat-label vision-stat-label--upper">Crédito disponible</span>
            <span class="vision-stat-valor vision-stat-valor--credito">${formatPeso(perfil.credito || 0)}</span>
            <span class="vision-stat-nota">Generado por devoluciones aprobadas</span>
          </div>
        </div>
      </div>

      <div class="vision-bloque">
        <h2 class="vision-bloque-titulo">Mi Temporada <span class="vision-mes-actual">${stats.mesNombre} ${stats.anio}</span></h2>
        <div class="vision-negocio-grid">
          <div class="vision-stat-card">
            <span class="vision-stat-label">Matches del mes</span>
            <span class="vision-stat-valor vision-stat-valor--grande">${stats.matchesMes}</span>
          </div>
          <div class="vision-stat-card">
            <span class="vision-stat-label">Puntos de temporada</span>
            <span class="vision-stat-valor vision-stat-valor--grande">${vs.puntos_temporada || 0}</span>
          </div>
        </div>
        <div class="vision-progreso-wrap">
          <div class="vision-progreso-labels">
            <span class="vision-progreso-label">Objetivo: ${objetivo} matches</span>
            <span class="vision-progreso-label">${progresoAncho}%</span>
          </div>
          <div class="vision-progreso-barra">
            <div class="vision-progreso-relleno" style="width:${progresoAncho}%"></div>
          </div>
        </div>
        ${recordMsg ? `<p class="vision-record-msg${stats.matchesMes >= recordPersonal && recordPersonal > 0 ? ' vision-record-msg--logro' : ''}">${recordMsg}</p>` : ''}
        <button class="vision-puntos-ayuda" id="btnComoPuntos" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          ¿Cómo acumulo puntos?
        </button>
      </div>

      <div class="vision-bloque">
        <h2 class="vision-bloque-titulo">Mi Maestría</h2>
        <div class="vision-maestria-lista">
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Nivel</span>
            <span class="vision-maestria-valor vision-maestria-valor--nivel">${nivel}</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Matches históricos</span>
            <span class="vision-maestria-valor">${stats.matchesHistoricos}</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Clientas recurrentes</span>
            <span class="vision-maestria-valor">${stats.clientasRecurrentes}</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label" style="display:flex;flex-direction:column;gap:0.15rem;">
              Tasa de aciertos
              <span style="font-size:0.6875rem;color:#aaa;font-weight:400;">${stats.prestamosConVenta} de ${stats.prestamosCerrados} préstamos terminaron en venta</span>
            </span>
            <span class="vision-maestria-valor" style="color:#855AA2;font-weight:700;">${stats.tasaAciertos === null ? '--' : stats.tasaAciertos + '%'}</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Récord personal mensual</span>
            <span class="vision-maestria-valor">${recordPersonal} matches</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Antigüedad</span>
            <span class="vision-maestria-valor">${stats.antiguedadMeses} ${stats.antiguedadMeses === 1 ? 'mes' : 'meses'}</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Racha activa</span>
            <span class="vision-maestria-valor">${racha} ${racha === 1 ? 'mes' : 'meses'} consecutivos</span>
          </div>
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Compras personales</span>
            <span class="vision-maestria-valor">${vs.compras_personales || 0}</span>
          </div>
          <div class="vision-maestria-item vision-maestria-item--last">
            <span class="vision-maestria-label">Puntos históricos</span>
            <span class="vision-maestria-valor vision-maestria-valor--puntos">${puntos} pts</span>
          </div>
        </div>
      </div>

      ${(() => {
        const cp = vs.compras_personales || 0;
        const hitos = [
          { n: 1,  nombre: 'Primera Compra Personal' },
          { n: 5,  nombre: '5 Compras Personales' },
          { n: 10, nombre: '10 Compras Personales' },
          { n: 25, nombre: 'Curadora Activa' },
          { n: 50, nombre: 'Coleccionista Zetina' },
        ];
        const proximo = hitos.find(h => h.n > cp);
        return `
      <div class="vision-bloque">
        <h2 class="vision-bloque-titulo">Curaduría Personal</h2>
        <div class="vision-maestria-lista">
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Prendas guardadas</span>
            <span class="vision-maestria-valor">${cp}</span>
          </div>
          ${proximo ? `
          <div class="vision-maestria-item">
            <span class="vision-maestria-label">Próximo logro</span>
            <span class="vision-maestria-valor">${proximo.nombre}</span>
          </div>
          <div class="vision-maestria-item vision-maestria-item--last">
            <span class="vision-maestria-label">Faltan</span>
            <span class="vision-maestria-valor">${proximo.n - cp} prenda${proximo.n - cp !== 1 ? 's' : ''}</span>
          </div>` : `
          <div class="vision-maestria-item vision-maestria-item--last">
            <span class="vision-maestria-label">Logro máximo</span>
            <span class="vision-maestria-valor vision-maestria-valor--nivel">Coleccionista Zetina 👑</span>
          </div>`}
        </div>
      </div>`;
      })()}

      <div class="vision-bloque">
        <h2 class="vision-bloque-titulo">Mis Logros</h2>
        <div class="vision-logros-grid">${logrosHTML}</div>
      </div>

      <div class="vision-bloque">
        <div class="vision-bloque-header">
          <h2 class="vision-bloque-titulo">Mis Direcciones</h2>
          <button class="btn-dir-add" id="btnAgregarDir">+ Agregar</button>
        </div>
        ${!direcciones.length
          ? `<p class="dir-empty">Aún no tienes direcciones guardadas.</p>`
          : direcciones.map(d => `
            <div class="dir-card${d.predeterminada ? ' dir-card--default' : ''}">
              <div class="dir-card-head">
                <span class="dir-alias">${d.alias}</span>
                ${d.predeterminada ? '<span class="dir-default-badge">Predeterminada</span>' : ''}
              </div>
              <p class="dir-texto">${formatDireccion(d)}</p>
              ${d.referencias ? `<p class="dir-refs">${d.referencias}</p>` : ''}
              <div class="dir-card-actions">
                ${!d.predeterminada ? `<button class="btn-dir-action btn-dir-default" data-dir-default="${d.id}">Predeterminar</button>` : ''}
                <button class="btn-dir-action" data-dir-edit="${d.id}">Editar</button>
                <button class="btn-dir-action btn-dir-delete" data-dir-delete="${d.id}">Eliminar</button>
              </div>
            </div>`).join('')}
      </div>

      <div class="cuenta-actions">
        <button class="cuenta-action-btn" id="btnEditarPerfil">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
          Editar perfil
        </button>
        <a href="${ayudaUrl}" target="_blank" rel="noopener noreferrer" class="cuenta-action-btn cuenta-action-btn--wa">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
          ¿Necesitas ayuda?
        </a>
        <button class="cuenta-action-btn cuenta-action-btn--danger" id="btnCerrarSesion">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          Cerrar sesión
        </button>
      </div>

    </div>
    <input type="file" id="avatarFileInput" accept="image/*" hidden>`;

  attachRefreshBtn('btnRefreshVision',
    () => Promise.all([loadVisionariaStats(), loadCreditoVendedora()]),
    renderCuenta);

  container.querySelector("#btnCompartirCatalogo").addEventListener("click", () => {
    if (!perfil.slug) {
      showToast("Tu catálogo aún no está configurado, contacta a ZETINA");
      return;
    }
    const link = `https://zetina-app.vercel.app/catalogo-publico.html?v=${perfil.slug}`;
    const msg  = `Hola, te comparto mi catálogo, aquí puedes ver todas las prendas disponibles. Si algo te gusta escríbeme y te lo muestro para que te lo puedas probar: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  });

  container.querySelector("#btnComoPuntos").addEventListener("click", openComoPuntosSheet);

  container.querySelector("#btnEditarPerfil").addEventListener("click", openPerfilEdit);
  container.querySelector("#btnCerrarSesion").addEventListener("click", openCerrarSesion);
  container.querySelector("#btnAgregarDir")?.addEventListener("click", () => openDireccionForm());
  container.querySelectorAll("[data-dir-edit]").forEach(btn => btn.addEventListener("click", () => openDireccionForm(btn.dataset.dirEdit)));
  container.querySelectorAll("[data-dir-delete]").forEach(btn => btn.addEventListener("click", () => eliminarDireccion(btn.dataset.dirDelete)));
  container.querySelectorAll("[data-dir-default]").forEach(btn => btn.addEventListener("click", () => marcarPredeterminada(btn.dataset.dirDefault)));
  const avatarInput = container.querySelector("#avatarFileInput");
  container.querySelector("#btnAvatarFoto").addEventListener("click", () => avatarInput.click());
  avatarInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      perfil.foto = ev.target.result;
      await savePerfil();
      renderCuenta();
    };
    reader.readAsDataURL(file);
  });
}

// ── Sheet: editar perfil ────────────────────────────────────────────────────

function createPerfilEditSheet() {
  const overlay = document.createElement("div");
  overlay.className = "order-detail-overlay";
  overlay.id = "perfilEditOverlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="sheet-body">
        <h3 class="cart-title" style="margin-bottom:1.25rem">Editar perfil</h3>
        <form id="perfilForm" class="cliente-form">
          <div class="form-group">
            <label class="form-label" for="fPerfilNombre">Nombre</label>
            <input class="form-input" id="fPerfilNombre" name="nombre" type="text" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="fPerfilCredito">Crédito por devoluciones ($)</label>
            <input class="form-input" id="fPerfilCredito" name="credito" type="number" min="0" step="1" placeholder="0">
          </div>
          <button type="submit" class="btn-save-cliente">Guardar cambios</button>
        </form>
        <p class="perfil-credito-hint">El crédito se muestra en tu perfil principal.</p>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });

  overlay.querySelector("#perfilForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    perfil.nombre  = data.get("nombre").trim() || perfil.nombre;
    perfil.credito = parseFloat(data.get("credito")) || 0;
    await savePerfil();
    overlay.classList.remove("open");
    renderCuenta();
  });
}

function openPerfilEdit() {
  const overlay = document.getElementById("perfilEditOverlay");
  overlay.querySelector("#fPerfilNombre").value  = perfil.nombre;
  overlay.querySelector("#fPerfilCredito").value = perfil.credito || "";
  overlay.classList.add("open");
}

// ── Sheet: cerrar sesión ────────────────────────────────────────────────────

function createCerrarSesionSheet() {
  const overlay = document.createElement("div");
  overlay.className = "order-detail-overlay";
  overlay.id = "cerrarSesionOverlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="detail-sheet-handle-row"><div class="sheet-drag-handle"></div></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="sheet-body" style="text-align:center;padding:1rem 1.25rem 2rem">
        <p style="font-size:3rem;margin-bottom:0.5rem">👋</p>
        <h3 class="cart-title" style="margin-bottom:0.5rem">¿Cerrar sesión?</h3>
        <p style="color:#666;font-size:0.9375rem;margin-bottom:1.75rem">Tus datos se conservan en este dispositivo.</p>
        <button class="btn-save-cliente" id="btnConfirmarCerrar" style="background:#130016;color:#fff;margin-bottom:0.75rem">Sí, cerrar sesión</button>
        <button class="btn-cerrar-abono" id="btnCancelarCerrar">Cancelar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.querySelector("#btnCancelarCerrar").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });

  overlay.querySelector("#btnConfirmarCerrar").addEventListener("click", () => {
    clearSession();
    location.reload();
  });
}

function openCerrarSesion() {
  document.getElementById("cerrarSesionOverlay").classList.add("open");
}

// ── Render: Cobros ──────────────────────────────────────────────────────────

function renderCobros() {
  const container = document.querySelector("#cobros .view-content");

  if (!clientes.length) {
    container.innerHTML = `
      <div class="cobros-header">
        <div class="section-header-row">
          <h2 class="catalog-title">Cuentas</h2>
          <button class="btn-refresh" id="btnRefreshCobros" aria-label="Actualizar cuentas">${REFRESH_SVG}</button>
        </div>
      </div>
      <div class="clientes-empty">
        <p class="clientes-empty-text">Aún no tienes cuentas registradas</p>
      </div>`;
    attachRefreshBtn('btnRefreshCobros', loadCobrosData, renderCobros);
    return;
  }

  const totalPorCobrar = clientes.reduce((sum, c) => {
    const tp   = (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
    const tpag = (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
    return sum + Math.max(0, tp - tpag);
  }, 0);

  const cards = clientes.map((c) => {
    const totalPrendas = (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
    const totalPagado  = (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
    const saldo = totalPrendas - totalPagado;
    const alCorriente = saldo <= 0;
    return `
      <article class="cobro-cliente-card" data-id="${c.id}" role="button" tabindex="0">
        <div class="cobro-cliente-head">
          <h3 class="cobro-cliente-nombre">${c.nombre}</h3>
          ${alCorriente
            ? `<span class="cobro-badge cobro-badge--ok">Al corriente</span>`
            : `<span class="cobro-badge cobro-badge--debe">${formatPeso(saldo)}</span>`}
        </div>
        <div class="cobro-cliente-body">
          <div class="cobro-stat">
            <span class="cobro-stat-label">Prendas</span>
            <span class="cobro-stat-val">${c.compras.length}</span>
          </div>
          <div class="cobro-stat">
            <span class="cobro-stat-label">Vendido</span>
            <span class="cobro-stat-val">${formatPeso(totalPrendas)}</span>
          </div>
          <div class="cobro-stat">
            <span class="cobro-stat-label">Pagado</span>
            <span class="cobro-stat-val">${formatPeso(totalPagado)}</span>
          </div>
        </div>
      </article>`;
  }).join("");

  container.innerHTML = `
    <div class="cobros-header">
      <div class="section-header-row">
        <div>
          <h2 class="catalog-title">Cuentas</h2>
          <p class="catalog-subtitle">${clientes.length} clienta${clientes.length !== 1 ? "s" : ""}</p>
        </div>
        <button class="btn-refresh" id="btnRefreshCobros" aria-label="Actualizar cuentas">${REFRESH_SVG}</button>
      </div>
    </div>
    <button class="btn-cobrar-hoy" id="btnCobrarHoy">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
      Cobrar hoy
    </button>
    <div class="cobros-total-bar">
      <span class="cobros-total-label">Total por cobrar</span>
      <span class="cobros-total-value">${formatPeso(totalPorCobrar)}</span>
    </div>
    <div class="clientes-search-row">
      <input class="search-input" id="cuentasBusqueda" type="search"
             placeholder="Buscar clienta…" autocomplete="off" autocorrect="off"
             spellcheck="false">
    </div>
    <div class="cobros-list" id="cobrosListContainer">${cards}</div>`;

  attachRefreshBtn('btnRefreshCobros', loadCobrosData, renderCobros);

  container.querySelector('#btnCobrarHoy').addEventListener('click', openCobrarHoy);

  container.querySelector("#cuentasBusqueda").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    container.querySelectorAll(".cobro-cliente-card").forEach((card) => {
      const nombre = card.querySelector(".cobro-cliente-nombre").textContent.toLowerCase();
      card.style.display = nombre.includes(q) ? "" : "none";
    });
  });

  container.querySelector(".cobros-list").addEventListener("click", (e) => {
    const card = e.target.closest(".cobro-cliente-card");
    if (card) openCobrosDetail(card.dataset.id);
  });
}

// ── Cobrar hoy ──────────────────────────────────────────────────────────────

function getMensajeCobro(c, saldo) {
  const ahora = Date.now();
  const ms72h = 72 * 60 * 60 * 1000;
  const fechaRec = c.ultimoRecordatorioFecha ? new Date(c.ultimoRecordatorioFecha).getTime() : null;
  const dentrodeDentro72 = fechaRec && (ahora - fechaRec) < ms72h && c.ultimoRecordatorioTipo === 1;

  if (dentrodeDentro72) {
    // Verificar si pagó algo DESPUÉS del recordatorio
    const pagoDespues = (c.pagos || []).some(p => p.fecha && new Date(p.fecha).getTime() > fechaRec);
    if (!pagoDespues) return 2; // Sin pago desde el recordatorio → Mensaje 2
  }
  return 1;
}

function buildMensajeCobro(c, saldo, tipo) {
  const prendas = (c.compras || []).map(v => v.prenda).filter(Boolean);
  const prendasStr = prendas.length === 1
    ? `la prenda *${prendas[0]}*`
    : prendas.map(n => `*${n}*`).join(', ');

  if (tipo === 1) {
    return `Hola ${c.nombre}, buen día. Solo para recordarte que tenemos un saldo pendiente por *${formatPeso(saldo)}* por ${prendasStr}. Gracias. Saludos.`;
  }
  // Mensaje 2 — aleatorio A o B
  return Math.random() < 0.5
    ? `Hola ${c.nombre}, ¿sí tienes mis datos para la transferencia verdad? ¿O será en efectivo? 😊`
    : `Hola ${c.nombre}, solo para recordarte del pago, porque luego a mí también se me pasa jaja. ¿Sí tienes mis datos? 😊`;
}

function createCobrarHoySheet() {
  if (document.getElementById('cobrarHoyOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'cobrarHoyOverlay';
  overlay.className = 'order-detail-overlay';
  overlay.innerHTML = `
    <div class="order-detail-sheet cobrar-hoy-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <h3 class="cobrar-hoy-titulo">Cobrar hoy</h3>
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="cobrarHoyBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
  overlay.querySelector('.btn-sheet-close').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.querySelector('#cobrarHoyBody').addEventListener('click', async e => {
    const btn = e.target.closest('.btn-cobro-wa');
    if (!btn) return;
    const clienteId = btn.dataset.clienteId;
    const tipo      = parseInt(btn.dataset.tipo);
    const c = clientes.find(x => x.id === clienteId);
    if (!c) return;
    // Registrar recordatorio en Supabase y en memoria
    const ahora = new Date().toISOString();
    await db.from('clientes').update({
      ultimo_recordatorio_fecha: ahora,
      ultimo_recordatorio_tipo:  tipo,
    }).eq('id', clienteId);
    c.ultimoRecordatorioFecha = ahora;
    c.ultimoRecordatorioTipo  = tipo;
    // Refrescar el tag de tipo en la card sin cerrar el sheet
    const tag = btn.closest('.cobro-hoy-card')?.querySelector('.cobro-hoy-tipo');
    if (tag) { tag.textContent = tipo === 2 ? 'Recordatorio 2' : 'Recordatorio 1'; tag.dataset.tipo = tipo; }
  });
}

function openCobrarHoy() {
  createCobrarHoySheet();
  const overlay = document.getElementById('cobrarHoyOverlay');
  const body    = document.getElementById('cobrarHoyBody');

  // Solo clientas sin abono en los últimos 10 días (o que nunca han abonado).
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 10);

  const pendientes = clientes.filter(c => {
    const tp  = (c.compras || []).reduce((s, v) => s + v.monto, 0);
    const tpg = (c.pagos   || []).reduce((s, p) => s + p.monto, 0);
    if (tp - tpg <= 0) return false;
    const fechas = (c.pagos || []).map(p => p.fecha).filter(Boolean);
    if (!fechas.length) return true; // nunca ha abonado
    const ultimoAbono = fechas.reduce((max, f) => (f > max ? f : max));
    return new Date(ultimoAbono) < cutoff;
  });

  if (!pendientes.length) {
    body.innerHTML = `<div class="cobrar-hoy-empty">
      <p class="cobrar-hoy-empty-icon">🎉</p>
      <p class="cobrar-hoy-empty-text">¡Todo al corriente!<br>Ninguna clienta tiene más de 10 días sin abonar.</p>
    </div>`;
    overlay.classList.add('open');
    return;
  }

  body.innerHTML = pendientes.map(c => {
    const tp    = (c.compras || []).reduce((s, v) => s + v.monto, 0);
    const tpg   = (c.pagos   || []).reduce((s, p) => s + p.monto, 0);
    const saldo = tp - tpg;
    const tipo  = getMensajeCobro(c, saldo);
    const msg   = buildMensajeCobro(c, saldo, tipo);
    const tel   = (c.telefono || '').replace(/\D/g, '');
    const waUrl = `https://wa.me/52${tel}?text=${encodeURIComponent(msg)}`;
    const prendas = (c.compras || []).map(v => v.prenda).filter(Boolean);

    return `
      <div class="cobro-hoy-card" data-id="${c.id}">
        <div class="cobro-hoy-head">
          <div>
            <p class="cobro-hoy-nombre">${c.nombre}</p>
            <p class="cobro-hoy-prendas">${prendas.join(' · ') || '—'}</p>
          </div>
          <div class="cobro-hoy-right">
            <span class="cobro-hoy-saldo">${formatPeso(saldo)}</span>
            <span class="cobro-hoy-tipo" data-tipo="${tipo}">${tipo === 2 ? 'Recordatorio 2' : 'Recordatorio 1'}</span>
          </div>
        </div>
        <a class="btn-cobro-wa" href="${waUrl}" target="_blank" rel="noopener noreferrer"
           data-cliente-id="${c.id}" data-tipo="${tipo}">
          <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" aria-hidden="true"><path d="${WA_PATH}"/></svg>
          Enviar mensaje ${tipo === 2 ? '2' : '1'}
        </a>
      </div>`;
  }).join('');

  overlay.classList.add('open');
}

function createCobrosDetailSheet() {
  if (document.getElementById("cobrosDetailOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "cobrosDetailOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="cobrosDetailBody"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.querySelector(".sheet-body").addEventListener("click", async (e) => {
    if (e.target.closest(".btn-registrar-abono")) {
      openAbonoForm(overlay.dataset.clienteId);
      return;
    }
    const delBtn = e.target.closest(".btn-delete-abono");
    if (delBtn) {
      if (!confirm("¿Seguro que quieres eliminar este abono?")) return;
      const abonoId   = delBtn.dataset.abonoId;
      const clienteId = overlay.dataset.clienteId;
      delBtn.disabled = true;
      const { error } = await db.from('abonos').delete().eq('id', abonoId);
      if (error) { delBtn.disabled = false; console.error('delete abono:', error); return; }
      const c = clientes.find((cl) => cl.id === clienteId);
      if (c) c.pagos = (c.pagos || []).filter((p) => p.id !== abonoId);
      openCobrosDetail(clienteId);
      renderCobros();
    }
  });
}

function openCobrosDetail(id) {
  const c = clientes.find((cl) => cl.id === id);
  if (!c) return;

  const totalPrendas = (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
  const totalPagado  = (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
  const saldo = totalPrendas - totalPagado;
  const alCorriente = saldo <= 0;

  const comprasHTML = c.compras.length
    ? c.compras.map((comp) => `
        <div class="cta-swipe-wrap" data-venta-id="${comp.id}">
          <div class="cta-row">
            <div class="cta-info">
              ${(comp.numero || comp.prendaId) ? `<p class="cta-prenda-id">ID: ${comp.numero || formatZtId(comp.prendaId)}</p>` : ""}
              <p class="cta-nombre">${comp.prenda}</p>
              <p class="cta-meta">${comp.marca} · ${formatFecha(comp.fecha)}</p>
            </div>
            <span class="cta-monto">${formatPeso(comp.monto)}</span>
          </div>
          <button class="cta-delete-btn" aria-label="Eliminar venta">Eliminar</button>
        </div>`).join("")
    : `<p class="cta-empty">Sin prendas registradas</p>`;

  const pagosHTML = (c.pagos || []).length
    ? [...(c.pagos || [])].reverse().map((p) => `
        <div class="cta-row">
          <div class="cta-info">
            <p class="cta-nombre">Abono</p>
            <p class="cta-meta">${formatFecha(p.fecha)}</p>
          </div>
          <div class="cta-row-end">
            <span class="cta-monto cta-monto--abono">${formatPeso(p.monto)}</span>
            <button class="btn-delete-abono" data-abono-id="${p.id}" aria-label="Eliminar abono">✕</button>
          </div>
        </div>`).join("")
    : `<p class="cta-empty">Sin abonos registrados</p>`;

  const overlay = document.getElementById("cobrosDetailOverlay");
  overlay.dataset.clienteId = c.id;

  document.getElementById("cobrosDetailBody").innerHTML = `
    <h3 class="detail-nombre" style="margin-bottom:1.25rem">${c.nombre}</h3>
    <p class="sheet-section-label">Prendas vendidas (${c.compras.length})</p>
    <div class="cta-list">${comprasHTML}</div>
    <div class="cta-subtotal">
      <span class="cta-subtotal-label">Total prendas</span>
      <span class="cta-subtotal-val">${formatPeso(totalPrendas)}</span>
    </div>
    <p class="sheet-section-label" style="margin-top:1.5rem">Abonos registrados</p>
    <div class="cta-list">${pagosHTML}</div>
    <div class="cta-subtotal">
      <span class="cta-subtotal-label">Total pagado</span>
      <span class="cta-subtotal-val">${formatPeso(totalPagado)}</span>
    </div>
    <div class="cta-saldo ${alCorriente ? "cta-saldo--ok" : "cta-saldo--debe"}">
      <span class="cta-saldo-label">Saldo restante</span>
      <span class="cta-saldo-val">${alCorriente ? "Al corriente" : formatPeso(saldo)}</span>
    </div>
    <button class="btn-registrar-abono">+ Registrar abono</button>`;

  overlay.classList.add("open");
  attachSwipeToDeleteVentas(id);
}

function attachSwipeToDeleteVentas(clienteId) {
  const DELETE_W = 80;   // ancho del botón rojo (px)
  const THRESHOLD = 40;  // px mínimos para que se quede abierto

  document.querySelectorAll('.cta-swipe-wrap').forEach(wrap => {
    const row = wrap.querySelector('.cta-row');
    const btn = wrap.querySelector('.cta-delete-btn');
    if (!row || !btn) return;

    let startX = 0;
    let startOffset = 0; // posición visual al iniciar el toque
    let offset = 0;      // posición actual
    let tracking = false;

    const getOffset = () => {
      const m = new DOMMatrix(getComputedStyle(row).transform);
      return isNaN(m.e) ? 0 : m.e;
    };

    const snapTo = (target, animate = true) => {
      offset = target;
      row.style.transition = animate ? 'transform 0.22s ease' : 'none';
      row.style.transform = `translateX(${offset}px)`;
    };

    wrap.addEventListener('touchstart', e => {
      startX       = e.touches[0].clientX;
      startOffset  = getOffset();
      tracking     = true;
      row.style.transition = 'none';
    }, { passive: true });

    wrap.addEventListener('touchmove', e => {
      if (!tracking) return;
      const dx = e.touches[0].clientX - startX;
      offset = Math.max(-DELETE_W, Math.min(0, startOffset + dx));
      row.style.transform = `translateX(${offset}px)`;
    }, { passive: true });

    wrap.addEventListener('touchend', () => {
      if (!tracking) return;
      tracking = false;
      if (offset < -THRESHOLD) {
        snapTo(-DELETE_W);
      } else {
        snapTo(0);
      }
    }, { passive: true });

    wrap.addEventListener('touchcancel', () => { tracking = false; snapTo(0); }, { passive: true });

    // Tocar la fila cuando está abierta → cerrar
    row.addEventListener('click', () => {
      if (getOffset() < -10) snapTo(0);
    });

    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta venta del historial?')) {
        snapTo(0);
        return;
      }
      const ventaId = wrap.dataset.ventaId;
      btn.disabled = true;
      const { error } = await db.from('ventas').delete().eq('id', ventaId);
      if (error) {
        console.error('[swipe-delete-venta]', error);
        btn.disabled = false;
        showToast('Error al eliminar la venta.');
        snapTo(0);
        return;
      }
      const c = clientes.find(cl => cl.id === clienteId);
      if (c) c.compras = (c.compras || []).filter(v => v.id !== ventaId);
      openCobrosDetail(clienteId);
      renderCobros();
    });
  });
}

function createAbonoFormSheet() {
  if (document.getElementById("abonoFormOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "abonoFormOverlay";
  overlay.className = "order-detail-overlay";
  overlay.innerHTML = `
    <div class="order-detail-sheet">
      <div class="sheet-drag-handle"></div>
      <div class="sheet-topbar">
        <button class="btn-sheet-close" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="sheet-body" id="abonoSheetBody"></div>
    </div>`;
  document.body.appendChild(overlay);

  function closeAbono() {
    overlay.classList.remove("open");
    const id = overlay.dataset.clienteId;
    if (id) { openCobrosDetail(id); renderCobros(); }
  }

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeAbono();
  });
  overlay.querySelector(".btn-sheet-close").addEventListener("click", closeAbono);
}

function _showAbonoConfirmacion(overlay, c, monto, fecha) {
  const totalPrendas = (c.compras || []).reduce((s, comp) => s + comp.monto, 0);
  const totalPagado  = (c.pagos   || []).reduce((s, p)    => s + p.monto,    0);
  const saldo = totalPrendas - totalPagado;
  const alCorriente = saldo <= 0;

  // c.pagos ya incluye el abono recién registrado (se agrega antes de llamar aquí)
  const mensaje = alCorriente
    ? `Hola ${c.nombre}, te confirmo tu abono de ${formatPeso(monto)}. ¡Con este quedamos a mano, muchas gracias! 🙏`
    : `Hola ${c.nombre}, te confirmo que recibí tu abono de ${formatPeso(monto)}. ¡Gracias! 🙏 Tu saldo pendiente total es de ${formatPeso(saldo)}. Cualquier duda me avisas.`;

  const waUrl = `https://wa.me/52${c.telefono}?text=${encodeURIComponent(mensaje)}`;

  document.getElementById("abonoSheetBody").innerHTML = `
    <div class="abono-conf">
      <div class="abono-conf-icon">✅</div>
      <p class="abono-conf-title">Abono registrado</p>
      <p class="abono-conf-detalle">${formatPeso(monto)} · ${formatFecha(fecha)}</p>
      <div class="abono-conf-saldo ${alCorriente ? "abono-conf-saldo--ok" : "abono-conf-saldo--debe"}">
        <span class="abono-conf-saldo-label">Saldo restante</span>
        <span class="abono-conf-saldo-val">${alCorriente ? "Al corriente" : formatPeso(saldo)}</span>
      </div>
      <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-wa-comprobante">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>
        Enviar comprobante por WhatsApp
      </a>
      <button class="btn-cerrar-abono">Cerrar</button>
    </div>`;

  document.querySelector(".btn-cerrar-abono").addEventListener("click", () => {
    overlay.classList.remove("open");
    openCobrosDetail(c.id);
    renderCobros();
  });
}

function openAbonoForm(clienteId) {
  const overlay = document.getElementById("abonoFormOverlay");
  overlay.dataset.clienteId = clienteId;

  document.getElementById("abonoSheetBody").innerHTML = `
    <h3 class="cart-title" style="margin-bottom:1.25rem">Registrar abono</h3>
    <form id="abonoForm" class="cliente-form">
      <div class="form-group">
        <label class="form-label" for="fFechaAbono">Fecha</label>
        <input class="form-input" id="fFechaAbono" name="fecha" type="date" required>
      </div>
      <div class="form-group">
        <label class="form-label" for="fMontoAbono">Monto del abono</label>
        <input class="form-input" id="fMontoAbono" name="monto" type="number"
               min="1" step="1" placeholder="Ej. 200" required>
      </div>
      <button type="submit" class="btn-save-cliente">Guardar abono</button>
    </form>`;

  overlay.querySelector("#fFechaAbono").value = new Date().toISOString().split("T")[0];
  overlay.classList.add("open");

  overlay.querySelector("#abonoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    const clienteId = overlay.dataset.clienteId;
    const c = clientes.find((cl) => cl.id === clienteId);
    if (!c) { btn.disabled = false; btn.textContent = "Guardar abono"; return; }
    const data = new FormData(e.target);
    const fecha = data.get("fecha");
    const monto = parseFloat(data.get("monto")) || 0;
    const { data: abono, error } = await db.from('abonos').insert({
      cliente_id: clienteId,
      vendedora_id: VENDEDORA_ID,
      monto,
      fecha,
    }).select().single();
    btn.disabled = false;
    btn.textContent = "Guardar abono";
    if (error || !abono) return;
    if (!c.pagos) c.pagos = [];
    c.pagos.push({ id: abono.id, fecha: abono.fecha, monto: abono.monto });
    _showAbonoConfirmacion(overlay, c, monto, fecha);
    // Puntos: verificar si la clienta quedó al corriente
    const totalVentas = (c.compras || []).reduce((s, v) => s + v.monto, 0);
    const totalPagado = (c.pagos   || []).reduce((s, p) => s + p.monto, 0);
    if (totalVentas > 0 && totalPagado >= totalVentas) actualizarStats('venta_cobrada_completa');
  });
}

// ── Navegación ──────────────────────────────────────────────────────────────

function showView(viewId) {
  if (!VIEWS.includes(viewId)) viewId = "catalogo";

  document.querySelectorAll(".view").forEach((section) => {
    const isActive = section.id === viewId;
    section.classList.toggle("active", isActive);
    section.hidden = !isActive;
  });

  document.querySelectorAll(".nav-item").forEach((link) => {
    link.classList.toggle("active", link.dataset.view === viewId);
  });

  if (viewId === "catalogo" && 'clearAppBadge' in navigator) navigator.clearAppBadge();
  if (viewId === "cobros") renderCobros();
  if (viewId === "cuenta") {
    // SELECT fresco de visionaria_stats y del crédito antes de renderizar
    Promise.all([loadVisionariaStats(), loadCreditoVendedora()]).then(() => renderCuenta()).catch(() => renderCuenta());
  }
}

function getViewFromHash() {
  const hash = location.hash.replace("#", "");
  return VIEWS.includes(hash) ? hash : "catalogo";
}

function navigate(viewId) {
  history.replaceState(null, "", `#${viewId}`);
  showView(viewId);
}

document.querySelector(".bottom-nav").addEventListener("click", (e) => {
  const link = e.target.closest(".nav-item");
  if (!link) return;
  e.preventDefault();
  navigate(link.dataset.view);
});

window.addEventListener("hashchange", () => {
  showView(getViewFromHash());
});

// ── Botón de actualizar sección ──────────────────────────────────────────────

function attachRefreshBtn(btnId, loadFn, renderFn) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    btn.classList.add('btn-refresh--spinning');
    btn.disabled = true;
    try {
      await loadFn();
      renderFn(); // re-renderiza el contenedor completo (crea un botón nuevo)
    } catch (err) {
      console.error('[refresh]', btnId, err);
      btn.classList.remove('btn-refresh--spinning');
      btn.disabled = false;
    }
  });
}

// ── Init ────────────────────────────────────────────────────────────────────

async function initApp() {
  document.querySelector("#catalogo .view-content").innerHTML =
    '<div class="catalog-loading"><span>Cargando catálogo…</span></div>';

  await loadPerfil();
  await Promise.all([loadCatalogo(), loadInventario(), loadPedidos(), loadDevoluciones(), loadClientes(), loadPrestamos(), loadPrestamosConversion(), loadVisionariaStats(), loadDirecciones()]);
  await loadCobrosData();
  await checkResetTemporada();

  renderCatalog();
  renderPedidos();
  renderClientes();
  renderCobros();
  renderMisPrendas();
  renderCuenta();
  showView(getViewFromHash());

  db.channel(`pedidos-rt-${VENDEDORA_ID}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'pedidos',
      filter: `vendedora_id=eq.${VENDEDORA_ID}`,
    }, async () => {
      await loadPedidos();
      renderPedidos();
    })
    .subscribe();

  db.channel('prendas-catalogo-rt')
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'prendas',
    }, async () => {
      await loadCatalogo();
      renderCatalog();
    })
    .subscribe();

}

(async () => {
  createOrderDetailSheet();
  createClienteDetailSheet();
  createClienteFormSheet();
  createClienteEditSheet();
  createVentaFormSheet();
  createDevolucionSheet();
  createVendidaSheet();
  createPrestadaSheet();
  createVenderPrestadaSheet();
  createIntentoSheet();
  createMeLaQuedoSheet();
  createCobrarHoySheet();
  createCobrosDetailSheet();
  createAbonoFormSheet();
  createCartSheet();
  createGaleriaSheet();
  createPrendaDetalleSheet();
  createPerfilEditSheet();
  createCerrarSesionSheet();
  document.getElementById("cartBtn").addEventListener("click", openCartSheet);

  initLoginForm();

  const session = getSession();
  if (!session) return; // login screen ya está visible por defecto

  VENDEDORA_ID = session.id;
  perfil = { nombre: session.nombre, credito: 0, foto: null };
  hideLoginScreen();
  await initApp();
})();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    // Registro del SW: actualiza en segundo plano sin aviso visual al usuario
    navigator.serviceWorker.register("./sw.js");
  });
}
