# Madds Client

On Windows, double-click **Start-Madds-Client.cmd** with Node.js 24 and the Socials dependencies installed. It starts the sibling madds-pr backend and this web app using their existing .env files, reuses running services on ports 5190 and 5191, and opens the portal chooser. Keep the window open and press Ctrl+C to stop services launched here.

Run Node 24. Start the updated madds-pr service with npm start in its own directory. Then run npm start in madds-client and open http://127.0.0.1:5191. The client server uses only Node built-ins. Run npm test here and node --test test/client.test.mjs from madds-pr.

## Portals

Open / to choose a portal. Both routes use Firebase Google sign-in.

- /admin manages campaign reporting, client invitations and revocation, client-facing titles, page connections, sync status and manual metrics. Create projects directly here, without Socials campaigns or team assignments. Changing the report title leaves the internal campaign name unchanged.
- /client displays only campaigns assigned to the verified Google email.
- Set CLIENT_ADMIN_EMAILS on the Socials backend to a comma-separated list of reporting administrators. Omit it to inherit PR_ADMIN_EMAILS. An empty value disables the standalone admin route. Reporting admin permission alone gives no access to payroll or Socials operations. Project reporting controls live in Madds Client only.
- To provision an Instagram page for selection across projects, omit campaign from its IG_ACCOUNTS entry. It starts disconnected. Entries with a campaign number are restricted to that project and initially connected. Use one entry per handle. Connect and disconnect take effect on the next scheduled import. Already imported records remain visible after disconnection. Use Refresh to read the latest status.

## Create and share a project

1. Open Admin and select Create project. Enter the project name, client, inclusive dates and optional private description.
2. Add Instagram usernames for manual reporting, or connect pages already authorized on the server. A username alone cannot authorize automatic imports.
3. Under Share project, grant each verified Google email access. Copy and share the client portal link. No invitation email is sent automatically.
4. Clients sign in to view assigned projects. Revoke access to block future reads and exports.

On first startup the backend copies existing reporting projects, permissions and history into dedicated client tables. Later changes to Socials campaigns do not affect these projects. Use the project number displayed in Madds Client for new Instagram connections.

## Configuration

- In madds-client/.env set SOCIALS_URL to the HTTPS origin of Madds Socials (local default http://127.0.0.1:5190). Set HOST=0.0.0.0 and the service PORT when hosting. Serve the client over HTTPS.
- Enable Google sign-in in the Socials Firebase project and add the client hostname to Firebase Authentication authorized domains. Only the public Firebase config passes through the proxy. The Socials backend verifies the Google identity and project access on every report request.
- Deploy the updated Socials backend first. It creates reporting tables automatically in the existing database. Use persistent storage, and back it up before deployment.
- In Madds Client → Admin portal → Share project, grant the client's verified Google email access. Anyone granted access sees every page and report for that project. Revoke to block future requests. Previously downloaded files remain with the recipient.
- Add daily records manually in the same dialog. Use raw whole counts for each day, plus the total follower count at that point. Saving the same page and date replaces the record. Use Remove to correct an accidental entry.

## Instagram Login

1. For Unified Login use a Meta system-user configuration with Instagram assets, instagram_basic and instagram_manage_insights. Set IG_CONFIG_ID to its numeric ID and use the Meta app ID and secret. For legacy Instagram Login only, omit IG_CONFIG_ID and use Instagram app credentials. Use a professional Creator or Business account. For legacy login configure the permissions instagram_business_basic and instagram_business_manage_insights. Use an authorized test account until Meta grants the access required for other accounts.
2. Register the exact public HTTPS address of the client admin page as the valid redirect URI. For example, https://client.example.com/admin. Add that hostname to Firebase Authentication authorized domains. Start the connection on this same HTTPS origin in the same browser tab. For local testing, use a secure HTTPS development origin serving the client app.
3. Set the following on the madds-pr backend only. Generate a persistent encryption key with node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))". Keep this key private and stable across restarts and instances.

    IG_CONFIG_ID=
    IG_APP_ID=
    IG_APP_SECRET=
    IG_REDIRECT_URI=https://client.example.com/admin
    IG_TOKEN_KEY=
    IG_VERSION=v24.0

4. Restart the backend and client. In Admin, choose the project, enter the expected Instagram username, select Connect Instagram, and authorize that account. Check Refresh for the import result. Sync now requests a background import.
5. The server encrypts OAuth tokens at rest and attempts renewal for legacy Instagram tokens within ten days of expiration. For Unified Login, reconnect when access expires. Repeat Connect Instagram for each fanpage. Only the matching username is attached to the selected project. If access is revoked, reconnect. Disconnect removes the saved project token. Already imported records remain. Revoke app access in Instagram to withdraw the platform grant.

## Optional manually provisioned tokens

Only configure dedicated campaign pages. Insights include all activity on the account within the project dates, including unrelated posts. They do not establish attribution or unique audience size. The server filters reel publication dates to the campaign dates.

Get an authorized Instagram Login access token with basic account and insights read permissions for each professional account. Configure these variables only in madds-pr/.env or its secret manager. Use the project number shown in Madds Client and a lowercase username without @.

    IG_VERSION=v24.0
    IG_ACCOUNTS='[{"campaign":10,"handle":"example","token":"REPLACE_WITH_AUTHORIZED_TOKEN"}]'

Restart Socials after configuration or token rotation. Tokens supplied via IG_ACCOUNTS require manual renewal. Keep tokens out of source control. Verify API version, permissions and day boundaries against Instagram Insights on a test account before client rollout.

The running server syncs at startup and every six hours. It revisits today's partial numbers and six prior dates using IST windows. Daily rows are upserted. Followers are snapshots, so earlier days may lack follower data. Reels include lifetime metrics from the most recent 25 media items checked per run. Older saved reels can become stale. Missing data is not zero. Check server warnings and update times after sync. A sleeping server cannot run the timer.

## Reports

Select the project and date range. Presets include today, seven days, 30 days and this month. Apply custom dates for up to 366 days. Excel contains daily rows and reel lifetime counts in separate sheets. Use Print / PDF to save the summary and all three tables. The client app never needs database credentials.
