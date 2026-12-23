const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim();

export const BACKEND_URL = configuredBackendUrl
  ? `${configuredBackendUrl.replace(/\/+$/, '')}/`
  : '/api/';