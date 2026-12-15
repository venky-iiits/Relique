const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

let accessToken = localStorage.getItem('accessToken') || null;

export function setAccessToken(token) {
  accessToken = token;
  if (token) localStorage.setItem('accessToken', token);
  else localStorage.removeItem('accessToken');
}

export function getAccessToken() {
  return accessToken;
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !path.includes('/auth/')) {
    const refreshRes = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (refreshRes.ok) {
      const data = await refreshRes.json();
      setAccessToken(data.accessToken);
      headers.Authorization = `Bearer ${data.accessToken}`;
      res = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: 'include' });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  upload: async (path, formData) => {
    const headers = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Upload failed');
    return data;
  },
};

export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const listingApi = {
  getAll: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/listings${q ? `?${q}` : ''}`);
  },
  getOne: (id) => api.get(`/listings/${id}`),
  getMine: () => api.get('/listings/mine'),
  create: (data) => api.post('/listings', data),
  update: (id, data) => api.patch(`/listings/${id}`, data),
  submit: (id) => api.post(`/listings/${id}/submit`),
  relist: id => api.post(`/listings/${id}/relist`),
};

export const auctionApi = {
  getAll: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/auctions${q ? `?${q}` : ''}`);
  },
  getOne: (id) => api.get(`/auctions/${id}`),
  placeBid: (id, amount, requestId, proxy) => api.post(`/auctions/${id}/bids`, { amount, requestId, proxy }),
  myLimit: id => api.get(`/auctions/${id}/my-limit`),
  raiseLimit: (id, amount) => api.put(`/auctions/${id}/my-limit`, { amount }),
  getBids: (id) => api.get(`/auctions/${id}/bids`),
};

export const watchlistApi = {
  get: () => api.get('/watchlist'),
  add: (data) => api.post('/watchlist/add', data),
  remove: (data) => api.post('/watchlist/remove', data),
  check: (listingId) => api.get(`/watchlist/check/${listingId}`),
};

export const orderApi = {
  getAll: () => api.get('/orders'),
  getOne: (id) => api.get(`/orders/${id}`),
  checkout: (id) => api.post(`/orders/${id}/checkout`),
  mockPay: (id) => api.post(`/orders/${id}/mock-pay`),
};

export const notificationApi = {
  getAll: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
};

export const adminApi = {
  dashboard: () => api.get('/admin/dashboard'),
  approveListing: (id) => api.patch(`/admin/listings/${id}/approve`),
  rejectListing: (id, reason) => api.patch(`/admin/listings/${id}/reject`, { reason }),
  assignExpert: (id, expertId) => api.patch(`/admin/listings/${id}/assign-expert`, { expertId }),
  scheduleAuction: (id, data) => api.patch(`/admin/auctions/${id}/schedule`, data),
  createAuction: (data) => api.post('/admin/auctions', data),
  verifySeller: (id, decision, reason) => api.patch(`/admin/users/${id}/verify-seller`, { decision, reason }),
  auditLogs: () => api.get('/admin/audit-logs'),
};

export const valuationApi = {
  respond: (id, data) => api.post(`/valuations/listing/${id}/terms`, data),
  getAssignments: () => api.get('/valuations/assignments'),
  submit: (data) => api.post('/valuations', data),
  getByListing: (listingId) => api.get(`/valuations/listing/${listingId}`),
};

export const provenanceApi = {
  get: (listingId) => api.get(`/provenance/${listingId}`),
  upsert: (listingId, data) => api.put(`/provenance/${listingId}`, data),
  addEvent: (listingId, event) => api.post(`/provenance/${listingId}/events`, event),
};

export const userApi = {
  updateMe: (data) => api.patch('/users/me', data),
  requestSellerVerification: () => api.post('/users/seller/verify-request'),
};

export const uploadApi = {
  images: (files) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('images', f));
    return api.upload('/uploads/images', fd);
  },
  documents: (files, meta) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('documents', f));
    if (meta.listingId) fd.append('listingId', meta.listingId);
    if (meta.type) fd.append('type', meta.type);
    return api.upload('/uploads/documents', fd);
  },
  attachImages: (listingId, images) => api.patch(`/uploads/listings/${listingId}/images`, { images }),
};
