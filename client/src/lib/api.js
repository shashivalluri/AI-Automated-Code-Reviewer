import axios from "axios";

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? "/api" : "http://localhost:5000/api"),
  timeout: 120000
});

const storedToken = localStorage.getItem("authToken");
if (storedToken) {
  api.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
}

export const registerUser = (payload) => api.post("/auth/register", payload).then((res) => res.data);
export const loginUser = (payload) => api.post("/auth/login", payload).then((res) => res.data);
export const getMe = () => api.get("/auth/me").then((res) => res.data);
export const getHealth = () => api.get("/health").then((res) => res.data);
export const reviewCode = (payload) => api.post("/review-code", payload).then((res) => res.data);
export const uploadCodeFile = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return api
    .post("/upload-code", formData, {
      headers: { "Content-Type": "multipart/form-data" }
    })
    .then((res) => res.data);
};
export const getHistory = () => api.get("/history").then((res) => res.data);
export const getHistoryItem = (id) => api.get(`/history/${id}`).then((res) => res.data);
export const updateHistoryItem = (id, payload) => api.patch(`/history/${id}`, payload).then((res) => res.data);
export const deleteHistoryItem = (id) => api.delete(`/history/${id}`).then((res) => res.data);
