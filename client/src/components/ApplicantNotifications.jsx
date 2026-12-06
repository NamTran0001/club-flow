import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getNotifications,
  markNotificationRead,
} from "../api/notifications.js";

export function ApplicantNotifications() {
  const [items, setItems] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    setError("");
    getNotifications(controller.signal)
      .then((response) => {
        setItems(response.data || []);
        setState("ready");
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message);
          setState("error");
        }
      });
    return () => controller.abort();
  }, [retry]);
  async function markRead(notification) {
    setBusyId(notification.id);
    setError("");
    try {
      const response = await markNotificationRead(notification.id);
      setItems((current) =>
        current.map((item) =>
          item.id === notification.id ? response.data : item,
        ),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }
  return (
    <section
      className="panel tv3-section"
      aria-labelledby="notifications-title"
    >
      <h2 id="notifications-title">Thông báo kết quả</h2>
      {state === "loading" && <p role="status">Đang tải thông báo…</p>}
      {state === "error" && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setRetry((x) => x + 1)}
        >
          Thử tải lại thông báo
        </button>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {state === "ready" &&
        (items.length ? (
          <ul className="tv3-notifications">
            {items.map((item) => (
              <li key={item.id}>
                <strong>{item.title}</strong> ·{" "}
                {item.read ? "Đã đọc" : "Chưa đọc"}
                <p>{item.message}</p>
                <p className="muted">
                  {new Date(item.createdAt).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}{" "}
                  ·{" "}
                  <Link
                    to={`#application-${encodeURIComponent(item.applicationId)}`}
                  >
                    Xem hồ sơ
                  </Link>
                </p>
                {!item.read && (
                  <button
                    className="btn btn-secondary"
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => markRead(item)}
                  >
                    Đánh dấu đã đọc
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Bạn chưa có thông báo.</p>
        ))}
    </section>
  );
}
