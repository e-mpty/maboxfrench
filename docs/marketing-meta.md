# Connect Facebook and Instagram to Mabox French

These steps require the Facebook account that manages the institute's Page and permission to administer the Meta app. Keep publishing disabled throughout setup. No app credentials belong in a ticket, chat, repository, screenshot, browser storage, or workflow export.

## 1. Prepare the accounts

1. Sign in to Facebook as the person who administers the institute. Confirm the correct Page in [Meta Business Suite](https://business.facebook.com/). Check that you can create content and manage the Page. Complete any identity, two-factor authentication or Page publishing authorization prompts.
2. In Instagram, switch the institute's account to a professional Business or Creator account. Link it to the correct Facebook Page through the Page's linked accounts or Business Suite. Confirm both assets are assigned to your user. Do not link a personal Instagram account.
3. For a connection that includes only Facebook, skip the Instagram link. The integration uses Facebook Login and the Page-linked Instagram API. An Instagram Login-only app uses different permissions and tokens. See [Meta's getting started guide](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/get-started/).

## 2. Register the app

1. Open [Meta for Developers](https://developers.facebook.com/apps/), complete developer registration if prompted and choose **Create app**. Name it Mabox French Marketing, supply a monitored contact email, and associate the institute's business portfolio where requested.
2. Select the business use cases that support managing Facebook Pages and publishing to Instagram professional accounts via Facebook Login. Enable the Pages API, Instagram API with Facebook Login, and Facebook Login for Business where offered. Dashboard labels vary with the selected use case. Use the [app creation guide](https://developers.facebook.com/docs/development/create-an-app/) and [business login guide](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business/).
3. In the basic settings, set the app domain to `maboxfrench.in` and the website to `https://maboxfrench.in/`. Add the app icon, contact email, accurate public privacy policy and data deletion instructions. Verify that the policy actually covers social data, retention, revocation and deletion. Publish the instructions before submitting for review. Do not invent a deletion callback URL.
4. Enable the web OAuth login flow and HTTPS. Add the following exact valid redirect URI, with no trailing slash or query string. It must load the signed-in admin dashboard.

   `https://maboxfrench.in/admin/marketing-accounts`

5. For Facebook Login for Business, create a configuration that returns a user access token through the authorization code flow. Select Page and Instagram assets and grant only the required capabilities. Record the configuration ID for the server. If using the supported classic login dialog without a configuration ID, the application sends the scope list instead.
6. Under permissions and features, select the permissions below. If a required permission is unavailable, check the use case and access level. Do not bypass review with a manually copied access token.

| Permission | Use |
| --- | --- |
| pages_show_list | Discover the Pages the administrator granted |
| pages_read_engagement | Read Page information and supported post metrics |
| pages_manage_posts | Publish Page content |
| instagram_basic | Discover the linked professional account |
| instagram_content_publish | Create and publish Instagram media |
| instagram_manage_insights | Read supported Instagram insights when analytics is enabled |
| publish_video | Optional Facebook video publishing, when supported and granted |

Check [Page post permissions](https://developers.facebook.com/docs/pages-api/posts/) and [Instagram publishing requirements](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/content-publishing/) for your app version and role. Meta may require additional Page engagement permissions, tasks or business permissions for specific endpoints or when access is granted via Business Manager. If required, use an approved business login configuration and repeat authorization. The module does not manage comments, ads or private messages. Facebook video is blocked without a recorded video grant.

## 3. Configure secrets directly on the VPS

After installing the release and indexes per [marketing operations](marketing.md), sign in over SSH. Use a trusted administrative terminal without session recording. The following commands append only missing secrets to the existing protected application environment. Never replace an existing encryption key without migrating stored tokens. Losing it requires reconnecting accounts.

```bash
sudo -i
set +x
umask 077
envfile=/var/www/maboxfrench/shared/.env
test -s "$envfile" || exit 1
if ! grep -q '^MARKETING_TOKEN_KEY=' "$envfile"; then
  printf '\nMARKETING_TOKEN_KEY=%s\n' "$(openssl rand -base64 32)" >> "$envfile"
fi
if ! grep -q '^MARKETING_WORKER_SECRET=' "$envfile"; then
  printf '\nMARKETING_WORKER_SECRET=%s\n' "$(openssl rand -hex 32)" >> "$envfile"
fi
chown root:mabox "$envfile"
chmod 0640 "$envfile"
exit
sudoedit /var/www/maboxfrench/shared/.env
```

If a blank key already exists, remove only the blank placeholder in the editor and run the generation step again. Keep one value per name. Use Meta's basic settings to obtain the App ID and reveal the App Secret directly into the protected editor. Keep any credential manager clipboard history disabled. Enter the configuration ID if applicable. These are placeholders, not values to deploy.

```dotenv
MARKETING_ORIGIN=https://maboxfrench.in
MARKETING_PUBLISH_ENABLED=false
META_APP_ID=<app ID>
META_APP_SECRET=<app secret>
META_LOGIN_CONFIG_ID=<configuration ID or leave empty>
META_VIDEO_ENABLED=false
META_GRAPH_VERSION=v27.0
```

Confirm the configured version is supported by your app. Restart the API via the documented service procedure in a maintenance window. No frontend build variable contains a credential. The API uses a separate key for AES-256-GCM token encryption and authenticates the platform and external account ID as associated data. Back up the key separately from MongoDB.

## 4. Authorize and verify without publishing

1. Keep the app in development mode with the administrator assigned an app role where Meta allows it. Sign in to Mabox as an administrator at the configured HTTPS origin.
2. Open **Marketing → Social Accounts → Connect or renew access**. Use the same browser and tab for the complete flow. The one-time state expires in ten minutes. Start over if the dashboard session expires.
3. On Meta, select only the institute's intended assets. Review the requested permissions, confirm and return to Mabox. No one should ask you for an access token. The API exchanges the code, reads grants and eligible Pages, encrypts the returned Page credentials and creates disabled destinations. The current discovery request covers up to 100 Pages.
4. Confirm account names and IDs. Click **Test access**. This is a read check. It cannot prove that a live post will succeed. Enable only the intended accounts, then choose defaults under **Marketing → Settings**. Confirm that a draft preview renders correctly. Do not publish a public test.
5. If Meta reports a redirect mismatch, check the exact scheme, domain, path and trailing slash. If there are no eligible accounts, recheck Page tasks, the professional link, selected assets, app roles and granted permissions. If a previously denied grant is missing, edit the business integration in Meta and reauthorize. A disabled or expired account cannot dispatch.
6. For production access, follow [App Review](https://developers.facebook.com/docs/app-review/) for the business and use case. Complete business verification if required. Explain each permission, provide reviewer access through Meta's secure review process and a recording of the actual authorized workflow. Request advanced access where needed. Do not provide production admin passwords, real student information or production tokens. If review requires a live action, obtain separate permission and use designated test assets.
7. After approval and verification, set up the [private n8n service](../deploy/marketing/README.md). Keep the publishing switch off until the institute explicitly authorizes real posting and queued content has been reviewed. Turn on Facebook video separately only after its permission and endpoint are verified.

## Revocation and incident response

Disable the destination, cancel pending posts, and choose **Disconnect** to remove the local encrypted credential. Revoke the business integration in Meta as well to revoke external grants. A local disconnect does not delete remote posts. Reconnect through the same flow after a permission change, expiry or key rotation. For suspected compromise disable publishing, stop the workflows, revoke affected authorizations, rotate affected secrets, review audit records and reconcile uncertain attempts before reactivation.

Live credentials, Meta review, video processing and remote publishing are unverified. No real content was published during implementation.
