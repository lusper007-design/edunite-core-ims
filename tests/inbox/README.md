# Connected inbox

From the repository root, install the isolated PostgreSQL test dependency and run the suite.

```sh
npm ci --prefix tests/inbox
node tests/inbox/reporting.mjs
bun test tests
```

The fixture runs the messages and inbox migrations in PGlite. It models Supabase identities, reporting relationships, notifications and object metadata. It does not connect to an external database, upload real objects or send email.

## Release sequence

1. Apply `supabase/migrations/20261212180000_connected_inbox.sql` after the existing EMIS migrations in staging. Verify the private `emis-inbox` bucket, size limit and allowed MIME types. The client requires this migration.
2. Confirm active staff bindings. Under Organisation & Access, configure operational, HR and executive recipients for each test account. No staff or relationships are seeded. Check each link in a multi-step route.
3. Deploy the matching build to staging. With two signed-in accounts on separate devices, send a PDF and a Word document. Check the bell, direct link, sender receipt, reload, download and file checksums. Verify an unrelated account cannot retrieve either object. Check again after sign-out and sign-in.
4. Test a draft, submission, correction and resubmission. Forward through the configured reviewers. Check attachment access, read-only copies, notification counts and final decisions. Test HR and executive routes separately. Existing leave, payroll and financial authorisations remain in their own applications.
5. Verify small screens, keyboard navigation, notification updates and reconnection. Check for unlinked objects after interrupted uploads before deciding a retention policy. Never remove linked objects.
6. Repeat the migration before publishing the production build. To roll back the UI, redeploy the previous build and retain the inbox tables and objects.
