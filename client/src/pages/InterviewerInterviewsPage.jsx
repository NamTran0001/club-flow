import { useEffect, useState } from "react";
import { AppLayout } from "../components/AppLayout.jsx";
import { TaskState } from "../components/TaskState.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";
import {
  getMyInterviews,
  getAssessment,
  putAssessment,
} from "../api/assessments.js";
import { completeEntry } from "../api/schedules.js";
import { apiRequest, apiBlobRequest } from "../api/client.js";

const dateTime = (value) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export function InterviewerInterviewsPage() {
  const [items, setItems] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  usePageTitle("Buổi phỏng vấn của tôi");
  useEffect(() => {
    let active = true;
    setState("loading");
    (async () => {
      try {
        const first = await getMyInterviews(1);
        const data = [...(first.data || [])];
        for (
          let page = 2;
          page <= (first.pagination?.totalPages || 1);
          page++
        ) {
          const next = await getMyInterviews(page);
          data.push(...(next.data || []));
        }
        if (active) {
          setItems(data);
          setState("ready");
        }
      } catch (err) {
        if (active) {
          setError(err.message);
          setState("error");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [retry]);
  return (
    <AppLayout>
      <section className="page-heading">
        <p className="eyebrow">Người phỏng vấn</p>
        <h1>Buổi phỏng vấn của tôi</h1>
        <p>Chỉ các buổi được phân công và đã xác nhận hoặc hoàn thành.</p>
      </section>
      {state === "loading" && (
        <TaskState title="Đang tải" message="Đang lấy danh sách phỏng vấn…" />
      )}
      {state === "error" && (
        <TaskState
          title="Không thể tải"
          message={error}
          retry={() => setRetry((x) => x + 1)}
          role="alert"
        />
      )}
      {state === "ready" &&
        (items.length ? (
          <div className="tv3-list">
            {items.map((item) => (
              <InterviewCard
                key={item.id}
                item={item}
                reload={() => setRetry((x) => x + 1)}
              />
            ))}
          </div>
        ) : (
          <TaskState
            title="Chưa có buổi phỏng vấn"
            message="Khi bạn được phân công, các buổi đã xác nhận sẽ xuất hiện ở đây."
          />
        ))}
    </AppLayout>
  );
}

function InterviewCard({ item, reload }) {
  const [assessment, setAssessment] = useState(null);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    score: 3,
    recommendation: "PASS",
    comments: "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getAssessment(item.id),
      apiRequest(`/applications/${encodeURIComponent(item.applicationId)}`),
    ]).then(([a, p]) => {
      if (!active) return;
      if (a.status === "fulfilled") {
        setAssessment(a.value.data);
        setForm({
          score: a.value.data.score,
          recommendation: a.value.data.recommendation,
          comments: a.value.data.comments || "",
        });
      } else if (a.reason?.code !== "ASSESSMENT_NOT_FOUND")
        setError(a.reason.message);
      if (p.status === "fulfilled") setProfile(p.value.data);
    });
    return () => {
      active = false;
    };
  }, [item.id, item.applicationId]);
  async function downloadCv() {
    setError("");
    try {
      const blob = await apiBlobRequest(
        `/applications/${encodeURIComponent(item.applicationId)}/cv`,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = profile?.cvFileName || "CV.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message);
    }
  }
  async function complete() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await completeEntry(item.campaignId, item.id);
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await putAssessment(item.id, {
        ...form,
        score: Number(form.score),
      });
      setAssessment(result.data);
      setNotice("Đã lưu đánh giá.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel tv3-entry">
      <h2>
        {item.applicant?.fullName || profile?.fullName || item.applicationId}
      </h2>
      <p>
        {item.positionName} · {dateTime(item.startTime)} · {item.room?.name} ·{" "}
        {item.status === "COMPLETED" ? "Đã hoàn thành" : "Đã xác nhận"}
      </p>
      {profile && (
        <div>
          <p>
            Mã sinh viên: {profile.studentId} · Hồ sơ:{" "}
            {profile.motivationStatement || "Không có thư động lực"}
          </p>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={downloadCv}
          >
            Tải CV
          </button>
        </div>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {item.status === "CONFIRMED" && (
        <div>
          <p className="muted">
            Chỉ đánh giá sau khi buổi phỏng vấn kết thúc và được đánh dấu hoàn
            thành.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy || new Date(item.endTime).getTime() > Date.now()}
            onClick={complete}
          >
            Đánh dấu đã hoàn thành
          </button>
        </div>
      )}
      {assessment && (
        <p>
          Đánh giá hiện tại: {assessment.score}/5 · {assessment.recommendation}{" "}
          · {assessment.comments}
        </p>
      )}
      {item.status === "COMPLETED" && (
        <form onSubmit={submit} className="tv3-form">
          <h3>{assessment ? "Cập nhật đánh giá" : "Nộp đánh giá"}</h3>
          <label htmlFor={`assess-${item.id}-score`}>Điểm (1–5)</label>
          <select
            id={`assess-${item.id}-score`}
            value={form.score}
            onChange={(e) =>
              setForm({ ...form, score: Number(e.target.value) })
            }
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <label htmlFor={`assess-${item.id}-recommendation`}>Đề xuất</label>
          <select
            id={`assess-${item.id}-recommendation`}
            value={form.recommendation}
            onChange={(e) =>
              setForm({ ...form, recommendation: e.target.value })
            }
          >
            <option value="PASS">Pass</option>
            <option value="FAIL">Fail</option>
          </select>
          <label htmlFor={`assess-${item.id}-comments`}>Nhận xét</label>
          <textarea
            id={`assess-${item.id}-comments`}
            maxLength={1000}
            value={form.comments}
            onChange={(e) => setForm({ ...form, comments: e.target.value })}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Đang lưu…" : "Lưu đánh giá"}
          </button>
        </form>
      )}
    </article>
  );
}
