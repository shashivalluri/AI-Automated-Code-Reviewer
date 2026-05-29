export const errorHandler = (err, _req, res, _next) => {
  const status = err.code === "LIMIT_FILE_SIZE" ? 413 : err.statusCode || 500;
  if (err.code === "LIMIT_FILE_SIZE") {
    err.message = "Uploaded file is too large. Maximum size is 1MB.";
  }

  // For auth errors (4xx), always pass through the real message
  // Only hide details for unexpected 500 server errors
  const message = status === 500
    ? "Something went wrong. Please try again."
    : err.message || "An error occurred.";

  console.error(`[ERROR ${status}]`, err.message);
  res.status(status).json({ message });
};
