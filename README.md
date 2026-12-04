# Sprint development dashboard (web, Vercel)

A Next.js version of the Streamlit dashboard in the parent folder, built to be shared through
[Vercel](https://vercel.com). It has the same tabs (Overview, People, Burndown & burnup, Kanban
board, Velocity, Work items) and the same sidebar filters, and computes metrics the same way (see the
[parent README](../README.md#how-the-metrics-work)).

## How it works

- **One shared ADO PAT, kept on the server.** API routes (`app/api/*`) call Azure DevOps with the
  PAT from environment variables. The PAT is never sent to the browser. Nothing is written to ADO.
- **One shared access password.** The page shows its own sign-in form, and every API route requires a
  valid session (checked in `proxy.ts` and again in each route). A session is a signed token valid for
  7 days. It's set as an HTTP-only cookie and also kept by the page in `sessionStorage` and sent as an
  `Authorization: Bearer` header, so sign-in still works in sandboxed or cookie-blocking iframes.
  Changing `DASHBOARD_PASSWORD` or `AUTH_SECRET` signs everyone out.
- **Caching.** Each warm serverless instance caches ADO responses in memory: sprints for 15 minutes,
  current work items for 5 minutes, and past daily snapshots for a day. **Refresh data** reloads
  anything cached before the click.
- **Filtering and charts run in the browser**, so changing filters does not call ADO again.

## Deploy to Vercel

1. Push the repository to GitHub, GitLab or Bitbucket and import it in Vercel, or deploy straight
   from this folder with `npx vercel`.
2. In the Vercel project, set **Root Directory** to `KalTire/sprint-planning/dev-dashboard/kal-tire-deloitte-web-dashboard`
   (the framework preset is detected as Next.js).
3. Add these **Environment Variables** (Production and Preview):

   | Name | Value |
   | --- | --- |
   | `ADO_ORG` | `https://dev.azure.com/ORG` |
   | `ADO_PROJECT` | Project name |
   | `ADO_PAT` | PAT with **Work Items: Read** only |
   | `DASHBOARD_PASSWORD` | The password you share with viewers (use a long one) |
   | `AUTH_SECRET` | 32+ random characters, e.g. `openssl rand -base64 32` |
   | `ADO_SPRINT_ROOT` | Optional. Default sprint folder (defaults to `...\Customer 360\Release 2`) |
   | `ADO_FUNCTIONAL_AREA_FIELD` | Optional. Display or reference name (defaults to `Functional Area`) |
   | `ADO_DEFAULT_FUNCTIONAL_AREAS` | Optional. Comma-separated functional areas selected by default (defaults to `CMS, DAM`; set it empty to show all) |
   | `FRAME_ANCESTORS` | Optional. Sites allowed to embed the dashboard (defaults to `https://dev.azure.com https://*.visualstudio.com`). Read at build time, so redeploy after changing it |

4. Deploy, then share the URL and the password.

## Embed in an Azure DevOps dashboard

1. Deploy to Vercel first. ADO is served over HTTPS, so it can't embed `http://localhost`.
2. On the ADO dashboard, choose **Edit** → **Add Widget** → **Embedded Webpage**, set the URL to your
   Vercel production URL (e.g. `https://your-app.vercel.app`), and make the widget as large as possible.
3. Viewers sign in once inside the widget with the dashboard password and stay signed in for 7 days
   while the cookie is allowed. If the browser blocks third-party cookies, they sign in again each
   time the ADO tab is opened.

Notes:

- Framing is only allowed from the sites in `FRAME_ANCESTORS` (sent as a CSP `frame-ancestors` header).
- The ADO widget sandboxes its iframe and blocks regular form posts, so sign-in uses `fetch` instead.
- In production, the session cookie is `SameSite=None; Secure; Partitioned`, so it works inside the
  iframe. Partitioning means signing in inside ADO and signing in on the Vercel URL directly are
  separate.
- Don't turn on Vercel **Deployment Protection** for the URL you embed. Its sign-in page can't load
  inside an iframe, so the widget would stay blank or show "did not load within allowed time".
  Vercel protects deployment-specific URLs (`<project>-<hash>-<team>.vercel.app`) by default, so
  embed the production domain (`<project>.vercel.app`). It always points to the latest production
  deployment.
- If the widget still shows "If the site doesn't load properly…", open the URL directly to confirm the
  deployment works, and check that the ADO organization's URL is covered by `FRAME_ANCESTORS`.

**Security notes**

- Everyone with the password sees what the PAT can see, so use a PAT scoped to **Work Items: Read**,
  ideally from a service account, and set a sensible expiry. Rotate the password when the audience
  changes.
- For stronger protection on a URL you don't embed, turn on Vercel **Deployment Protection** (Vercel
  Authentication, or Password Protection on Pro plans). Also restrict who has access to the Vercel project.
- This shows client (Kal Tire) project data on a third-party host, so confirm that fits your
  engagement's data-handling rules before sharing.

## Run locally

```sh
cd kal-tire-deloitte-web-dashboard
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

## Checks

```sh
npm test            # unit tests (metrics and auth)
npm run typecheck
npm run build
```
