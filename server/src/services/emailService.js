import nodemailer from "nodemailer";

const isDev = process.env.NODE_ENV !== "production";

const createTransport = () => {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  return null;
};

const sendOrLog = async ({ to, subject, html }) => {
  const transport = createTransport();
  if (transport) {
    await transport.sendMail({
      from: process.env.SMTP_FROM || `"AI Code Reviewer" <no-reply@aicodereview.dev>`,
      to,
      subject,
      html
    });
  } else if (isDev) {
    console.log("\n─── DEV EMAIL ─────────────────────────────────────");
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log("Body:   ", html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    console.log("────────────────────────────────────────────────────\n");
  }
};

export const sendWelcomeEmail = async ({ name, email }) => {
  await sendOrLog({
    to: email,
    subject: "Welcome to AI Code Reviewer 🚀",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Welcome aboard, ${name}! 🎉</h2>
        <p>Your account has been created successfully on <strong>AI Code Reviewer</strong>.</p>
        <p>You can now:</p>
        <ul>
          <li>Review code instantly using Gemini AI</li>
          <li>Track your personal review history</li>
          <li>Star and manage your favourite reviews</li>
        </ul>
        <a href="${process.env.CLIENT_ORIGIN || "http://localhost:5173"}/dashboard"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Go to Dashboard →
        </a>
        <p style="margin-top:32px;font-size:12px;color:#888">
          If you did not create this account, ignore this email.
        </p>
      </div>`
  });
};

export const sendPasswordResetEmail = async ({ email, resetLink }) => {
  await sendOrLog({
    to: email,
    subject: "Reset your AI Code Reviewer password",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Password Reset Request</h2>
        <p>We received a request to reset the password for <strong>${email}</strong>.</p>
        <p>Click the button below to choose a new password. This link expires in <strong>1 hour</strong>.</p>
        <a href="${resetLink}"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Reset Password →
        </a>
        <p style="margin-top:32px;font-size:12px;color:#888">
          If you did not request this, ignore this email — your password will remain unchanged.
        </p>
      </div>`
  });
};

export const sendVerificationEmail = async ({ name, email, verifyLink }) => {
  await sendOrLog({
    to: email,
    subject: "Verify your email – AI Code Reviewer",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Hi ${name}, please verify your email</h2>
        <p>Click the button below to verify your email address.</p>
        <a href="${verifyLink}"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Verify Email →
        </a>
      </div>`
  });
};
