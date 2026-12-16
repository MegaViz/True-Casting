# Backblaze B2 setup

The API stores media in two B2 buckets through the S3-compatible API (`STORAGE_PROVIDER=b2`).

## Buckets

| Bucket | Visibility | Contents |
| --- | --- | --- |
| `B2_BUCKET_PUBLIC` | public, served through the CDN at `MEDIA_PUBLIC_BASE_URL` | processed profile photos, portfolio, reels, listing media, banners |
| `B2_BUCKET_PRIVATE` | private; only short-lived presigned URLs (60 seconds for documents) | KYC and GST documents, selfies, audition videos, invoice PDFs, data exports |

1. Create both buckets in the region you put in `B2_REGION` / `B2_ENDPOINT`
   (for example `eu-central-003`, `https://s3.eu-central-003.backblazeb2.com`).
2. Enable **default encryption (SSE-B2)** on both.
3. Add a lifecycle rule on the private bucket that deletes unfinished multipart uploads after 2 days.
   The worker purges expired files itself ([`data-retention.md`](data-retention.md)).
4. CORS (both buckets) so browsers can `PUT` directly:

   ```json
   [{
     "corsRuleName": "uploads",
     "allowedOrigins": ["https://truecasting.in"],
     "allowedOperations": ["s3_put", "s3_get", "s3_head"],
     "allowedHeaders": ["content-type", "content-length"],
     "exposeHeaders": ["etag"],
     "maxAgeSeconds": 3600
   }]
   ```

   `etag` must be exposed: multipart uploads send each part's ETag to `/media/uploads/{id}/complete`.
   React Native uploads do not need CORS.

## Application key

Create one application key restricted to the two buckets with `listBuckets, listFiles, readFiles,
writeFiles, deleteFiles` (no `writeBuckets`, never the master key). Put it in `B2_KEY_ID` and
`B2_APPLICATION_KEY`. Rotate by creating a second key, deploying it, then deleting the first.

## CDN

Point `media.truecasting.in` (Cloudflare or Bunny) at the public bucket and set
`MEDIA_PUBLIC_BASE_URL` to it. Object keys contain the asset id and never change, so long-lived
immutable caching is safe. Never put the private bucket behind the CDN.

## Check

On staging, uploading a profile photo should go `PENDING_UPLOAD` → `READY` within a few seconds
(`GET /api/v1/media/{id}` or the `media.status` socket event).
