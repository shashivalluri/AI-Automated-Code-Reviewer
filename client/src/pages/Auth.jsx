import { motion } from "framer-motion";
import {
  Bot,
  Loader2,
  LogIn,
  UserPlus,
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowLeft,
  ShieldAlert
} from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { SetupStatus } from "../components/SetupStatus";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { cn } from "../lib/utils";

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { authenticate } = useAuth();

  // Parse token/email if redirected from password reset link
  const query = new URLSearchParams(location.search);
  const resetToken = query.get("token") || "";
  const resetEmail = query.get("email") || "";

  const [mode, setMode] = useState(() => {
    if (location.pathname === "/reset-password" || (resetToken && resetEmail)) {
      return "reset";
    }
    return "login";
  });

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: "", email: resetEmail || "", password: "" });

  const demoSignIn = async () => {
    setLoading(true);
    try {
      await authenticate("demo");
      toast.success("Logged in as Guest Demo User");
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || "Demo sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  // Password strength logic
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: "", color: "bg-muted", text: "text-muted-foreground" };
    let score = 0;
    if (pass.length >= 8) score++;
    if (/[A-Z]/.test(pass)) score++;
    if (/[0-9]/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    switch (score) {
      case 1:
        return { score: 1, label: "Weak ⚠️", color: "bg-rose-500", text: "text-rose-500" };
      case 2:
        return { score: 2, label: "Fair ⚡", color: "bg-amber-500", text: "text-amber-500" };
      case 3:
        return { score: 3, label: "Good 👍", color: "bg-primary", text: "text-primary" };
      case 4:
        return { score: 4, label: "Strong 🚀", color: "bg-emerald-500", text: "text-emerald-500" };
      default:
        return { score: 0, label: "", color: "bg-muted", text: "text-muted-foreground" };
    }
  };

  const strength = getPasswordStrength(form.password);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);

    try {
      if (mode === "forgot") {
        if (!form.email) {
          toast.error("Please specify your email address");
          return;
        }
        await api.post("/auth/forgot", { email: form.email });
        toast.success("If that account exists, a reset link was sent to your email! 📬");
        setMode("login");
      } else if (mode === "reset") {
        if (!form.password) {
          toast.error("Please enter a new password");
          return;
        }
        if (form.password.length < 8) {
          toast.error("Password must be at least 8 characters");
          return;
        }
        await api.post("/auth/reset", {
          token: resetToken,
          email: resetEmail || form.email,
          password: form.password
        });
        toast.success("Password has been reset successfully! Please sign in. 🔑");
        setMode("login");
        navigate("/login");
      } else {
        // Login or register
        if (mode === "register" && form.password.length < 8) {
          toast.error("Password must be at least 8 characters");
          return;
        }
        await authenticate(mode, form);
        toast.success(mode === "register" ? "Account created successfully! 🎉" : "Welcome back! 👋");
        navigate(location.state?.from || "/dashboard", { replace: true });
      }
    } catch (error) {
      // Display the server's specific error message (e.g. "Email not registered", "Incorrect password")
      const serverMessage = error?.response?.data?.message;
      const statusCode = error?.response?.status;

      if (serverMessage) {
        toast.error(serverMessage);
      } else if (statusCode === 0 || !error?.response) {
        toast.error("Cannot connect to server. Please check if the backend is running.");
      } else {
        toast.error("An unexpected error occurred. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-10 md:min-h-screen">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md"
      >
        <div className="space-y-4">
          <Card className="p-6 relative overflow-hidden">
            {/* SaaS Top Header */}
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-soft">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">
                  {mode === "login" && "Sign In"}
                  {mode === "register" && "Create Account"}
                  {mode === "forgot" && "Reset Password"}
                  {mode === "reset" && "Choose New Password"}
                </h1>
                <p className="text-xs text-muted-foreground">
                  {mode === "forgot"
                    ? "Enter your email to receive a password reset link."
                    : mode === "reset"
                    ? "Choose a strong password to recover your account."
                    : "Use authenticated AI reviews and secure account history."}
                </p>
              </div>
            </div>

            {/* Sign in / Register Selector (only in login or register modes) */}
            {(mode === "login" || mode === "register") && (
              <div className="mb-5 grid grid-cols-2 rounded-md bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-semibold transition cursor-pointer",
                    mode === "login" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => setMode("register")}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-semibold transition cursor-pointer",
                    mode === "register" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Register
                </button>
              </div>
            )}

            {/* Auth Forms */}
            <form className="space-y-4" onSubmit={submit}>
              {/* Full Name field (Register only) */}
              {mode === "register" && (
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-muted-foreground">Full Name</span>
                  <div className="relative">
                    <input
                      name="name"
                      type="text"
                      placeholder="Jane Doe"
                      value={form.name}
                      onChange={update}
                      className="h-10 w-full rounded-md border bg-background px-3 outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
                      required
                    />
                  </div>
                </label>
              )}

              {/* Email address field (login, register, forgot only) */}
              {mode !== "reset" && (
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-muted-foreground">Email Address</span>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <input
                      name="email"
                      type="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={update}
                      className="h-10 w-full rounded-md border bg-background pl-10 pr-3 outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
                      required
                    />
                  </div>
                </label>
              )}

              {/* Password field (login, register, reset only) */}
              {mode !== "forgot" && (
                <label className="block text-sm">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium text-muted-foreground">
                      {mode === "reset" ? "New Password" : "Password"}
                    </span>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => setMode("forgot")}
                        className="text-xs text-primary hover:underline font-semibold"
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={form.password}
                      onChange={update}
                      className="h-10 w-full rounded-md border bg-background pl-10 pr-10 outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all"
                      minLength={mode === "register" || mode === "reset" ? 8 : 1}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </label>
              )}

              {/* Password strength progress bars (Register & Reset only) */}
              {(mode === "register" || mode === "reset") && form.password && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-muted-foreground">Password strength:</span>
                    <span className={strength.text}>{strength.label}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <div className={cn("h-full rounded-full transition-all duration-300", strength.score >= 1 ? strength.color : "bg-muted")} />
                    <div className={cn("h-full rounded-full transition-all duration-300", strength.score >= 2 ? strength.color : "bg-muted")} />
                    <div className={cn("h-full rounded-full transition-all duration-300", strength.score >= 3 ? strength.color : "bg-muted")} />
                    <div className={cn("h-full rounded-full transition-all duration-300", strength.score >= 4 ? strength.color : "bg-muted")} />
                  </div>
                </div>
              )}

              {/* Primary action button */}
              <Button className="w-full mt-2" disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "register" ? (
                  <UserPlus className="h-4 w-4" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {mode === "login" && "Sign In"}
                {mode === "register" && "Create Account"}
                {mode === "forgot" && "Send Reset Link"}
                {mode === "reset" && "Save New Password"}
              </Button>

              {/* In forgot/reset mode - go back button */}
              {(mode === "forgot" || mode === "reset") && (
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground w-full py-1 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Cancel & back to login
                </button>
              )}

              {/* Decorative divider */}
              {(mode === "login" || mode === "register") && (
                <>
                  <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-muted"></div>
                    <span className="flex-shrink mx-4 text-xs text-muted-foreground">or</span>
                    <div className="flex-grow border-t border-muted"></div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={demoSignIn}
                    disabled={loading}
                  >
                    Demo Sign In (Instant Access)
                  </Button>
                </>
              )}
            </form>

            {/* Bottom Guest access bypass */}
            <div className="mt-4 flex flex-col items-center border-t pt-4">
              <span className="text-xs text-muted-foreground">Just want to try it out?</span>
              <Button variant="link" size="sm" className="mt-1" asChild>
                <Link to="/dashboard">
                  Continue as Guest (Free Access) &rarr;
                </Link>
              </Button>
            </div>
          </Card>
          <SetupStatus compact />
        </div>
      </motion.div>
    </div>
  );
}
