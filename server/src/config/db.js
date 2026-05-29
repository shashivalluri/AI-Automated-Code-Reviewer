import mongoose from "mongoose";

let dbConnected = false;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.warn("MONGODB_URI is not set. Authentication, history, and reviews will use in-memory fallback.");
    return;
  }

  mongoose.set("strictQuery", true);
  try {
    await mongoose.connect(uri);
    dbConnected = true;
    console.log("MongoDB connected successfully");

    // Track disconnections
    mongoose.connection.on("disconnected", () => {
      dbConnected = false;
      console.warn("MongoDB disconnected");
    });
    mongoose.connection.on("reconnected", () => {
      dbConnected = true;
      console.log("MongoDB reconnected");
    });
  } catch (err) {
    dbConnected = false;
    console.warn("Failed to connect to MongoDB:", err.message);
    // Do not throw — allow the server to start so frontend and non-auth features can work.
  }
};

/** Returns true only if MongoDB is actually connected and ready for queries */
export const isDbConnected = () => {
  return dbConnected && mongoose.connection.readyState === 1;
};
