import dotenv from "dotenv";
dotenv.config();
import app from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;

// enforce critical envs in production
if (process.env.NODE_ENV === "production") {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
    console.error("Missing critical environment variables (MONGODB_URI, JWT_SECRET). Exiting.");
    process.exit(1);
  }
}

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`AI Code Reviewer API running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
