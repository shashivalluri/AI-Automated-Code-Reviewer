"""
Email service — Python port of server/src/services/emailService.js

Uses smtplib for real SMTP when env vars are set.
Falls back to console logging in development (same as the Node.js version).
"""
import logging
import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from flask import has_request_context, request

logger = logging.getLogger(__name__)

_IS_DEV = os.getenv("NODE_ENV", "development") != "production"


def _send_or_log(to: str, subject: str, html: str) -> None:
    """Send an email via SMTP or log to console in dev mode."""
    smtp_host = os.getenv("SMTP_HOST")
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASS")

    if smtp_host and smtp_user and smtp_pass:
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_from = os.getenv(
            "SMTP_FROM", '"AI Code Reviewer" <no-reply@aicodereview.dev>'
        )
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = smtp_from
        msg["To"] = to
        msg.attach(MIMEText(html, "html"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.ehlo()
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_from, to, msg.as_string())
    elif _IS_DEV:
        # Strip HTML tags for readable console output
        import re
        plain = re.sub(r"<[^>]+>", " ", html)
        plain = re.sub(r"\s+", " ", plain).strip()
        logger.info(
            "\n─── DEV EMAIL ─────────────────────────────────────\n"
            "To:      %s\nSubject: %s\nBody:    %s\n"
            "────────────────────────────────────────────────────\n",
            to, subject, plain
        )


def send_welcome_email(name: str, email: str) -> None:
    client_origin = os.getenv("CLIENT_ORIGIN")
    if not client_origin:
        client_origin = request.host_url.rstrip("/") if has_request_context() else "http://localhost:5173"
    html = f"""
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Welcome aboard, {name}! 🎉</h2>
        <p>Your account has been created successfully on <strong>AI Code Reviewer</strong>.</p>
        <p>You can now:</p>
        <ul>
          <li>Review code instantly using Gemini AI</li>
          <li>Track your personal review history</li>
          <li>Star and manage your favourite reviews</li>
        </ul>
        <a href="{client_origin}/dashboard"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Go to Dashboard →
        </a>
        <p style="margin-top:32px;font-size:12px;color:#888">
          If you did not create this account, ignore this email.
        </p>
      </div>"""
    try:
        _send_or_log(email, "Welcome to AI Code Reviewer 🚀", html)
    except Exception as exc:
        logger.error("Failed to send welcome email to %s: %s", email, exc)


def send_password_reset_email(email: str, reset_link: str) -> None:
    html = f"""
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Password Reset Request</h2>
        <p>We received a request to reset the password for <strong>{email}</strong>.</p>
        <p>Click the button below to choose a new password. This link expires in <strong>1 hour</strong>.</p>
        <a href="{reset_link}"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Reset Password →
        </a>
        <p style="margin-top:32px;font-size:12px;color:#888">
          If you did not request this, ignore this email — your password will remain unchanged.
        </p>
      </div>"""
    try:
        _send_or_log(email, "Reset your AI Code Reviewer password", html)
    except Exception as exc:
        logger.error("Failed to send reset email to %s: %s", email, exc)


def send_verification_email(name: str, email: str, verify_link: str) -> None:
    html = f"""
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px">
        <h2 style="color:#6d28d9">Hi {name}, please verify your email</h2>
        <p>Click the button below to verify your email address.</p>
        <a href="{verify_link}"
           style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
          Verify Email →
        </a>
      </div>"""
    try:
        _send_or_log(email, "Verify your email – AI Code Reviewer", html)
    except Exception as exc:
        logger.error("Failed to send verification email to %s: %s", email, exc)
