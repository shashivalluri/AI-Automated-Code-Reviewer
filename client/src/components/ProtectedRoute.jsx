import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export const ProtectedRoute = () => {
  const location = useLocation();
  const { booting, isAuthenticated } = useAuth();

  if (booting) {
    return <div className="px-8 py-10 text-sm text-muted-foreground">Restoring session...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
};
