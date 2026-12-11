# Inbox Health HMS — Local Development Setup Guide

This guide covers setting up and running the Inbox Health Hospital Management System (HMS) locally for development and testing.

## Prerequisites

- **Node.js**: v18.x, v20.x, or v22.x
- **npm**: v9.x or later
- **PostgreSQL**: v14+ (default port: `5432`)
- **MongoDB**: v6+ (default port: `27017`)
- **Git**

---

## 1. Environment Configuration

Clone the repository and prepare environment files:

```bash
# Copy root environment example
cp .env.example .env

# Copy backend environment example
cp backend/.env.example backend/.env

# Copy frontend environment example (if present)
cp frontend/.env.example frontend/.env
```

Configure your local database connection URLs in `.env` and `backend/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/inbox_health_hms
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/inbox_health_hms?schema=public
```

---

## 2. Backend Setup & Database Migration

1. Install backend dependencies:
   ```bash
   cd backend
   npm install
   ```

2. Run Prisma migrations:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   ```

3. Seed initial database data:
   ```bash
   npm run prisma:seed # or npx ts-node prisma/seed.ts
   ```

4. Start the NestJS backend:
   ```bash
   npm run start:dev
   ```
   The API will listen at `http://127.0.0.1:5000/api`. Verify health:
   ```bash
   curl http://127.0.0.1:5000/api/health
   ```

---

## 3. Frontend Setup

1. Install frontend dependencies:
   ```bash
   cd frontend
   npm install
   ```

2. Start the Vite development server:
   ```bash
   npm run dev
   ```
   The client application will be accessible at `http://localhost:3000`.

---

## 4. Running Tests

### Backend Unit Tests
From the project root:
```bash
npm run test:unit
```

### API Load & Benchmark Testing
From the project root:
```bash
# Smoke test (1 VU)
npm run load:smoke

# Normal load test (up to 20 VUs)
npm run load:normal

# 251-Endpoint SLA benchmark
node load/engine/benchmark-all-endpoints.js
```

