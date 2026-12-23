const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim();

export const BACKEND_URL = configuredBackendUrl
  ? `${configuredBackendUrl.replace(/\/+$/, '')}/`
  : '/api/';

export const MODEL_NAME =
  import.meta.env.VITE_MODEL_NAME?.trim() || 'nvidia/nemotron-3.5-super-vl:free';

export const MAX_PROMPT_LENGTH = 4000;
