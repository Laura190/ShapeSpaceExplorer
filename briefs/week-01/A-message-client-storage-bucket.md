# Message to the client: a temporary storage bucket for the hosting test (H1)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21.
- **Why:** plan §9.2 Q9. The client agreed to create the temporary bucket that ticket H1 needs in week 3. This message tells them exactly what to set up.
- **Status: withdrawn 2026-12-21, do not send.** The project owner decided that Release 1 uses local data only, so H1 no longer needs a bucket (plan Q9). Kept for Phase 2b (hosted datasets, implementation plan §10.3). If it was already sent, tell the client it is not needed for now. Before reusing it: Experiment 3's bundle is about 215 MB, not about 160 MB (total about 270 MB per conversion), and production needs a custom domain because `r2.dev` is for testing only. *Updated by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead.*
- **Original status:** draft for the project owner to send. Fill in the bracketed parts first.

---

> **Subject:** ShapeSpaceExplorer web viewer: a temporary storage bucket for week 3
>
> Hi [name],
>
> Thank you for offering to set up the storage. Here is what we need and why.
>
> **What it is for.** In week 3 we test whether the viewer can open a dataset straight from cloud storage, the way it will once datasets are published online. We will upload the converted Experiment 1 and Experiment 3 bundles (made from the public Zenodo data, nothing private) and open them from our test site and from our own computers. The test ends at the spike review at the end of week 3. After that you can delete the bucket, or keep the account for the real hosting in week 9.
>
> **What it costs.** Under 1 GB in total (Experiment 3 is about 160 MB). That is well inside Cloudflare R2's free allowance, and R2 does not charge for downloads. Please check their current pricing page; Cloudflare may ask for a payment method to turn R2 on, even when usage stays free.
>
> **What we need by [date, start of week 3]:**
>
> 1. **A Cloudflare account with R2 turned on**, or an existing one. If you can, use the account that will later host the real datasets.
> 2. **A bucket** named `sse-viewer-test`, with the location left on automatic.
> 3. **Public read access** through the bucket's `r2.dev` development address, in the bucket's settings under public access. Please send us that address. It is fine for a test; real hosting would use a proper web address.
> 4. **These CORS settings**, also in the bucket's settings. They let the viewer read files from our test site and from our computers:
>    ```json
>    [
>      {
>        "AllowedOrigins": [
>          "https://laura190.github.io",
>          "https://cmcb-warwick.github.io",
>          "http://localhost:5173",
>          "http://localhost:4173"
>        ],
>        "AllowedMethods": ["GET", "HEAD"],
>        "AllowedHeaders": ["Range"],
>        "ExposeHeaders": ["Content-Length", "Content-Range", "Accept-Ranges", "ETag"],
>        "MaxAgeSeconds": 3600
>      }
>    ]
>    ```
> 5. **An upload key for this bucket only:** an R2 API token with "Object Read & Write" permission, limited to `sse-viewer-test`. It comes as an Access Key ID and a Secret Access Key. **Please don't email the secret.** Send it through a password manager's sharing feature, or read it to me over the phone, and I will keep it in a password manager. We only ever use it to upload to this bucket.
>
> Nothing else is needed from you. We set the caching headers ourselves when we upload. When the test is over, deleting the token (and the bucket, if you don't want to keep it) removes our access.
>
> If anything here is unclear, or your institution would rather use a different storage service, just tell me and we'll adapt the test.
>
> Thanks,
> [A]

---

## Notes for the team (not part of the message)

- **What H1 checks with this bucket** (plan H1): CORS from the fork's Pages site and from localhost; HTTP range requests (the viewer reads parts of chunk and track files, BUNDLE_FORMAT §7.2); and `Cache-Control: immutable` set at upload (BUNDLE_FORMAT §10).
- **Origins:** `laura190.github.io` is where the fork's Pages site serves the viewer during development, and `cmcb-warwick.github.io` is the future production site. 5173 is Vite's development server and 4173 is `vite preview`, which the Playwright tests use.
- **The token** goes into a password manager, never into git, CI settings or chat. Delete it after X0 unless the client keeps the bucket for P2.
- **Sizes:** Experiment 3's bundle is estimated at about 160 MB (plan §9.3). C4 measures the real size before the upload.
