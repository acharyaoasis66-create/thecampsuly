export default function AuthenticatedLoading() {
  return (
    <section className="route-loading" aria-busy="true">
      <span className="visually-hidden" role="status">Loading Campusly content</span>
      <header className="route-loading-heading" aria-hidden="true">
        <div className="route-loading-title">
          <span className="loading-placeholder route-loading-kicker" />
          <span className="loading-placeholder route-loading-headline" />
        </div>
        <span className="loading-placeholder route-loading-meta" />
      </header>
      <div className="route-loading-tabs" aria-hidden="true">
        <span className="loading-placeholder" />
        <span className="loading-placeholder" />
        <span className="loading-placeholder" />
      </div>
      <div className="route-loading-posts" aria-hidden="true">
        {[0, 1, 2].map((item) => (
          <article className="route-loading-post" key={item}>
            <span className="loading-placeholder route-loading-avatar" />
            <div className="route-loading-copy">
              <span className="loading-placeholder route-loading-author" />
              <span className="loading-placeholder route-loading-line" />
              <span className="loading-placeholder route-loading-line route-loading-line-short" />
              <span className="loading-placeholder route-loading-actions" />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
