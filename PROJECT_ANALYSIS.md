# PROJECT_ANALYSIS.md
*Generated: 2026-03-05T20:31:16+05:30* | *Branch: Local Workspace*

## 1. EXECUTIVE_SUMMARY
This project is a comprehensive CMMS (Computerized Maintenance Management System) Dashboard featuring a Next.js (React 19) frontend and an Express/Node.js backend. The application manages assets, maintenance schedules, tickets, and employee data using MongoDB for persistence. It also integrates Cloudinary for media uploads (images and videos) and leverages OpenRouter/Gemini for AI-driven analysis features.

## 2. PROJECT_STRUCTURE
- `app`: Next.js 15 App Router pages and frontend API routes.
- `components`: Reusable React components, incorporating Shadcn/UI and FullCalendar.
- `server`: Dedicated Node.js/Express backend API implementation and configuration.
- `lib`: Shared frontend utilities, configurations (like Cloudinary), and data fetchers.
- `models`: Mongoose database schemas defining the system's data entities.
- `public`: Static assets (images, fonts) served directly by Next.js.

## 3. ENTRYPOINTS_AND_SCRIPTS

**Frontend (`package.json`)**:
```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start"
}
```
*Port*: Development listens on Port 3000 by default (via NextAuth config `http://localhost:3000`).

**Backend (`server/package.json`)**:
```json
"scripts": {
  "dev": "nodemon src/index.ts",
  "start": "node --max-old-space-size=512 dist/index.js"
}
```
*Entry point*: `server/src/index.ts`.
*Port*: Listens on Port 5001 or `process.env.PORT`.

## 4. RUNTIME_AND_DEPENDENCIES
- **Node.js**: Expected >=18.0.0 (specified in server's `engines`).
- **Next.js**: Version 15.2.x with React 19.
- **Dependencies potentially requiring compilation**: `bcryptjs` is pure JS, but standard native equivalents (`bcrypt`) might cause arch issues. Image-heavy processing might implicitly rely on `sharp` if Next.js Image component optimization is heavily utilized.
- **Apple Silicon Compatibility**: Generally fine, but local MongoDB instances run better under a Docker container (`arm64` image) rather than attempting raw native installs when crossing Node architectures.

## 5. ENVIRONMENT_VARIABLES_REQUIRED

| Variable Name | Purpose | Example Value | Mandatory for Local Demo |
| --- | --- | --- | --- |
| `MONGODB_URI` | Connection string for MongoDB database | `mongodb://localhost:27017/cmms` | Yes |
| `JWT_SECRET` | Secret key used for signing authentication tokens | `super-secret-key-at-least-32-chars-long` | Yes |
| `SERVER_BASE_URL` | URL pointing to the Express backend | `http://localhost:5001` | Yes |
| `NEXT_PUBLIC_SERVER_URL` | Public exposed URL of the backend for client components | `http://localhost:5001` | Yes |
| `NEXTAUTH_URL` | NextAuth callback base URL | `http://localhost:3000` | Yes |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | Cloudinary unsigned upload preset | `cmms_assets` | No (if mocked) |
| `GEMINI_API_KEY` | For Gemini-based AI integrations | `AIza...` | No |
| `OPEN_ROUTER_API` | Alternative AI routing integration | `sk-or-v1...` | No |

## 6. EXTERNAL_SERVICES

1. **MongoDB Atlas**
   - *How it is used*: Primary data store for all entities (assets, tickets, etc.).
   - *Locations used*: Configured via `lib/mongodb.ts` and `server/src/index.ts` (using `MONGODB_URI`).
   - *Minimal local replacement*: Local MongoDB instance via Docker (`mongo:6-jammy`).

2. **Cloudinary**
   - *How it is used*: Image and video storage/CDN for tickets and assets via unauthenticated POST payloads.
   - *Locations used*: Configured in `lib/cloudinary-config.ts` (`CLOUDINARY_CONFIG` object using `cloudName: 'dqvgfjr6v'`).
   - *Minimal local replacement*: MinIO object storage (S3 compatible) via a new Next.js API route that handles the multipart form upload locally.

3. **OpenRouter / Gemini AI**
   - *How it is used*: Analyzing asset and employee data (e.g. `app/api/ai/asset-analysis/route.ts`).
   - *Locations used*: Next.js API Routes using `GEMINI_API_KEY` and `OPEN_ROUTER_API`.
   - *Minimal local replacement*: None strictly needed for basic CRUD features; can return mocked JSON if variables are absent.

## 7. DATA LAYER
- **Models referenced**: Users, Tickets, Assets, Employees, Parts, Departments, Shift Details.
- **Configuration Path**: `lib/mongodb.ts` and `server/src/config/database.ts` (invoked via `Database.getInstance().connect()` in `server/src/index.ts`).
- **Connection String Pattern**: `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<dbname>`
- **Exact Connection Code Line**:
  `cached.promise = mongoose.connect(MONGODB_URI, opts)` (in `lib/mongodb.ts:51`).

## 8. FILE_UPLOADS_AND_MEDIA
- **File handling path**: `lib/cloudinary-config.ts` (`uploadToCloudinary` function).
- **Used inside components**: `components/ticket-image-upload.tsx`, `components/asset-creation-form.tsx`, `components/ticket-video-upload.tsx`.

**Recommended code change pattern for MinIO support (S3):**
Create an API route (`app/api/upload/route.ts`) to securely send to MinIO, and change `lib/cloudinary-config.ts` logic to:
```typescript
export const uploadToCloudinary = async (file: File, folder = 'assets'): Promise<string> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  // Send to our Next.js API instead of direct to Cloudinary provider
  const response = await fetch('/api/upload', { method: 'POST', body: formData });
  const result = await response.json();
  return result.url; // Returns local MinIO URL
};
```

## 9. BUILD_AND_DOCKER_RECOMMENDATION

**Dockerfile (`Dockerfile` at root)**:
```dockerfile
FROM node:18-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY . .
RUN npm run build

FROM node:18-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

**docker-compose.yml**:
```yaml
version: '3.8'
services:
  frontend:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NEXT_PUBLIC_SERVER_URL=http://localhost:5001
      - NEXTAUTH_URL=http://localhost:3000
    depends_on:
      - backend

  backend:
    build: 
      context: ./server
      dockerfile: Dockerfile
    ports:
      - "5001:5001"
    environment:
      - MONGODB_URI=mongodb://mongo:27017/cmms
      - JWT_SECRET=super-secret-key-at-least-32-chars-long
    depends_on:
      - mongo

  mongo:
    image: mongo:6
    ports:
      - "27017:27017"
    volumes:
      - mongodb_data:/data/db

  minio:
    image: minio/minio
    ports:
      - "9000:9000"
      - "9001:9001"
    environment:
      - MINIO_ROOT_USER=admin
      - MINIO_ROOT_PASSWORD=password123
    command: server /data --console-address ":9001"
    volumes:
      - minio_data:/data

volumes:
  mongodb_data:
  minio_data:
```
*.dockerignore files to add*: `node_modules`, `.next`, `dist`, `.env.local*`, `logs`

## 10. LOCAL_RUN_GUIDE

**Dependencies Installation:**
1. Open Terminal at repository root and run: `npm install`
2. Change directory to `server`: `cd server && npm install`

**Running Directly (Without Docker):**
1. Set up your `.env.local` globally and `.env` in the server folder (using the local parameters from Section 5).
2. Start the Backend API:
   ```bash
   cd server
   npm run dev
   ```
3. In a new tab, Start the Frontend Next.js site:
   ```bash
   npm run dev
   ```
4. Access app via `http://localhost:3000`

**Running with Docker Compose (Local Demo Mode):**
1. Make sure Docker Desktop is launched.
2. Run `docker-compose up --build -d` at the repository root.
3. Access Next.js on `http://localhost:3000`.
4. From other LAN devices, access using your local IP instead of localhost (e.g., `http://192.168.1.100:3000`). Make sure `NEXTAUTH_URL` matches this IP.

## 11. MEDIA_MIGRATION_PLAN
To migrate from Cloudinary to Local MinIO:
1. **Script Outline**: Create a Node script in `scripts/migrate-media.ts` utilizing `cloudinary-core` to list and download all stored images/videos under the Cloudinary folder.
2. Formulate an S3 Client standard initialization with the local MinIO endpoint (`http://localhost:9000`).
3. Iterate and stream each file from URL -> `fs` buffer -> MinIO `putObject`.
4. Update the MongoDB collections referencing the old `.secure_url` to point at the S3 bucket's public distribution URL.

## 12. POTENTIAL_ISSUES_AND_FIXES
- **Issue**: Frontend requests timing out to the backend.
  **Fix**: Verify `SERVER_BASE_URL` and `NEXT_PUBLIC_SERVER_URL` explicitly omit trailing slashes and match exact ports.
- **Issue**: Mongoose connection fails on Apple Silicon natively.
  **Fix**: Append `127.0.0.1` instead of `localhost` in `MONGODB_URI` or rely strictly on the `mongo:6` Docker image.
- **Issue**: Missing Cloudinary Preset preventing asset uploads.
  **Fix**: Provide a fallback URL mechanism inside `lib/cloudinary-config.ts` or set standard placeholder if environment variables aren't injected.

## 13. QUICK_CHECKLIST_FOR_DOCKER_DEPLOY
1. Validate Backend logs: `docker-compose logs -f backend` to verify MongoDB driver successfully connects.
2. Check `mongo` persistence: Assert `docker-compose restart mongo` preserves data.
3. Verify NextAuth Configuration matches localhost vs remote IP precisely.
4. Attempt a Media Upload test locally using MinIO interface at `:9001` to ensure bucket read/write permissions.

## 14. FILE_REFERENCE_MAP

| File Path | Reason |
| --- | --- |
| `app/package.json` | Next.js run/build setup and UI dependencies |
| `server/package.json` | Express.js backend startup config |
| `server/src/index.ts` | Central Express Application setup, routing, and database hook |
| `lib/cloudinary-config.ts` | Handles unauthenticated asset/video uploads to Cloudinary |
| `lib/mongodb.ts` | Next.js native database connection singleton wrapper |
| `components/ticket-image-upload.tsx`| Concrete consumer of external cloud asset APIs |
| `.env.local` | Source of truth for API keys and connection strings locally |