const BASE_URL = '/api';

export const getStoredToken = () =>
  sessionStorage.getItem('pulse_token') || localStorage.getItem('pulse_token');

export const setStoredToken = (token, rememberMe = false) => {
  sessionStorage.removeItem('pulse_token');
  localStorage.removeItem('pulse_token');
  if (!token) return;
  if (rememberMe) {
    localStorage.setItem('pulse_token', token);
  } else {
    sessionStorage.setItem('pulse_token', token);
  }
};

export const clearStoredToken = () => {
  sessionStorage.removeItem('pulse_token');
  localStorage.removeItem('pulse_token');
};

export const apiClient = {
  async get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  },

  async post(endpoint, body) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });
  },

  async put(endpoint, body) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });
  },

  async delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  },

  async uploadFiles(files) {
    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
    }
    return this.request('/uploads', {
      method: 'POST',
      body: formData,
    });
  },

  async request(endpoint, options = {}) {
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const token = getStoredToken();

    const headers = {
      ...(options.headers || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(data.message || `Request failed with status ${response.status}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  },
};
