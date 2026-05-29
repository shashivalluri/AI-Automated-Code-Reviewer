import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "path";
import { fileURLToPath } from "url";
import { getRuntimeStatus } from "./config/runtimeStatus.js";
import authRoutes from "./routes/authRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  const checks = getRuntimeStatus();
  res.json({
    ok: true,
    service: "AI Automated Code Reviewer",
    checks,
    ready: {
      auth: checks.databaseConfigured && checks.databaseConnected && checks.jwtConfigured,
      review: checks.databaseConfigured && checks.databaseConnected && checks.jwtConfigured && checks.aiConfigured
    }
  });
});

app.use("/api/auth", authRoutes);
app.use("/api", reviewRoutes);

app.use("/api", (_req, res) => {
  res.status(404).json({ message: "API route not found." });
});

if (process.env.NODE_ENV === "production") {
  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

app.use(errorHandler);

export default app;
