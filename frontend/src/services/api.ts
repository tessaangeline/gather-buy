
import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:8000",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Handle authentication errors globally
api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;

      // Public pages should not trigger a login redirect
      const publicRoutes = [
        "/login",
        "/set-password",
      ];

      const isPublicRoute = publicRoutes.includes(currentPath);

      if (!isPublicRoute) {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

export default api;
