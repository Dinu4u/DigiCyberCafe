# PDF fallback (Google Cloud Run)

This service uses Ghostscript and scale-to-zero Cloud Run instances. It is not used by the browser tool unless the user explicitly clicks the secure server fallback.

From this directory:

```bash
gcloud run deploy digicybercafe-pdf-fallback --source . --region YOUR_REGION --platform managed --allow-unauthenticated --min-instances 0 --max-instances 2 --memory 1Gi --cpu 1 --timeout 300
```

Set `NEXT_PUBLIC_PDF_FALLBACK_URL=https://YOUR_CLOUD_RUN_URL/api/compress-fallback` in the Next.js environment.
