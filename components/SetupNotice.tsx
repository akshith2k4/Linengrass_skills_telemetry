export function SetupNotice() {
  return (
    <div className="panel setup">
      <div className="setup-badge">Setup required</div>
      <h2>Connect a Postgres database</h2>
      <p>
        Add a connection string to <code>.env.local</code> and run the migration. Supabase, Neon,
        RDS and local Postgres all work.
      </p>
      <pre>
        <code>{`DATABASE_URL=postgresql://user:password@host:5432/postgres
npm run migrate`}</code>
      </pre>
      <p className="dim">
        Then point the hook at this app:{" "}
        <code>LG_TELEMETRY_URL=https://your-app/api/telemetry</code>
      </p>
    </div>
  );
}
