# AI Automated Code Reviewer

A full-stack AI-powered web app for reviewing pasted or uploaded code. It provides structured feedback for code quality, bugs, optimization, security, and an improved code version.

## Stack

- Client: React, Vite, Tailwind CSS, Framer Motion, React Router, Axios, Monaco Editor, ShadCN-style UI primitives
- Server: Node.js, Express.js, LangChain, MongoDB Atlas
- AI: OpenAI-compatible chat API

## Setup

1. Install dependencies:

```bash
npm run install:all
```

2. Configure server environment:

```bash
cp server/.env.example server/.env
```

PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

Set `OPENAI_API_KEY`, `MONGODB_URI`, and optionally `OPENAI_BASE_URL` for an OpenAI-compatible provider.

For Gemini through Google's OpenAI-compatible endpoint:

```env
GOOGLE_API_KEY=your_new_google_key
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
OPENAI_MODEL=gemini-2.0-flash
```

Create a strong `JWT_SECRET`; authentication and private review history require `MONGODB_URI`.

3. Configure client environment if needed:

```bash
cp client/.env.example client/.env
```

PowerShell:

```powershell
Copy-Item client/.env.example client/.env
```

4. Run both apps:

```bash
npm run dev
```

Client: `http://localhost:5173`

Server: `http://localhost:5000`

## Production

Build the React app and run Express:

```bash
npm run build
NODE_ENV=production npm run start
```

Docker:

```bash
docker build -t ai-code-reviewer .
docker run -p 5000:5000 --env-file server/.env ai-code-reviewer
```

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/review-code`
- `POST /api/upload-code`
- `GET /api/history`
- `GET /api/history/:id`
- `GET /api/health`

`GET /api/health` also returns setup readiness flags for database, AI, and JWT configuration.

Protected endpoints require:

```http
Authorization: Bearer <jwt>
```

## What Is Real

- Reviews call a configured OpenAI-compatible LLM; invalid/missing AI responses return errors instead of mock feedback.
- Uploaded files are parsed on the backend with size validation and language inference.
- Auth uses MongoDB-backed users, bcrypt password hashes, and JWT sessions.
- Review history is persisted per user in MongoDB.
- Static analysis rules run before the LLM and are merged into the final review.
- In production, Express can serve the built React app from `client/dist`.
