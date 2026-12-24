const $ = (id) => document.getElementById(id);
const session = $('session').elements;
const SESSION_FIELDS = ['apiKey', 'clientId', 'accessToken', 'refreshToken'];
const ATTRIBUTES = {
    Clothing: { brand: 'Local', size: 'M', material: 'Cotton' },
    Electronics: { brand: 'Apple', model: 'iPhone', color: 'Black' },
    Furniture: { brand: 'Ikea', size: '120x60', material: 'Wood' },
};
let view = 'public';

const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
};

// ---- session: the inputs are the state, localStorage only survives reloads ----
const saveSession = () => {
    for (const f of SESSION_FIELDS) localStorage.setItem(f, session[f].value);
    localStorage.setItem('who', $('who').textContent);
};
const setSession = (shop, tokens) => {
    session.clientId.value = shop?._id ?? '';
    session.accessToken.value = tokens?.accessToken ?? '';
    session.refreshToken.value = tokens?.refreshToken ?? '';
    $('who').textContent = shop ? `${shop.name} (${shop.email})` : 'Chưa đăng nhập';
    saveSession();
};

// ---- requests ----
const log = (method, path, status, ms, request, response) => {
    if (!$('log').querySelector('details')) $('log').replaceChildren();
    const first = $('log').firstChild;
    if (first) first.open = false;
    const ok = status >= 200 && status < 300;
    $('log').prepend(
        el(
            'details',
            { open: true },
            el(
                'summary',
                {},
                el('b', { textContent: status || 'LỖI', className: ok ? '' : 'error' }),
                ` ${method} ${path} (${ms} ms)`,
            ),
            ...(request ? [el('pre', { textContent: JSON.stringify(request, null, 2) })] : []),
            el('pre', {
                textContent:
                    typeof response === 'string' ? response : JSON.stringify(response, null, 2),
            }),
        ),
    );
};

// returns { ok, message, metadata }; never throws, every call ends up in the log
const api = async (method, path, { body, auth = false } = {}) => {
    const headers = {};
    const put = (name, value) => value && (headers[name] = value);
    put('x-api-key', session.apiKey.value.trim());
    if (auth) {
        put('x-client-id', session.clientId.value.trim());
        put('authorization', session.accessToken.value.trim());
    }
    if (body) headers['content-type'] = 'application/json';

    const start = performance.now();
    let status = 0;
    let data;
    try {
        // /api is stripped by the proxy in vite.config.js
        const res = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) });
        status = res.status;
        const text = await res.text();
        try {
            data = JSON.parse(text);
        } catch {
            data = text;
        }
    } catch (error) {
        data = `Không gọi được server: ${error.message}`;
    }
    log(method, path, status, Math.round(performance.now() - start), body, data);
    return {
        ok: status >= 200 && status < 300,
        message: data?.message ?? String(data),
        metadata: data?.metadata,
    };
};

// empty inputs are left out, so required-field validation can be exercised
const formData = (form) =>
    Object.fromEntries([...new FormData(form)].filter(([, value]) => value !== ''));

// ---- products ----
const setPublish = async (id, action) => {
    const res = await api('POST', `/v1/api/product/${action}/${id}`, { auth: true });
    if (res.ok) await load();
};

const renderCard = (p, currentView) => {
    const actions = el('div', { className: 'row' });
    const button = (label, onclick) =>
        actions.append(el('button', { textContent: label, className: 'alt', onclick }));
    if (currentView === 'public') button('Chi tiết', () => showDetail(p._id));
    if (currentView === 'drafts') button('Đăng bán', () => setPublish(p._id, 'publish'));
    if (currentView === 'published') button('Gỡ xuống', () => setPublish(p._id, 'unpublish'));

    const lines = [
        `Giá: ${p.product_price}`,
        p.product_type && `${p.product_type}, số lượng ${p.product_quantity}`,
        p.product_description,
        p.product_attributes && JSON.stringify(p.product_attributes),
        `ID: ${p._id}`,
    ].filter(Boolean);
    return el(
        'article',
        {},
        el('img', { src: p.product_thumb, alt: '', loading: 'lazy' }),
        el(
            'div',
            {},
            el('h3', { textContent: p.product_name }),
            ...lines.map((textContent) => el('p', { textContent })),
            actions,
        ),
    );
};

let latest = 0;
const show = async (method, path, options) => {
    const ticket = ++latest;
    const currentView = view;
    const res = await api(method, path, options);
    if (ticket !== latest) return; // a newer list was requested meanwhile
    if (!res.ok) {
        $('list').replaceChildren(el('p', { className: 'error', textContent: res.message }));
        return;
    }
    const products = [res.metadata].flat();
    $('list').replaceChildren(
        ...(products.length
            ? products.map((p) => renderCard(p, currentView))
            : [el('p', { className: 'hint', textContent: 'Không có sản phẩm nào.' })]),
    );
};

const showDetail = (id) => show('GET', `/v1/api/product/${encodeURIComponent(id)}`);

const load = () => {
    $('publicTools').hidden = view !== 'public';
    for (const b of $('views').children) b.ariaPressed = String(b.dataset.view === view);
    if (view !== 'public') return show('GET', `/v1/api/product/${view}/all`, { auth: true });
    return show('GET', `/v1/api/product?${new URLSearchParams(formData($('filterForm')))}`);
};

// ---- events ----
const onSubmit = (id, handler) =>
    $(id).addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = event.submitter;
        if (button) button.disabled = true; // no double submit
        try {
            await handler(event.target, button);
        } finally {
            if (button) button.disabled = false;
        }
    });

onSubmit('authForm', async (form, button) => {
    const action = button?.value ?? 'login';
    const { name, email, password } = formData(form);
    const body = action === 'signup' ? { name, email, password } : { email, password };
    const res = await api('POST', `/v1/api/shop/${action}`, { body });
    if (res.ok) setSession(res.metadata.shop, res.metadata.tokens);
});

onSubmit('createForm', async (form) => {
    const { product_price, product_quantity, ...rest } = formData(form);
    const body = { ...rest, product_attributes: {} };
    if (product_price) body.product_price = Number(product_price);
    if (product_quantity) body.product_quantity = Number(product_quantity);
    for (const input of $('attrs').querySelectorAll('input')) {
        if (input.value) body.product_attributes[input.dataset.attr] = input.value;
    }
    const res = await api('POST', '/v1/api/product', { body, auth: true });
    if (res.ok) {
        view = 'drafts';
        await load();
    }
});

onSubmit('filterForm', load);
onSubmit('searchForm', (form) =>
    show('GET', `/v1/api/product/search/${encodeURIComponent(form.elements.q.value)}`),
);
onSubmit('detailForm', (form) => showDetail(form.elements.id.value.trim()));

$('session').addEventListener('input', saveSession);
$('session').addEventListener('submit', (event) => event.preventDefault());
$('refresh').onclick = async () => {
    const body = { refreshToken: session.refreshToken.value.trim() };
    const res = await api('POST', '/v1/api/shop/refresh-token', { body });
    if (res.ok) setSession(res.metadata.shop, res.metadata.tokens);
};
$('logout').onclick = async () => {
    const res = await api('POST', '/v1/api/shop/logout', { auth: true });
    if (res.ok) setSession();
};
$('health').onclick = () => api('GET', '/');
$('clearLog').onclick = () => $('log').replaceChildren();
$('views').onclick = (event) => {
    if (!event.target.dataset.view) return;
    view = event.target.dataset.view;
    load();
};

const renderAttributes = () => {
    const attributes = ATTRIBUTES[$('createForm').elements.product_type.value];
    $('attrs').replaceChildren(
        ...Object.entries(attributes).map(([key, value]) => {
            const input = el('input', { value });
            input.dataset.attr = key;
            return el('label', {}, key, input);
        }),
    );
};
$('createForm').elements.product_type.onchange = renderAttributes;

// ---- start ----
for (const f of SESSION_FIELDS) session[f].value = localStorage.getItem(f) ?? '';
$('who').textContent = localStorage.getItem('who') ?? 'Chưa đăng nhập';
renderAttributes();
load();
