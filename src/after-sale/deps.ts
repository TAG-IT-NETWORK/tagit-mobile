import { API_KEY, API_URL, ASK_KEY } from "../config/env";
import { askAuthHeaders } from "../services/ask-request";
import type { AfterSaleDeps } from "./api";

export const afterSaleDeps: AfterSaleDeps = {
  fetch: (input, init) => fetch(input, init),
  apiUrl: API_URL,
  appHeaders: askAuthHeaders(ASK_KEY, API_KEY),
};
