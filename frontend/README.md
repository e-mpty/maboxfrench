# Mabox French frontend

React, Vite, Tailwind CSS, DaisyUI, React Router, Remix Icon, Motion, and Axios. The existing [Mabox API](https://github.com/e-mpty/maboxfrench) remains the source of truth; this app does not create a database or a second backend.

## Configure and verify

Run `npm run dev` to start Vite. It watches frontend source files and hot-reloads the page when they change; nodemon is not needed for the frontend.

For local development, leave `VITE_MABOX_API_URL` unset: requests use `/api/v1`, and Vite proxies `/api` and `/health` to `http://127.0.0.1:3000`. Override the proxy with `API_PROXY_TARGET` if the local API uses another host or port. For a separately deployed API, set `VITE_MABOX_API_URL` to the public API base including `/api/v1` (for example, `https://api.example.com/api/v1`). It is a public Vite setting and must not contain credentials. Add the frontend origin to the API’s `WEB_ORIGIN` allowlist for direct cross-origin deployment. Serve the SPA entry document on client-side routes, excluding any proxied API paths.

```sh
pnpm install
pnpm exec tsc --noEmit && pnpm build
```

Authentication uses the API’s bearer and refresh token flow. Tokens are kept in memory; reloading the app requires signing in again. Only the theme preference is persisted locally. The API enforces permissions independently of client-side route protection.

## API and design limits

- Public registration submits an admission request, not an account or a confirmed booking. Preferred dates are included in the API’s `message` field. Accounts are created by administrators.
- The API does not expose a public website-content, social-link, pricing, or batch catalog endpoint. The pricing cards reproduce the Figma reference prices, which are not live rates. Plan actions open an inquiry and send the chosen plan in the admission message; they do not start checkout or charge anyone.
- The supplied design has play controls but no recording URLs. The controls show the preview descriptions and a link to request a live demo.
- A1/A2 papers use the API’s access-window-filtered question papers. Online exams use the API’s server-authoritative timers, access codes, answer saving, and submission endpoints. Speaking sessions link to the assigned Google Meet when present. The API’s student paper response does not expose an audio URL for listening questions.
- Production end-to-end verification requires an accessible deployment with configured MongoDB and storage, plus student, teacher, and admin test accounts. Use non-production records for exercising exam submissions and administrator mutations.
