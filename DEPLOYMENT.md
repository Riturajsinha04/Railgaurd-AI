# FogSafe Backend — Production Deployment Guide

This guide details the deployment of the FogSafe Railway backend across **Vercel Serverless + Supabase PostgreSQL**, Railway, Render, and Docker.

---

## 1. Cloud Deployment: Vercel + Supabase (Recommended)

### Step 1: Run PostgreSQL Migration on Supabase
You can apply the FogSafe database schema to your Supabase project in one of two ways:

#### Method A: Via Supabase SQL Editor (Recommended)
1. Open [Supabase Dashboard](https://supabase.com/dashboard).
2. Select your FogSafe project (`https://vpgbcsdlebxdqdejxars.supabase.co`).
3. Click on **SQL Editor** in the left sidebar.
4. Click **New Query**, paste the contents of `src/db/migrations/001_initial_schema.sql`, and click **Run**.

#### Method B: Via Migration CLI
```bash
DATABASE_URL="<YOUR_SUPABASE_CONNECTION_STRING>" npm run db:migrate
```

---

### Step 2: Deploy to Vercel
1. Push this repository to your GitHub account.
2. In [Vercel Dashboard](https://vercel.com/dashboard), click **Add New → Project** and import your repository.
3. Configure the following **Environment Variables** in Vercel:
   ```env
   NODE_ENV=production
   DATABASE_URL=postgresql://postgres.vpgbcsdlebxdqdejxars:[PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
   TRANSMITTER_API_KEY=<OUTPUT_OF_openssl_rand_-hex_32>
   RECEIVER_API_KEY=<OUTPUT_OF_openssl_rand_-hex_32>
   ```
   *(Note: Use the Supabase Transaction Pooler URL on port 6543 for optimal serverless connection pooling).*
4. Click **Deploy**. Vercel will build and deploy the backend with automatic HTTPS.

---

## 2. Alternative Cloud Deployment: Railway / Render

### Option A: Railway.app
1. Create a **New Project → Deploy from GitHub repo**.
2. Add Environment Variables:
   ```env
   NODE_ENV=production
   PORT=3000
   HOST=0.0.0.0
   DATABASE_URL=<YOUR_SUPABASE_POSTGRESQL_CONNECTION_STRING>
   TRANSMITTER_API_KEY=<OUTPUT_OF_openssl_rand_-hex_32>
   RECEIVER_API_KEY=<OUTPUT_OF_openssl_rand_-hex_32>
   ```
3. Deploy. Railway automatically provisions SSL/HTTPS.

### Option B: Render.com
1. Create a **New Web Service** connected to your repository.
2. Build & Start Commands:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm run start`
3. Add Environment Variables (`DATABASE_URL`, `NODE_ENV=production`, `HOST=0.0.0.0`, `TRANSMITTER_API_KEY`). Do not set `PORT`; Render injects the web-service port.

---

## 3. Zero-Downtime Key Rotation Procedure

When updating the transmitter API key across physical ESP32 devices:

1. **Generate the new key**:
   ```bash
   openssl rand -hex 32
   ```
2. **Update Backend Environment**:
   Set `TRANSMITTER_API_KEY` to include **both** the new key and the old key separated by a comma:
   ```env
   TRANSMITTER_API_KEY=new_key_abc123,old_key_xyz789
   ```
3. **Deploy Backend**: The backend now accepts packets signed with either key.
4. **Flash ESP32 Microcontrollers**: Update physical transmitter firmware with `new_key_abc123`.
5. **Retire the Old Key**:
   Once all devices are updated, change the backend configuration to:
   ```env
   TRANSMITTER_API_KEY=new_key_abc123
   ```

---

## 4. Post-Deployment Verification Checklist

- [ ] `GET /api/v1/health` returns `{"status": "healthy", "database": {"connected": true, "type": "supabase-postgresql"}}`.
- [ ] `POST /api/v1/ingest/packet` returns `401 Unauthorized` without `X-API-Key`.
- [ ] `POST /api/v1/ingest/packet` returns `200 OK` with valid `X-API-Key` and valid CRC packet.
- [ ] `GET /api/v1/signals/SIG001/status` reflects the updated aspect.
- [ ] Receiver ESP32 successfully queries the status endpoint and drives physical LEDs.
