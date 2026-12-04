export default function Loading() {
  return (
    <main className="global-loading" aria-busy="true">
      <div className="loading-frame">
        <header className="loading-masthead" aria-hidden="true">
          <span className="loading-wordmark">campusly<span>.</span></span>
          <span className="loading-placeholder loading-masthead-action" />
        </header>
        <section className="loading-heading" aria-hidden="true">
          <div className="loading-title-group">
            <span className="loading-placeholder loading-kicker" />
            <span className="loading-placeholder loading-title" />
          </div>
          <span className="loading-placeholder loading-meta" />
        </section>
        <div className="loading-tabs" aria-hidden="true">
          <span className="loading-placeholder" />
          <span className="loading-placeholder" />
          <span className="loading-placeholder" />
        </div>
        <section className="loading-posts" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <article className="loading-post" key={item}>
              <span className="loading-placeholder loading-avatar" />
              <div className="loading-post-copy">
                <span className="loading-placeholder loading-author" />
                <span className="loading-placeholder loading-line" />
                <span className="loading-placeholder loading-line loading-line-short" />
                <span className="loading-placeholder loading-actions" />
              </div>
            </article>
          ))}
        </section>
        <p className="loading-status" role="status" aria-live="polite">Opening your page…</p>
      </div>
    </main>
  );
}
