import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { getApplication } from "../api/applications.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { AppLayout } from "../components/AppLayout.jsx";
import {
  formatDate,
  formatDateTime,
  formatTimeRange,
} from "../apply/format.js";
import { InterviewSchedule } from "../pages/MyApplicationsPage.jsx";

function ApplicationDetailPage() {
  const { applicationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  usePageTitle("Chi tiết hồ sơ ứng tuyển");

  useEffect(() => {
    let active = true;
    if (!applicationId) {
      setLoading(false);
      setError("ID hồ sơ không hợp lệ.");
      return () => {
        active = false;
      };
    }
    async function loadApplication() {
      try {
        const res = await getApplication(applicationId);
        if (active && res?.data) {
          setApplication(res.data);
        }
      } catch (err) {
        if (active) {
          // Prioritize error code/message from API, fall back to generic message
          const apiError = err.code
            ? { message: err.message, code: err.code }
            : { message: err.message || "Không thể tải chi tiết hồ sơ." };
          setError(apiError.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadApplication();

    return () => {
      active = false;
    };
  }, [applicationId]);

  if (loading) {
    return (
      <AppLayout>
        <section className="status-card" role="status" aria-live="polite">
          <p className="eyebrow">C6 · Chi tiết hồ sơ</p>
          <h1>Đang tải chi tiết...</h1>
        </section>
      </AppLayout>
    );
  }

  if (!application && !error) {
    return (
      <AppLayout>
        <section className="status-card" role="status" aria-live="polite">
          <p className="eyebrow">C6 · Chi tiết hồ sơ</p>
          <h1>Không tìm thấy hồ sơ</h1>
          <p className="muted">
            Hồ sơ ứng tuyển không tồn tại hoặc bạn không có quyền xem.
          </p>
        </section>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout>
        <section className="status-card" role="status" aria-live="polite">
          <p className="eyebrow">C6 · Chi tiết hồ sơ</p>
          <h1>Lỗi</h1>
          <p className="muted">{error}</p>
        </section>
      </AppLayout>
    );
  }

  // Extract query params from current location to preserve search/filter/sort/page
  const searchParams = new URLSearchParams(location.search);
  const preservedPage = searchParams.get("page") || "";

  function goBack() {
    // Navigate back, preserving the query params (search/filter/sort/page)
    const currentSearch = new URLSearchParams();
    if (preservedPage) currentSearch.set("page", preservedPage);
    // If there are other search params, keep them
    const keys = ["status", "positionId", "search", "sortBy", "order"];
    keys.forEach((key) => {
      if (searchParams.has(key)) {
        currentSearch.set(key, searchParams.get(key));
      }
    });
    const query = currentSearch.toString()
      ? `?${currentSearch.toString()}`
      : "";
    navigate(-1, { state: { from: "/my-applications" + query } });
  }

  return (
    <AppLayout>
      <section className="page-heading">
        <p className="eyebrow">C6 · Chi tiết hồ sơ ứng tuyển</p>
        <h1>{application.campaignName || "Chi tiết hồ sơ"}</h1>
        <p>
          {application.positionName || "Vị trí ứng tuyển"} ·
          {applicationStatusLabel(application.status)}
        </p>
      </section>

      <ApplicantNotifications />

      <div className="detail-view">
        <dl className="detail-list application-details">
          {application.campaignName ? (
            <div>
              <dt>Chiến dịch</dt>
              <dd>{application.campaignName}</dd>
            </div>
          ) : null}
          {application.positionName ? (
            <div>
              <dt>Vị trí</dt>
              <dd>{application.positionName}</dd>
            </div>
          ) : null}
          {application.submittedAt ? (
            <div>
              <dt>Ngày nộp</dt>
              <dd>{formatDateTime(application.submittedAt)}</dd>
            </div>
          ) : null}
          {application.status ? (
            <div>
              <dt>Trạng thái</dt>
              <dd>
                <span
                  className={`badge badge-${application.status.toLowerCase()}`}
                >
                  {applicationStatusLabel(application.status)}
                </span>
              </dd>
            </div>
          ) : null}
        </dl>

        <InterviewSchedule interview={application.interview} />

        {application.motivationStatement ? (
          <div style={{ marginTop: "var(--space-4)" }}>
            <h3>Thư động lực</h3>
            <p style={{ margin: 0 }}>{application.motivationStatement}</p>
          </div>
        ) : null}

        <div style={{ marginTop: "var(--space-4)" }}>
          <button className="btn btn-primary" onClick={goBack}>
            Quay lại danh sách hồ sơ
          </button>
        </div>
      </div>
    </AppLayout>
  );
}

function applicationStatusLabel(status) {
  return APPLICATION_STATUS_LABEL[status] || status;
}

const APPLICATION_STATUS_LABEL = {
  DRAFT: "Nháp",
  OPEN: "Mở",
  CLOSED: "Đóng",
  CONFIRMED: "Xác nhận",
  COMPLETED: "Hoàn thành",
  SHORTLISTED: "Đạt vòng CV",
  PENDING: "Chờ",
  REJECTED: "Từ chối",
};

export { ApplicationDetailPage };
