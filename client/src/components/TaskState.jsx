export function TaskState({ title, message, retry, role = "status" }) {
  const headingId = `taskstate-${title.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <section className="panel" role={role} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      <p>{message}</p>
      {retry && (
        <button type="button" className="btn btn-secondary" onClick={retry}>
          Thử lại
        </button>
      )}
    </section>
  );
}
