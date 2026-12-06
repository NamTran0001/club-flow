import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "../components/AppLayout.jsx";
import { TaskState } from "../components/TaskState.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";
import {
  getApplicationsPage,
  getResult,
  putResult,
  publishResult,
  completeCampaign,
} from "../api/results.js";

export function ExecutiveResultsPage() {
  const [applications, setApplications] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [items, setItems] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completing, setCompleting] = useState(false);
  const [refresh, setRefresh] = useState(0);
  usePageTitle("Kết quả tuyển thành viên");

  // Load every application once. The campaign selector below is built from
  // the shortlisted rows, so no campaign id is hardcoded.
  useEffect(() => {
    let active = true;
    setState("loading");
    setError("");
    (async () => {
      try {
        const first = await getApplicationsPage(1);
        const all = [...(first.data || [])];
        for (
          let page = 2;
          page <= (first.pagination?.totalPages || 1);
          page++
        ) {
          if (!active) return;
          const next = await getApplicationsPage(page);
          all.push(...(next.data || []));
        }
        if (!active) return;
        const shortlisted = all.filter(
          (application) => application.status === "SHORTLISTED",
        );
        setApplications(all);
        setSelectedCampaignId((current) =>
          shortlisted.some((application) => application.campaignId === current)
            ? current
            : shortlisted[0]?.campaignId || "",
        );
        setState("ready");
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
  }, [refresh]);

  const campaigns = useMemo(() => {
    const map = new Map();
    for (const application of applications) {
      if (
        application.status === "SHORTLISTED" &&
        !map.has(application.campaignId)
      ) {
        map.set(
          application.campaignId,
          application.campaignName || application.campaignId,
        );
      }
    }
    return [...map].map(([id, name]) => ({ id, name }));
  }, [applications]);

  // Results are shown for the selected campaign only.
  useEffect(() => {
    let active = true;
    if (!selectedCampaignId) {
      setItems([]);
      return () => {
        active = false;
      };
    }
    const eligible = applications.filter(
      (application) =>
        application.status === "SHORTLISTED" &&
        application.campaignId === selectedCampaignId,
    );
    (async () => {
      const rows = await Promise.all(
        eligible.map(async (application) => {
          try {
            return {
              application,
              result: (await getResult(application.id)).data,
            };
          } catch (err) {
            return { application, error: err.message };
          }
        }),
      );
      if (active) setItems(rows);
    })();
    return () => {
      active = false;
    };
  }, [applications, selectedCampaignId]);

  async function completeSelected() {
    setCompleting(true);
    setError("");
    setNotice("");
    try {
      const response = await completeCampaign(selectedCampaignId);
      setNotice(`Đã hoàn tất chiến dịch (${response.data.status}).`);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(
        err.details
          ? `${err.message} ${JSON.stringify(err.details)}`
          : err.message,
      );
    } finally {
      setCompleting(false);
    }
  }

  return (
    <AppLayout>
      <section className="page-heading">
        <p className="eyebrow">Ban tổ chức</p>
        <h1>Kết quả tuyển thành viên</h1>
        <p>
          Mỗi hồ sơ có quyết định riêng. Chỉ công bố sau khi buổi phỏng vấn hoàn
          thành và có đánh giá.
        </p>
      </section>
      {error && state !== "error" && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {state === "loading" && (
        <TaskState
          title="Đang tải kết quả"
          message="Đang lấy hồ sơ và quyết định…"
        />
      )}
      {state === "error" && (
        <TaskState
          title="Không thể tải kết quả"
          message={error}
          retry={() => setRefresh((x) => x + 1)}
          role="alert"
        />
      )}
      {state === "ready" && (
        <>
          <div className="tv3-actions tv3-section">
            <label htmlFor="result-campaign">Chiến dịch</label>
            <select
              id="result-campaign"
              value={selectedCampaignId}
              onChange={(event) => setSelectedCampaignId(event.target.value)}
            >
              {campaigns.length ? (
                campaigns.map((campaign) => (
                  <option value={campaign.id} key={campaign.id}>
                    {campaign.name}
                  </option>
                ))
              ) : (
                <option value="">Chưa có hồ sơ shortlist</option>
              )}
            </select>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => setRefresh((x) => x + 1)}
            >
              Làm mới
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={completing || !selectedCampaignId}
              onClick={completeSelected}
            >
              {completing ? "Đang hoàn tất..." : "Hoàn tất chiến dịch"}
            </button>
          </div>
          {notice && <p role="status">{notice}</p>}
          {items.length ? (
            <div className="tv3-list">
              {items.map((row) => (
                <ResultCard key={row.application.id} row={row} />
              ))}
            </div>
          ) : (
            <TaskState
              title="Chưa có hồ sơ shortlist"
              message="Hồ sơ đạt vòng CV sẽ xuất hiện ở đây."
            />
          )}
        </>
      )}
    </AppLayout>
  );
}

function ResultCard({ row }) {
  const { application } = row;
  const [result, setResult] = useState(row.result);
  const [decision, setDecision] = useState(
    row.result?.status === "FAIL" ? "FAIL" : "PASS",
  );
  const [error, setError] = useState(row.error || "");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(action, success) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await action();
      setResult(response.data);
      setNotice(success);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel tv3-entry">
      <h2>
        {application.fullName} · {application.positionName}
      </h2>
      <p>
        Mã hồ sơ: {application.applicationCode || application.id} · Trạng thái
        CV: {application.status}
      </p>
      <p>
        Quyết định: <strong>{result?.status || "Chưa tải được"}</strong> ·{" "}
        {result?.published ? "Đã công bố" : "Chưa công bố"}
      </p>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!result?.published && (
        <div className="tv3-actions">
          <label htmlFor={`result-${application.id}-decision`}>
            Quyết định
          </label>
          <select
            id={`result-${application.id}-decision`}
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
          >
            <option value="PASS">Pass</option>
            <option value="FAIL">Fail</option>
          </select>
          <button
            className="btn btn-secondary"
            type="button"
            disabled={busy}
            onClick={() =>
              act(
                () => putResult(application.id, decision),
                "Đã ghi kết quả; ứng viên chưa thấy quyết định này.",
              )
            }
          >
            Lưu kết quả
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={busy || !result || result.status === "PENDING"}
            onClick={() =>
              act(
                () => publishResult(application.id),
                "Đã công bố và gửi thông báo.",
              )
            }
          >
            Công bố
          </button>
        </div>
      )}
    </article>
  );
}
