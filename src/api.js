const KEY = 'session';

// { shop, tokens } or null; localStorage is the source of truth so tabs stay in sync
export const getSession = () => JSON.parse(localStorage.getItem(KEY));
export const setSession = (session) =>
    session ? localStorage.setItem(KEY, JSON.stringify(session)) : localStorage.removeItem(KEY);

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}

const MESSAGES = {
    0: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
    400: 'Thông tin chưa hợp lệ. Kiểm tra lại rồi thử lại.',
    401: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
    403: 'Bạn không có quyền thực hiện thao tác này.',
};

const send = async (method, path, body, session) => {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    if (session) {
        headers['x-client-id'] = session.shop._id;
        headers.authorization = session.tokens.accessToken;
    }
    let res;
    try {
        // the proxy strips /api and adds x-api-key, see vite.config.js
        res = await fetch(`/api/v1/api${path}`, {
            method,
            headers,
            body: body && JSON.stringify(body),
        });
    } catch {
        throw new ApiError(MESSAGES[0], 0);
    }
    if (!res.ok) {
        throw new ApiError(
            MESSAGES[res.status] ?? 'Máy chủ đang gặp sự cố. Thử lại sau ít phút.',
            res.status,
        );
    }
    return (await res.json()).metadata;
};

// The server ends the session when a refresh token is used twice, so only one
// request (across tabs too) may refresh; the others pick up the new tokens.
const refresh = (stale) =>
    navigator.locks.request('refresh-token', async () => {
        const current = getSession();
        if (!current || current.tokens.refreshToken !== stale.tokens.refreshToken) return current;
        try {
            const next = await send('POST', '/shop/refresh-token', {
                refreshToken: current.tokens.refreshToken,
            });
            setSession(next);
            return next;
        } catch (error) {
            if (error.status === 401 || error.status === 403) setSession(null);
            throw error.status === 403 ? new ApiError(MESSAGES[401], 401) : error;
        }
    });

export const api = (method, path, body) => send(method, path, body);

export const authApi = async (method, path, body) => {
    const session = getSession();
    if (!session) throw new ApiError(MESSAGES[401], 401);
    try {
        return await send(method, path, body, session);
    } catch (error) {
        if (error.status !== 401) throw error;
        const next = await refresh(session);
        if (!next) throw error;
        return send(method, path, body, next);
    }
};
