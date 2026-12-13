# EMIS local dashboard testing

From a checkout of this branch with Node 22 or newer and Bun, run these commands from the repository root.

```sh
bun install --frozen-lockfile
npm ci --prefix tests/inbox
bun run build
node tests/inbox/check-build.mjs
node tests/inbox/server.mjs
```

Open http://127.0.0.1:8744 in two tabs. Pick different identities in the top bar. Try Sam → Lea → Val → Eden for a departmental report, Sam → Hari → Eden for HR and Pat → Eden for an executive report. Tess reports through Noel to Val. Val has an earlier report with feedback under Sent. Send synthetic documents only. Stop the server with Ctrl+C to discard the database and files.

The switcher exists only in this separate loopback server. The test build substitutes the identity provider and network services at bundle time. It uses the application shell, role landing logic, dashboard components, inbox and SQL procedures. It never reads Cloud credentials. Test identities can switch freely, so do not expose the server through a proxy, tunnel or public hosting.

## Automated checks

After the build, run the following from the repository root. The browser suite starts its own server on an ephemeral port. Set CHROME to an existing Chromium executable to skip the browser installation command.

```sh
bun test tests
node tests/inbox/reporting.mjs
node tests/inbox/tasks.mjs
npm exec --prefix tests/inbox -- playwright install chromium
node tests/inbox/browser.mjs
node tests/inbox/chat.mjs
```

The chat suite uses a simulated microphone in Chromium and tests playback, private pins, replies and responsive layouts. The fixture runs the messages and inbox migrations against PGlite in order. Local object storage holds bytes in memory and checks database access policies on download. BroadcastChannel substitutes for Supabase Realtime. The notification list and read actions use a local recipient filter. Unrelated dashboard data, previous submissions, server functions and authentication use fixtures. The suite covers reporting and chat, not unrelated departmental transactions, provider delivery or real staff permissions.

## Release checks

1. Check migration history before deployment. GHL recorded the inbox DDL as `20261212162314_applies_the_connected_inbox_migration.sql`. The later `20261212180000_connected_inbox.sql` now verifies the objects without recreating them. Never replay the DDL on an existing inbox. If a database has only the later version recorded or a partial schema, reconcile its history against the installed objects before applying migrations.
2. Apply `20261212232000_chat_features.sql` once in a transaction after the connected inbox is installed. This keeps existing messages and adds private pins, linked replies and audio formats in the private bucket. Confirm the list response includes pins and activity before publishing. The new controls stay hidden on older databases.
3. Confirm active staff bindings and reporting relationships in staging. Ensure the private bucket allows the intended document types and has a 15 MB limit.
4. Use designated staging accounts to confirm push updates, notification links, permissions, downloads after sign-out and sign-in, and access denial for unrelated accounts. Confirm VLC’s Sent view shows both earlier submissions and new ones. The existing history API returns up to 50 operational and 50 executive records per author. Prior records remain read-only in this view.
5. Verify native leave and finance approvals separately. A report approval does not authorise a leave request or payment. Retain all existing database records and objects on rollback.

## Staff task access

Apply `20261213001500_staff_task_access.sql` once in a transaction after the staff role lifecycle migration. Verify the lead has an active assignment scoped to the intended department or a valid work.assign grant. A dashboard label alone does not grant task access. Test a task with designated lead and staff accounts, refresh both boards, submit for review and confirm the lead can record a decision. Check that an unrelated department cannot see the task. No role grants or staff data are seeded by this migration.

### Staff task progress

Apply `20261213133000_task_progress_alerts.sql` in one transaction after the existing staff task access migrations and before publishing the new UI. Confirm the active lead in Departments, the recipient’s department, and both active staff bindings. An active scoped lead role, work.assign grant or operational reporting relationship can also authorize assignment. No individual names or account IDs are seeded.

Run `node tests/inbox/tasks.mjs` for permissions and alert counts. With the app built and CHROME set to Chromium, run `node tests/inbox/task-flow.mjs` for two sessions with PostgreSQL policies, desktop drag, touch drag, Start task and bell delivery. The local event bus simulates Realtime. Verify live propagation in two authorized sessions after publishing. Older tasks without a recorded creator cannot notify an original assigner reliably.
