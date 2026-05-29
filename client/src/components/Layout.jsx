import { AnimatePresence, motion } from "framer-motion";
import { Bot, Home, LayoutDashboard, LogIn, LogOut, Moon, Sun, Terminal } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { Button } from "./ui/Button";
import { cn } from "../lib/utils";

const navItems = [
  { to: "/", label: "Home", icon: Home },
  { to: "/dashboard", label: "Review playground", icon: Terminal },
  { to: "/history", label: "Dashboard", icon: LayoutDashboard }
];

export const Layout = () => {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, logout, user } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-card/80 backdrop-blur md:block">
        <div className="flex h-full flex-col p-4">
          <div className="mb-8 flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">AI Code Reviewer</p>
              <p className="text-xs text-muted-foreground">Automated review desk</p>
            </div>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground",
                    isActive && "bg-muted text-foreground"
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto">
            {isAuthenticated ? (
              <div className="mb-3 flex items-center gap-3 rounded-md border bg-background p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {user?.name ? user.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2) : "U"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </div>
              </div>
            ) : null}
            <Button variant="outline" className="w-full justify-start" onClick={toggleTheme}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </Button>
            {isAuthenticated ? (
              <Button variant="ghost" className="mt-2 w-full justify-start" onClick={logout}>
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            ) : (
              <Button variant="ghost" className="mt-2 w-full justify-start" asChild>
                <NavLink to="/login">
                  <LogIn className="h-4 w-4" />
                  Sign in
                </NavLink>
              </Button>
            )}
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background/90 px-4 backdrop-blur md:hidden">
        <NavLink to="/" className="flex items-center gap-2 font-semibold">
          <Bot className="h-5 w-5 text-primary" />
          AI Reviewer
        </NavLink>
        <div className="flex items-center gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn("rounded-md p-2 text-muted-foreground", isActive && "bg-muted text-foreground")
              }
              aria-label={item.label}
            >
              <item.icon className="h-4 w-4" />
            </NavLink>
          ))}
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {isAuthenticated ? (
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          ) : (
            <NavLink className="rounded-md p-2 text-muted-foreground" to="/login" aria-label="Sign in">
              <LogIn className="h-4 w-4" />
            </NavLink>
          )}
        </div>
      </header>

      <main className="md:pl-64">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  );
};
