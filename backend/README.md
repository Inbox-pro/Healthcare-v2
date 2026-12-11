# Inbox Health HMS - Backend API

Hospital Management System (HMS) backend service built with Node.js, TypeScript, NestJS, and MongoDB.

---

## Prerequisites

- **Node.js**: v18+ (v20+ recommended)
- **npm**: v9+
- **MongoDB**: v6+ running locally or a remote MongoDB connection string

---

## Getting Started

### 1. Install Dependencies

Navigate to the `backend` directory and install dependencies:

```bash
cd backend
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure variables:

```bash
cp .env.example .env
```

Default configuration in `.env`:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/inbox_health_hms
CORS_ORIGIN=http://localhost:5173
NODE_ENV=development
```

### 3. Start MongoDB

Ensure MongoDB is running locally on port 27017, or point `MONGODB_URI` to your MongoDB cluster:

```bash
# Example with systemd / service
sudo systemctl start mongod

# Or using Docker
docker run -d -p 27017:27017 --name hms-mongodb mongo:latest
```

> **Note**: The backend will start even if MongoDB is temporarily unavailable, logging the connection status.

### 4. Run the Backend

Development mode (with auto-reload):
```bash
npm run start:dev
```

Production build and run:
```bash
npm run build
npm run start:prod
```

---

## API Endpoints

Once running, the backend exposes the following base endpoints:

- **Root API Info**:
  ```bash
  GET http://localhost:5000/api
  ```
  Response:
  ```json
  {
    "success": true,
    "message": "Inbox Health HMS Backend API",
    "timestamp": "2026-10-01T05:30:00.000Z"
  }
  ```

- **Health Check**:
  ```bash
  GET http://localhost:5000/api/health
  ```
  Response:
  ```json
  {
    "success": true,
    "message": "HMS Backend is running",
    "timestamp": "2026-10-01T05:30:00.000Z"
  }
  ```

---

## Available Scripts

- `npm run start:dev`: Starts the application in watch mode.
- `npm run build`: Compiles TypeScript source code to `dist/`.
- `npm run start`: Runs the compiled application.
- `npm run start:prod`: Runs the production build (`node dist/main`).
