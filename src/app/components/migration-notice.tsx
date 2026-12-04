export interface MigrationNoticeProps {
  migration: string;
  moduleName: string;
}

export function MigrationNotice({
  migration,
  moduleName,
}: Readonly<MigrationNoticeProps>) {
  return (
    <section className="migration-notice" role="status">
      <p className="eyebrow"><span className="eyebrow-mark" /> DATABASE SETUP REQUIRED</p>
      <h2>{moduleName} is not available yet.</h2>
      <p>
        The database has not exposed the required tables. Apply
        {" "}<code>{migration}</code>{" "}
        to the connected Supabase project, then refresh this page.
      </p>
    </section>
  );
}
