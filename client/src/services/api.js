// client/src/services/api.js
import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ;

const api = axios.create({
  baseURL: API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 60000,
  withCredentials: true,
});

// Attach Authorization Bearer token from localStorage to support cross-origin HTTP without relying solely on cookies
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("authToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    try {
      const rawUser = localStorage.getItem("userData");
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        if (parsed?.username || parsed?.email) {
          config.headers["x-username"] = parsed.username || parsed.email;
        }
        if (parsed?.role) {
          config.headers["x-user-role"] = parsed.role;
        }
      }
    } catch {
      // ignore storage parse error
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Auto-persist token from auth responses if returned
api.interceptors.response.use(
  (response) => {
    if (response.data && response.data.token) {
      localStorage.setItem("authToken", response.data.token);
    }
    return response;
  },
  (error) => Promise.reject(error)
);

export const authAPI = {
  login: (credentials) => api.post("auth/login", credentials),
  autoLogin: () => api.get("auth/auto-login"),  // Auto-login using backend env credentials
  logout: () => api.post("auth/logout"),
  me: () => api.get("auth/me"),
};

export const vgmAPI = {
  submit: (vgmData) => api.post("vgm/submit", vgmData),
  save: (vgmData) => api.post("vgm/save", vgmData),
  getStatus: (statusData) => api.post("vgm/status", statusData),
  getRequests: (filters) => api.get("vgm/requests", { params: filters }),
  updateRequest: (vgmId, updateData) =>
    api.put(`vgm/requests/${vgmId}`, updateData),
  getRequestById: (vgmId) => api.get(`vgm/requests/${vgmId}`),
  cancelRequest: (vgmId) => api.put(`vgm/requests/${vgmId}/cancel`),
  fetchDocument: (url) => api.post("fetch-document", { url }),
};

export const logAPI = {
  getById: (logId) => api.get(`logs/${logId}`),
  getByModule: (moduleName, page = 1, limit = 10) =>
    api.get(`logs/module/${moduleName}?page=${page}&limit=${limit}`),
  edit: (logId, updates) => api.patch(`logs/${logId}/edit`, updates),
  update: (logId, completeData) =>
    api.put(`logs/${logId}/update`, completeData),
};

export const masterAPI = {
  getShippingLines: (search) =>
    api.get("master/shipping-lines", { params: { search } }),
  getHauliers: (search) =>
    api.get("master/hauliers", { params: { search } }),
  getCFSCodes: (search) =>
    api.get("master/cfs-codes", { params: { search } }),
  getPODCodes: () => api.get("master/pod-codes"),
  getFpodCodes: (search) =>
    api.get("master/fpod-codes", { params: { search } }),
  getShippers: (search, portCd, terminalCode) =>
    api.get("master/shippers", { params: { search, portCd, terminalCode } }),
  seedShippingLines: (shippingLines) =>
    api.post("master/shipping-lines/seed", { shippingLines }),
};

// Enhanced response interceptor to handle the new format
api.interceptors.response.use(
  (response) => {
    // Handle the new response format from your server
    if (response.data && typeof response.data === "object") {
      // If the response has a success flag and data field, extract it
      if (response.data.success && response.data.data !== undefined) {
        return {
          ...response,
          data: response.data.data, // Extract the actual data
        };
      }
    }
    return response;
  },
  (error) => {
    console.error("API Error:", error);

    if (error.code === "ERR_NETWORK") {
      throw new Error("Network error: Unable to connect to server.");
    }

    if (error.response) {
      const message =
        error.response.data?.error ||
        error.response.data?.message ||
        `Server error: ${error.response.status}`;
      throw new Error(message);
    }

    throw error;
  }
);

// export const vgmAPI = axios.create({
//   baseURL: API_BASE_URL,
//   timeout: 10000,
//   headers: {
//     "Content-Type": "application/json",
//   },
// });

// // Add request interceptor for authentication if needed
// vgmAPI.interceptors.request.use(
//   (config) => {
//     const token = localStorage.getItem("authToken");
//     if (token) {
//       config.headers.Authorization = `Bearer ${token}`;
//     }
//     return config;
//   },
//   (error) => {
//     return Promise.reject(error);
//   }
// );

// // Add response interceptor for error handling
// vgmAPI.interceptors.response.use(
//   (response) => response,
//   (error) => {
//     console.error("API Error:", error);
//     return Promise.reject(error);
//   }
// );

export default api;
