export function TaskState({ title, message, retry }) {
  return <section className="panel" role="status"><h2>{title}</h2><p>{message}</p>{retry && <button type="button" className="btn btn-secondary" onClick={retry}>Thử lại</button>}</section>;
}
