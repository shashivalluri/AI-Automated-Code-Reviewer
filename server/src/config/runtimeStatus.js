import { isDbConnected } from "./db.js";

export const getRuntimeStatus = () => ({
  databaseConfigured: Boolean(process.env.MONGODB_URI),
  databaseConnected: isDbConnected(),
  aiConfigured: Boolean(process.env.OPENAI_API_KEY || process.env.GOOGLE_API_KEY),
  jwtConfigured: Boolean(process.env.JWT_SECRET)
});

export const isRuntimeReadyForAuth = () => {
  const status = getRuntimeStatus();
  return status.databaseConfigured && status.databaseConnected && status.jwtConfigured;
};
