# Deploying PaySure

The repository ships a `Dockerfile` (Next.js server, Prisma, Tesseract and Poppler for
receipt OCR) and a Render Blueprint (`render.yaml`) that creates the web service and a
PostgreSQL database together.

## Preview deployment on Render

1. Sign in at render.com and connect your GitHub account (grant access to this repository).
2. **New → Blueprint**, choose this repository and the branch to deploy.
3. When asked for `NEXT_PUBLIC_APP_URL`, enter the address Render will give the service,
   e.g. `https://paysure.onrender.com` (the service name is `paysure`; if Render adds a
   suffix, update the value afterwards and redeploy, since it is built into the bundle).
4. Apply. The first deploy builds the image, then on start runs `prisma migrate deploy`
   and the idempotent permission/role seed, and serves on Render's `PORT`.
5. Health check: `https://<your-service>/api/health`.

What the preview settings mean:

| Setting          | Preview value     | Effect                                                               |
| ---------------- | ----------------- | -------------------------------------------------------------------- |
| `APP_ENV`        | `development`     | PaySure Sandbox provider enabled; built-in file checks               |
| `MAIL_TRANSPORT` | `console`         | Verification and invite links are printed to the service log         |
| `AUTH_SECRET`    | generated         | Session signing key — rotating it signs everyone out                 |
| `TRUST_PROXY`    | `true`            | Client IPs from Render's `X-Forwarded-For`                           |
| `STORAGE_DRIVER` | `local` (default) | Encrypted receipt files on the container disk — **lost on redeploy** |

To let other people sign up, add an SMTP provider: set `MAIL_TRANSPORT=smtp` and
`SMTP_URL=smtps://USER:PASSWORD@smtp.example.com:465`. Until then, open the service's
**Logs** tab after registering and follow the printed verification link.

Free-plan limits: the web service sleeps when idle (first request takes ~1 minute) and the
free database expires after 30 days. Choose paid plans for anything beyond a preview.

## Production

`APP_ENV=production` (or `staging`) is refused at boot unless all of these are set:

- `MAIL_TRANSPORT=smtp` with `SMTP_URL`
- `MALWARE_SCANNER=clamav` with a reachable `clamd` (`CLAMAV_HOST`, `CLAMAV_PORT`) running
  current `freshclam` signatures
- `STORAGE_ENCRYPTION_KEY` (32 random bytes, base64: `openssl rand -base64 32`), or
  `STORAGE_DRIVER=s3` with a private bucket — container disks are not durable storage
- The Sandbox provider is off unless `ENABLE_SANDBOX_PROVIDER=true`

Optional: `REDIS_URL` for shared rate limits and the BullMQ receipt worker
(`RECEIPT_PROCESSING=queue`, run `npm run worker` as a separate background service).

## Any other Docker host

```bash
docker build --build-arg NEXT_PUBLIC_APP_URL=https://paysure.example.com -t paysure .
```

```bash
docker run -p 3000:3000 -e DATABASE_URL=postgresql://... -e AUTH_SECRET=... -e NEXT_PUBLIC_APP_URL=https://paysure.example.com paysure
```
