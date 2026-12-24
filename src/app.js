import { api, authApi, getSession, setSession } from './api.js';
import { fakeProduct, fakeShop } from './fake-data.js';

const PAGE_SIZE = 12;
const SERVER_LIMIT = 50; // fixed by the server for search and a shop's own lists
const CATEGORIES = { Clothing: 'Thời trang', Electronics: 'Điện tử', Furniture: 'Nội thất' };
const ATTRIBUTES = {
    Clothing: ['brand', 'size', 'material'],
    Electronics: ['brand', 'model', 'color'],
    Furniture: ['brand', 'size', 'material'],
};
const ATTRIBUTE_LABELS = {
    brand: 'Thương hiệu',
    size: 'Kích thước',
    material: 'Chất liệu',
    model: 'Mẫu',
    color: 'Màu sắc',
};

const $ = (id) => document.getElementById(id);
const main = $('main');
const price = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const count = new Intl.NumberFormat('vi-VN');

// ---- DOM helpers ----
const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue;
        if (key in node) node[key] = value;
        else node.setAttribute(key, value);
    }
    node.append(...children.flat().filter((child) => child != null && child !== false));
    return node;
};
const link = (href, props, ...children) => el('a', { href, 'data-link': '', ...props }, ...children);
const heading = (text) => el('h1', { tabIndex: -1 }, text);

let toastTimer;
const toast = (text) => {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 5000);
};

const photo = (src, alt = '') => {
    const box = el('div', { className: 'photo' });
    const img = el('img', { alt, loading: 'lazy' });
    img.onerror = () => box.replaceChildren(el('span', {}, 'Chưa có ảnh'));
    img.src = src;
    box.append(img);
    return box;
};

const notice = (title, text, ...actions) =>
    el(
        'div',
        { className: 'notice' },
        el('h2', {}, title),
        el('p', {}, text),
        actions.length > 0 && el('div', { className: 'actions' }, actions),
    );

const productCard = (p) =>
    link(
        `/san-pham/${p._id}`,
        { className: 'card' },
        photo(p.product_thumb),
        el('h3', {}, p.product_name),
        el('p', { className: 'price' }, price.format(p.product_price)),
    );

const productGrid = (products) => el('div', { className: 'grid' }, products.map(productCard));
const skeletonGrid = () =>
    el(
        'div',
        { className: 'grid', 'aria-label': 'Đang tải sản phẩm' },
        Array.from({ length: 8 }, () =>
            el('div', { className: 'card loading' }, el('div', { className: 'photo' }), el('i')),
        ),
    );

// disables the buttons while working and shows a failure next to them
const handleSubmit = (form, handler) => {
    const error = el('p', { className: 'form-error', role: 'alert' });
    form.querySelector('.actions').before(error);
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const buttons = form.querySelectorAll('button');
        error.textContent = '';
        buttons.forEach((b) => (b.disabled = true));
        try {
            await handler(new FormData(form), event.submitter);
        } catch (e) {
            if (e.status === 401 && !getSession()) return requireLogin(e.message);
            error.textContent = e.message;
        } finally {
            buttons.forEach((b) => (b.disabled = false));
        }
    });
    return form;
};

const field = (label, input, hint) =>
    el('label', { className: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));

const fill = (form, values) => {
    for (const [name, value] of Object.entries(values)) form.elements[name].value = value;
};
// call it behind import.meta.env.DEV, so a build drops the button and the fake data
const fakeButton = (onclick) =>
    el('button', { type: 'button', className: 'quiet fake', onclick }, 'Điền dữ liệu mẫu');

// ---- pages: each returns { title, content } and may show a loading state first ----
const homePage = async ({ params, loading }) => {
    if (params.has('q')) return searchPage(params.get('q'), loading);

    const type = params.get('loai') ?? '';
    const shop = params.get('shop') ?? '';
    const sort = params.get('sap-xep') === 'cu-nhat' ? 'cu-nhat' : '';
    const page = Math.max(1, Number.parseInt(params.get('trang'), 10) || 1);
    const url = (changes) => {
        const next = new URLSearchParams();
        const values = { loai: type, shop, 'sap-xep': sort, ...changes };
        for (const [key, value] of Object.entries(values)) if (value) next.set(key, value);
        return next.size ? `/?${next}` : '/';
    };

    const title = shop ? 'Sản phẩm của shop' : (CATEGORIES[type] ?? 'Hàng mới lên sạp');
    const sortSelect = el(
        'select',
        { onchange: (event) => navigate(url({ 'sap-xep': event.target.value })) },
        el('option', { value: '' }, 'Mới nhất'),
        el('option', { value: 'cu-nhat' }, 'Cũ nhất'),
    );
    sortSelect.value = sort;
    const top = [
        heading(title),
        el(
            'div',
            { className: 'filters' },
            el(
                'nav',
                { className: 'tabs', 'aria-label': 'Danh mục' },
                [['', 'Tất cả'], ...Object.entries(CATEGORIES)].map(([value, label]) =>
                    link(
                        url({ loai: value }),
                        { 'aria-current': value === type ? 'page' : undefined },
                        label,
                    ),
                ),
            ),
            el('label', { className: 'sort' }, 'Sắp xếp', sortSelect),
        ),
        shop && el('p', {}, link('/', {}, 'Xem tất cả các shop')),
    ];
    loading(top, skeletonGrid());

    const list = (limit, pageNumber) => {
        const query = new URLSearchParams({ limit, page: pageNumber, sort: sort || 'ctime' });
        if (type) query.set('product_type', type);
        if (shop) query.set('product_shop', shop);
        return api('GET', `/product?${query}`);
    };
    // the API gives no total: a one-item request tells whether a next page exists
    const [products, next] = await Promise.all([
        list(PAGE_SIZE, page),
        list(1, page * PAGE_SIZE + 1),
    ]);

    const body = products.length
        ? productGrid(products)
        : notice(
              page > 1 ? 'Hết hàng để xem rồi' : 'Sạp chưa có hàng',
              page > 1
                  ? 'Trang này không còn sản phẩm nào.'
                  : 'Chưa có sản phẩm nào được đăng bán ở đây. Bạn có thể là người đầu tiên.',
              page > 1
                  ? link(url({}), { className: 'button' }, 'Về trang đầu')
                  : link('/ban-hang/moi', { className: 'button' }, 'Đăng sản phẩm'),
          );
    const pager = (page > 1 || next.length > 0) &&
        products.length > 0 &&
        el(
            'nav',
            { className: 'pager', 'aria-label': 'Phân trang' },
            page > 1 &&
                link(url({ trang: page > 2 ? page - 1 : '' }), { className: 'button quiet' }, 'Trang trước'),
            el('span', {}, `Trang ${page}`),
            next.length > 0 &&
                link(url({ trang: page + 1 }), { className: 'button quiet' }, 'Trang sau'),
        );
    return { title, content: [top, body, pager] };
};

const searchPage = async (q, loading) => {
    // same rule as the server: blank or only quotes lists every product
    const hasTerm = q.replaceAll('"', '').trim() !== '';
    const title = hasTerm ? `Kết quả cho “${q}”` : 'Tất cả sản phẩm';
    loading(heading(title), skeletonGrid());
    const products = await api('GET', `/product/search/${encodeURIComponent(q)}`);
    return {
        title,
        content: [
            heading(title),
            products.length
                ? productGrid(products)
                : notice(
                      'Không tìm thấy sản phẩm nào',
                      hasTerm
                          ? 'Thử từ khoá ngắn hơn, hoặc xem theo danh mục.'
                          : 'Chưa có sản phẩm nào được đăng bán.',
                      link('/', { className: 'button' }, 'Về trang chủ'),
                  ),
            products.length === SERVER_LIMIT &&
                el(
                    'p',
                    { className: 'muted limit' },
                    `Đang hiện ${SERVER_LIMIT} sản phẩm ${hasTerm ? 'khớp nhất' : 'mới nhất'}.`,
                ),
        ],
    };
};

const productPage = async ({ id, loading }) => {
    loading(el('div', { className: 'detail loading' }, el('div', { className: 'photo' }), el('i')));
    const p = await api('GET', `/product/${encodeURIComponent(id)}`);
    const related = (
        await api('GET', `/product?limit=5&product_shop=${p.product_shop}`).catch(() => [])
    )
        .filter((other) => other._id !== p._id)
        .slice(0, 4);

    const specs = Object.entries(p.product_attributes ?? {}).filter(([, value]) => value);
    return {
        title: p.product_name,
        content: [
            el(
                'nav',
                { className: 'crumbs', 'aria-label': 'Đường dẫn' },
                link('/', {}, 'Trang chủ'),
                link(`/?loai=${p.product_type}`, {}, CATEGORIES[p.product_type]),
            ),
            el(
                'article',
                { className: 'detail' },
                photo(p.product_thumb, p.product_name),
                el(
                    'div',
                    {},
                    heading(p.product_name),
                    el('p', { className: 'price' }, price.format(p.product_price)),
                    el(
                        'p',
                        { className: p.product_quantity > 0 ? 'stock' : 'stock out' },
                        p.product_quantity > 0
                            ? `Còn ${count.format(p.product_quantity)} sản phẩm`
                            : 'Hết hàng',
                    ),
                    p.product_description &&
                        el('p', { className: 'description' }, p.product_description),
                    specs.length > 0 &&
                        el(
                            'dl',
                            {},
                            specs.map(([key, value]) => [
                                el('dt', {}, ATTRIBUTE_LABELS[key] ?? key),
                                el('dd', {}, String(value)),
                            ]).flat(),
                        ),
                    link(
                        `/?shop=${p.product_shop}`,
                        { className: 'button quiet' },
                        'Xem gian hàng của shop',
                    ),
                ),
            ),
            related.length > 0 &&
                el('section', {}, el('h2', {}, 'Cùng shop này'), productGrid(related)),
        ],
    };
};

const authPage = async ({ signup, params }) => {
    if (getSession()) return redirect('/ban-hang');
    const next = params.get('tiep') ?? '';
    const suffix = next ? `?tiep=${encodeURIComponent(next)}` : '';
    const title = signup ? 'Mở sạp bán hàng' : 'Đăng nhập kênh người bán';
    const form = el(
        'form',
        { className: 'panel' },
        import.meta.env.DEV && signup && fakeButton(() => fill(form, fakeShop())),
        signup &&
            field(
                'Tên shop',
                el('input', { name: 'name', required: true, maxLength: 150, pattern: '.*\\S.*', autocomplete: 'organization' }),
            ),
        field('Email', el('input', { name: 'email', type: 'email', required: true, maxLength: 150, autocomplete: 'email' })),
        field(
            'Mật khẩu',
            el('input', {
                name: 'password',
                type: 'password',
                required: true,
                ...(signup ? { minLength: 6 } : {}),
                autocomplete: signup ? 'new-password' : 'current-password',
            }),
            signup && 'Ít nhất 6 ký tự',
        ),
        el('div', { className: 'actions' }, el('button', {}, signup ? 'Tạo shop' : 'Đăng nhập')),
    );
    handleSubmit(form, async (data) => {
        const body = Object.fromEntries(data);
        try {
            setSession(await api('POST', signup ? '/shop/signup' : '/shop/login', body));
        } catch (error) {
            if (error.status === 401) error.message = 'Email hoặc mật khẩu không đúng.';
            if (error.status === 409) error.message = 'Email này đã có shop. Hãy đăng nhập.';
            throw error;
        }
        // only paths of this site, never //other.site
        navigate(/^\/(?![/\\])/.test(next) ? next : '/ban-hang');
    });
    return {
        title,
        content: el(
            'div',
            { className: 'narrow' },
            heading(title),
            form,
            signup
                ? el('p', {}, 'Đã có shop? ', link(`/dang-nhap${suffix}`, {}, 'Đăng nhập'))
                : el('p', {}, 'Chưa có shop? ', link(`/dang-ky${suffix}`, {}, 'Mở sạp bán hàng')),
        ),
    };
};

const sellerPage = async ({ params, loading }) => {
    const drafts = params.get('muc') === 'nhap';
    const title = getSession().shop.name;
    const top = [
        el(
            'div',
            { className: 'title-row' },
            heading(title),
            link('/ban-hang/moi', { className: 'button' }, 'Thêm sản phẩm'),
        ),
        el(
            'nav',
            { className: 'tabs', 'aria-label': 'Sản phẩm của shop' },
            link('/ban-hang', { 'aria-current': drafts ? undefined : 'page' }, 'Đang bán'),
            link('/ban-hang?muc=nhap', { 'aria-current': drafts ? 'page' : undefined }, 'Bản nháp'),
        ),
    ];
    loading(top, el('p', { className: 'muted' }, 'Đang tải…'));
    const products = await authApi('GET', `/product/${drafts ? 'drafts' : 'published'}/all`);

    const toggle = async (event, p) => {
        event.target.disabled = true;
        try {
            await authApi('POST', `/product/${drafts ? 'publish' : 'unpublish'}/${p._id}`);
            toast(drafts ? `Đã đăng bán “${p.product_name}”` : `Đã gỡ “${p.product_name}” về bản nháp`);
            await render();
        } catch (error) {
            event.target.disabled = false;
            if (error.status === 401) return requireLogin(error.message);
            toast(error.message);
        }
    };
    const row = (p) =>
        el(
            'li',
            {},
            photo(p.product_thumb),
            el(
                'div',
                {},
                drafts
                    ? el('strong', {}, p.product_name)
                    : link(`/san-pham/${p._id}`, {}, p.product_name),
                el('p', { className: 'muted' }, CATEGORIES[p.product_type]),
            ),
            el('span', { className: 'price' }, price.format(p.product_price)),
            el(
                'span',
                { className: 'muted' },
                p.product_quantity > 0 ? `Kho: ${count.format(p.product_quantity)}` : 'Hết hàng',
            ),
            el(
                'button',
                {
                    className: drafts ? '' : 'quiet',
                    'aria-label': `${drafts ? 'Đăng bán' : 'Gỡ xuống'} ${p.product_name}`,
                    onclick: (event) => toggle(event, p),
                },
                drafts ? 'Đăng bán' : 'Gỡ xuống',
            ),
        );
    return {
        title,
        content: [
            top,
            products.length
                ? el('ul', { className: 'rows' }, products.map(row))
                : notice(
                      drafts ? 'Không có bản nháp nào' : 'Chưa bán sản phẩm nào',
                      drafts
                          ? 'Sản phẩm lưu nháp hoặc gỡ xuống sẽ nằm ở đây.'
                          : 'Thêm sản phẩm mới, hoặc đăng bán một bản nháp có sẵn.',
                      link('/ban-hang/moi', { className: 'button' }, 'Thêm sản phẩm'),
                  ),
            products.length === SERVER_LIMIT &&
                el('p', { className: 'muted' }, `Đang hiện ${SERVER_LIMIT} sản phẩm cập nhật gần nhất.`),
        ],
    };
};

const newProductPage = async () => {
    const text = (name, props) =>
        el('input', { name, required: true, pattern: '.*\\S.*', ...props });
    const attributes = el('div', { className: 'pair' });
    const showAttributes = (type) =>
        attributes.replaceChildren(
            ...ATTRIBUTES[type].map((name) =>
                field(
                    ATTRIBUTE_LABELS[name],
                    name === 'brand' ? text(name) : el('input', { name }),
                    name !== 'brand' && 'Không bắt buộc',
                ),
            ),
        );
    const type = el(
        'select',
        { name: 'product_type', onchange: () => showAttributes(type.value) },
        Object.entries(CATEGORIES).map(([value, label]) => el('option', { value }, label)),
    );
    showAttributes(type.value);

    const preview = el('div', { className: 'preview' }, photo('data:,'));
    const thumb = text('product_thumb', {
        type: 'url',
        pattern: 'https?://.+',
        placeholder: 'https://',
        title: 'Đường dẫn bắt đầu bằng http:// hoặc https://',
        onchange: () => preview.replaceChildren(photo(thumb.value || 'data:,')),
    });
    const form = el(
        'form',
        { className: 'panel' },
        import.meta.env.DEV && fakeButton(() => {
            const values = fakeProduct();
            type.value = values.product_type;
            showAttributes(type.value); // the attribute inputs depend on the category
            fill(form, values);
            thumb.onchange();
        }),
        field('Tên sản phẩm', text('product_name')),
        field('Danh mục', type),
        field('Mô tả', el('textarea', { name: 'product_description', rows: 4 }), 'Không bắt buộc'),
        el(
            'div',
            { className: 'pair' },
            field('Giá (₫)', el('input', { name: 'product_price', type: 'number', min: 0, required: true, inputMode: 'numeric' })),
            field('Số lượng trong kho', el('input', { name: 'product_quantity', type: 'number', min: 0, required: true, inputMode: 'numeric' })),
        ),
        attributes,
        field('Đường dẫn ảnh', thumb),
        preview,
        el(
            'div',
            { className: 'actions' },
            el('button', { value: 'publish' }, 'Đăng bán'),
            el('button', { value: 'draft', className: 'quiet' }, 'Lưu nháp'),
        ),
    );
    handleSubmit(form, async (data, submitter) => {
        const value = (name) => data.get(name).trim();
        const names = ATTRIBUTES[type.value];
        const created = await authApi('POST', '/product', {
            product_name: value('product_name'),
            product_type: type.value,
            product_description: value('product_description'),
            product_price: Number(value('product_price')),
            product_quantity: Number(value('product_quantity')),
            product_thumb: value('product_thumb'),
            product_attributes: Object.fromEntries(
                names.map((name) => [name, value(name)]).filter(([, v]) => v),
            ),
        });
        if (submitter?.value === 'draft') {
            toast('Đã lưu bản nháp');
            return navigate('/ban-hang?muc=nhap');
        }
        try {
            await authApi('POST', `/product/publish/${created._id}`);
        } catch {
            // it exists now: staying on the form would create it twice
            toast('Đã lưu bản nháp nhưng chưa đăng bán được. Hãy thử đăng lại.');
            return navigate('/ban-hang?muc=nhap');
        }
        toast(`Đã đăng bán “${created.product_name}”`);
        navigate('/ban-hang');
    });
    return {
        title: 'Thêm sản phẩm',
        content: el(
            'div',
            { className: 'narrow wide' },
            el('nav', { className: 'crumbs' }, link('/ban-hang', {}, 'Kênh người bán')),
            heading('Thêm sản phẩm'),
            form,
        ),
    };
};

// ---- routing ----
const ROUTES = [
    [/^\/$/, homePage],
    [/^\/san-pham\/([^/]+)$/, (ctx) => productPage({ ...ctx, id: ctx.match[1] })],
    [/^\/dang-nhap$/, authPage],
    [/^\/dang-ky$/, (ctx) => authPage({ ...ctx, signup: true })],
    [/^\/ban-hang$/, sellerPage, true],
    [/^\/ban-hang\/moi$/, newProductPage, true],
];

const navigate = (url) => {
    history.pushState(null, '', url);
    window.scrollTo(0, 0);
    return render({ focus: true });
};
const redirect = (url) => {
    history.replaceState(null, '', url);
    return render({ focus: true });
};
const requireLogin = (message) => {
    if (message) toast(message);
    return redirect(`/dang-nhap?tiep=${encodeURIComponent(location.pathname + location.search)}`);
};

const renderAccount = () => {
    const session = getSession();
    $('account').replaceChildren(
        ...(session
            ? [
                  link('/ban-hang', {}, 'Kênh người bán'),
                  el('button', { className: 'text', onclick: logout }, 'Đăng xuất'),
              ]
            : [
                  link('/dang-nhap', {}, 'Đăng nhập'),
                  link('/dang-ky', { className: 'button' }, 'Mở sạp'),
              ]),
    );
};

const logout = async (event) => {
    event.target.disabled = true;
    // signing out on this device must work even when the server cannot be reached
    await authApi('POST', '/shop/logout').catch(() => {});
    setSession(null);
    navigate('/');
};

let ticket = 0;
const render = async ({ focus = false } = {}) => {
    const mine = ++ticket;
    const params = new URLSearchParams(location.search);
    renderAccount();
    $('search').elements.q.value = params.get('q') ?? '';

    const show = (...content) => {
        if (mine !== ticket) return; // the visitor already moved on
        main.replaceChildren(...content.flat(3).filter(Boolean));
    };
    const route = ROUTES.find(([pattern]) => pattern.test(location.pathname));
    try {
        if (route?.[2] && !getSession()) return requireLogin();
        const page = route
            ? await route[1]({ params, match: location.pathname.match(route[0]), loading: show })
            : {
                  title: 'Không tìm thấy trang',
                  content: [
                      heading('Không tìm thấy trang'),
                      el('p', {}, link('/', {}, 'Về trang chủ')),
                  ],
              };
        if (!page || mine !== ticket) return; // redirected, or superseded
        show(page.content);
        document.title = `${page.title} | Sạp`;
    } catch (error) {
        if (mine !== ticket) return;
        if (error.status === 401) return requireLogin(error.message);
        const missing = error.status === 400 && location.pathname.startsWith('/san-pham/');
        document.title = 'Có lỗi | Sạp';
        show(
            heading(missing ? 'Sản phẩm không còn bán' : 'Không tải được trang'),
            el('p', {}, missing ? 'Người bán có thể đã gỡ sản phẩm này xuống.' : error.message),
            missing
                ? link('/', { className: 'button' }, 'Xem sản phẩm khác')
                : el('button', { onclick: () => render() }, 'Thử lại'),
        );
    }
    if (focus) main.querySelector('h1')?.focus({ preventScroll: true });
};

document.addEventListener('click', (event) => {
    const a = event.target.closest('a[data-link]');
    if (!a || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(a.getAttribute('href'));
});
$('search').addEventListener('submit', (event) => {
    event.preventDefault();
    const q = event.target.elements.q.value.trim();
    navigate(`/?q=${encodeURIComponent(q)}`);
});
window.addEventListener('popstate', () => render());
window.addEventListener('storage', (event) => event.key === 'session' && renderAccount());
render();
