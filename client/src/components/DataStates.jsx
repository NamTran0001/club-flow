export function LoadingState({ message = 'Đang tải dữ liệu...' }) {
  return (
    <div className="state-box state-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export function ErrorState({
  title = 'Không thể tải dữ liệu',
  message = 'Đã xảy ra lỗi khi kết nối tới máy chủ.',
  onRetry,
}) {
  return (
    <div className="state-box state-error" role="alert">
      <p className="state-title">{title}</p>
      <p className="state-desc">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Thử lại (Retry)
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title = 'Chưa có dữ liệu',
  message = 'Hiện tại chưa có mục nào để hiển thị.',
  action = null,
}) {
  return (
    <div className="state-box state-empty">
      <p className="state-title">{title}</p>
      <p className="state-desc">{message}</p>
      {action && <div className="state-action">{action}</div>}
    </div>
  );
}