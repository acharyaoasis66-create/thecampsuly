export default function MessageDetailLoading() {
  return (
    <div aria-busy="true">
        <p className="visually-hidden" role="status">Loading conversation…</p>
        <section className="messages-thread message-thread-loading" aria-hidden="true">
          <header className="messages-thread-header">
            <span className="loading-placeholder message-loading-back" />
            <div className="message-loading-person">
              <span className="loading-placeholder message-loading-name" />
              <span className="loading-placeholder message-loading-handle" />
            </div>
          </header>
          <div className="messages-stream message-loading-stream">
            <span className="message-loading-bubble message-loading-bubble-other" />
            <span className="message-loading-bubble message-loading-bubble-own" />
            <span className="message-loading-bubble message-loading-bubble-short" />
            <span className="message-loading-bubble message-loading-bubble-own message-loading-bubble-small" />
          </div>
          <div className="message-compose message-loading-compose">
            <span className="loading-placeholder message-loading-input" />
            <span className="loading-placeholder message-loading-send" />
          </div>
        </section>
    </div>
  );
}
