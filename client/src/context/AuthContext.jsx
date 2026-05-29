import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, getMe, loginUser, registerUser } from "../lib/api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("authToken") || "");
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem("authUser");
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [booting, setBooting] = useState(Boolean(token));

  // Sync token to axios headers and localStorage
  useEffect(() => {
    if (token) {
      api.defaults.headers.common.Authorization = `Bearer ${token}`;
      localStorage.setItem("authToken", token);
    } else {
      delete api.defaults.headers.common.Authorization;
      localStorage.removeItem("authToken");
    }
  }, [token]);

  // Sync user to localStorage
  useEffect(() => {
    if (user) {
      localStorage.setItem("authUser", JSON.stringify(user));
    } else {
      localStorage.removeItem("authUser");
    }
  }, [user]);

  // Restore session on mount
  useEffect(() => {
    const restoreSession = async () => {
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const response = await getMe();
        setUser(response.user);
      } catch {
        // Token is invalid or expired — clear session
        console.warn("[Auth] Session restore failed — clearing stale token.");
        setToken("");
        setUser(null);
      } finally {
        setBooting(false);
      }
    };

    restoreSession();
  }, []); // Only run once on mount, not on every token change

  const authenticate = async (mode, payload) => {
    try {
      let response;
      if (mode === "demo") {
        response = await api.post("/auth/demo").then((res) => res.data);
      } else if (mode === "register") {
        response = await registerUser(payload);
      } else {
        response = await loginUser(payload);
      }

      if (!response || !response.token || !response.user) {
        throw new Error("Invalid response from server");
      }

      setToken(response.token);
      setUser(response.user);
      return response.user;
    } catch (error) {
      // Re-throw with the server's message preserved for the UI to display
      throw error;
    }
  };

  const logout = () => {
    setToken("");
    setUser(null);
    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");
  };

  const value = useMemo(
    () => ({
      booting,
      isAuthenticated: Boolean(token && user),
      token,
      user,
      authenticate,
      logout
    }),
    [booting, token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
