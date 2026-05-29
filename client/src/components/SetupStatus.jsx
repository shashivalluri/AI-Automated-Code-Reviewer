import { AlertTriangle, CheckCircle2, CircleDashed, Database, KeyRound, ShieldCheck } from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { Card } from "./ui/Card";
import { getHealth } from "../lib/api";
import { Button } from "./ui/Button";

const iconByState = {
  ready: CheckCircle2,
  waiting: CircleDashed,
  missing: AlertTriangle
};

const getState = (value) => (value ? "ready" : "missing");

export const SetupStatus = ({ compact = false }) => {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const maxAttempts = 3;

  const load = useCallback(async () => {
    try {
      setError("");
      const response = await getHealth();
      setStatus(response);
    } catch {
      setAttempts((a) => a + 1);
      setError("Backend status is unavailable.");
    }
  }, []);

  useEffect(() => {
    // initial load
    load();
  }, [load]);

  useEffect(() => {
    if (error && attempts < maxAttempts) {
      const t = setTimeout(() => load(), 2500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [error, attempts, load]);

  if (error) {
    return (
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{error}</p>
          <div>
            <Button variant="outline" size="sm" onClick={() => { setAttempts(0); load(); }}>
              Retry
            </Button>
          </div>
        </div>
        {attempts > 0 && attempts < maxAttempts ? (
          <p className="mt-2 text-xs text-muted-foreground">Retrying ({attempts}/{maxAttempts})…</p>
        ) : null}
      </Card>
    );
  }

  if (!status) {
    return (
      <Card className="p-4">
        <p className="text-sm text-muted-foreground">Checking backend readiness...</p>
      </Card>
    );
  }

  const items = [
    {
      label: "Database",
      state: getState(status.checks.databaseConfigured && status.checks.databaseConnected),
      icon: Database,
      hint: status.checks.databaseConfigured ? "Connected" : "Set MONGODB_URI"
    },
    {
      label: "AI Provider",
      state: getState(status.checks.aiConfigured),
      icon: KeyRound,
      hint: status.checks.aiConfigured ? "Configured" : "Set OPENAI_API_KEY or GOOGLE_API_KEY"
    },
    {
      label: "JWT Secret",
      state: getState(status.checks.jwtConfigured),
      icon: ShieldCheck,
      hint: status.checks.jwtConfigured ? "Configured" : "Set JWT_SECRET"
    }
  ];

  return (
    <Card className={compact ? "p-4" : "p-5"}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Backend readiness</h2>
          <p className="text-sm text-muted-foreground">
            {status.ready.review ? "Ready for sign-in and live AI reviews." : "A few env values still need to be configured."}
          </p>
        </div>
      </div>
      <div className="grid gap-3">
        {items.map((item) => {
          const StateIcon = iconByState[item.state];
          return (
            <div key={item.label} className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted">
                  <item.icon className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{item.hint}</p>
                </div>
              </div>
              <StateIcon
                className={`h-4 w-4 shrink-0 ${
                  item.state === "ready" ? "text-green-500" : item.state === "waiting" ? "text-amber-500" : "text-amber-500"
                }`}
              />
            </div>
          );
        })}
      </div>
    </Card>
  );
};
