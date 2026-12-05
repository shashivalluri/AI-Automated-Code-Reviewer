import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import History from "./pages/History";
import Landing from "./pages/Landing";
import Results from "./pages/Results";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/reset-password" element={<Auth />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/results" element={<Results />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<Results />} />
        </Route>
        <Route path="*" element={<Landing />} />
      </Route>
    </Routes>
  );
}
