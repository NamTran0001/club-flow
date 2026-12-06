import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import {
  getCampaign,
  getStatistics,
  exportApplications,
  getCv,
} from "../api/applications.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../components/DataStates.jsx";
import { AppLayout } from "../components/AppLayout.jsx";
import "./exec.css";

export function ExecApplicationsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [campaignId, setCampaignId] = useState("");
  const [campaign, setCampaign] = useState(null);
  const [stats, setStats] = useState({
    totalApplications: 0,
    pending: 0,
    shortlisted: 0,
    rejected: 0,
  });

  // Filters & pagination (preserved when closing drawer)
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [positionFilter, setPositionFilter] = useState("");
  const [sortBy, setSortBy] = useState("submittedAt");
  const [order, setOrder] = useState("desc");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 0,
  });
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  // Campaign list loading state (separate from application list)
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState(null);
  const [campaignsRetryKey, setCampaignsRetryKey] = useState(0);

  // Detail drawer state
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [internalNotes, setInternalNotes] = useState("");
  const [screeningBusy, setScreeningBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  // Debounce search input (300ms) so typing never spams the mock
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load the campaign list so screening is not tied to one hardcoded id.
  // Reloads when campaignsRetryKey changes (e.g. after campaign creation or
  // an explicit retry), so newly created campaigns are visible without a page
  // reload and the list survives logout/login since it always comes from the API.
  useEffect(() => {
    let active = true;
    setCampaignsLoading(true);
    setCampaignsError(null);
    (async () => {
      try {
        const res = await apiRequest("/campaigns?page=1&limit=100");
        if (!active) return;
        const list = [...(res.data || [])].sort((a, b) =>
          String(a.id).localeCompare(String(b.id)),
        );
        setCampaigns(list);
        // Do not auto-select the first campaign on first load. Leave campaignId
        // empty so the Executive explicitly picks a campaign from the dropdown,
        // instead of silently defaulting to the first (alphabetically) campaign
        // such as campaign_001. Only fall back when a previously selected campaign
        // is no longer in the list.
        if (campaignId && !list.some((c) => c.id === campaignId)) {
          setCampaignId(list[0]?.id || "");
        }
      } catch (err) {
        if (!active) return;
        setCampaignsError(err.message || "Không thể tải danh sách chiến dịch.");
      } finally {
        if (active) setCampaignsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [campaignsRetryKey]);

  function refreshCampaigns() {
    setCampaignsRetryKey((key) => key + 1);
  }

  // Detail drawer state

  const loadMeta = useCallback(async () => {
    if (!campaignId) return;
    try {
      const [campRes, statsRes] = await Promise.all([
        getCampaign(campaignId),
        getStatistics(campaignId),
      ]);
      setCampaign(campRes.data);
      setStats(
        statsRes.data || {
          totalApplications: 0,
          pending: 0,
          shortlisted: 0,
          rejected: 0,
        },
      );
    } catch {
      // List error handler covers global connectivity failure
    }
  }, [campaignId]);

  const loadList = useCallback(
    async (signal) => {
      if (!campaignId) return;
      setLoadingList(true);
      setListError(null);
      try {
        const params = new URLSearchParams({
          campaignId,
          sortBy,
          order,
          page: String(page),
          limit: "10",
        });
        if (statusFilter) params.set("status", statusFilter);
        if (positionFilter) params.set("positionId", positionFilter);
        if (debouncedSearch) params.set("search", debouncedSearch);

        const res = await apiRequest(`/applications?${params.toString()}`, {
          signal,
        });
        setRows(Array.isArray(res.data) ? res.data : []);
        setPagination(
          res.pagination || {
            page: 1,
            limit: 10,
            totalItems: 0,
            totalPages: 0,
          },
        );
      } catch (err) {
        if (err.name === "AbortError") return;
        setListError(err.message || "Không thể tải danh sách hồ sơ.");
      } finally {
        setLoadingList(false);
      }
    },
    [
      campaignId,
      debouncedSearch,
      order,
      page,
      positionFilter,
      sortBy,
      statusFilter,
    ],
  );

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const controller = new AbortController();
    loadList(controller.signal);
    return () => controller.abort();
  }, [loadList]);

  const openDrawer = useCallback(async (applicationId) => {
    setSelectedId(applicationId);
    setLoadingDetail(true);
    setDetailError(null);
    setBanner(null);
    try {
      const res = await apiRequest(`/applications/${applicationId}`);
      setDetail(res.data);
      setInternalNotes(res.data?.internalNotes || "");
    } catch (err) {
      setDetailError(err.message || "Không thể tải chi tiết hồ sơ.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  async function handleDecision(nextStatus) {
    if (!detail) return;
    setScreeningBusy(true);
    setBanner(null);
    try {
      const res = await apiRequest(`/applications/${detail.id}/screening`, {
        method: "PATCH",
        body: {
          status: nextStatus,
          internalNotes,
        },
      });
      const updated = res.data;

      // Update only this application in place without reloading page
      setRows((prev) =>
        prev.map((row) =>
          row.id === updated.id ? { ...row, status: updated.status } : row,
        ),
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              status: updated.status,
              internalNotes: updated.internalNotes,
            }
          : prev,
      );
      await loadMeta();
      setBanner({
        type: "success",
        text: `Đã cập nhật đơn ${updated.applicationCode} sang trạng thái ${updated.status}.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || "Không thể cập nhật trạng thái duyệt.",
      });
    } finally {
      setScreeningBusy(false);
    }
  }

  async function handleExportCsv() {
    setBanner(null);
    try {
      const csvText = await exportApplications(
        campaignId,
        statusFilter || undefined,
      );
      const blob = new Blob([csvText], { type: "text/csv; charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "applications.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || "Không thể xuất file CSV.",
      });
    }
  }

  async function handleOpenCv(applicationId, fileName) {
    try {
      const blob = await getCv(applicationId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || `Không thể mở ${fileName}.`,
      });
    }
  }

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h1>Duyệt hồ sơ ứng tuyển</h1>
          <p className="page-subtitle">
            {campaign
              ? `${campaign.name} · Hạn nộp: ${String(campaign.applicationEndDate).slice(0, 10)}`
              : "Quản lý và sàng lọc hồ sơ ứng viên."}
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleExportCsv}
          >
            Xuất CSV
          </button>
          {campaignId && (
            <Link
              to={`/exec/campaigns/${encodeURIComponent(campaignId)}/edit`}
              className="btn btn-outline"
            >
              Quản lý chiến dịch
            </Link>
          )}
          {stats.shortlisted > 0 ? (
            <Link
              to={`/exec/schedule/${campaignId}`}
              className="btn btn-primary"
            >
              Continue to Interview Scheduling
            </Link>
          ) : (
            <button type="button" className="btn btn-primary" disabled>
              Continue to Interview Scheduling
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`banner ${banner.type === "error" ? "banner-error" : "banner-success"}`}
          role={banner.type === "error" ? "alert" : "status"}
        >
          {banner.text}
        </div>
      )}

      <section className="stats-grid" aria-label="Thống kê hồ sơ">
        <div className="stat-card">
          <p className="stat-value">{stats.totalApplications}</p>
          <p className="stat-label">Tổng số đơn</p>
        </div>
        <div className="stat-card">
          <p className="stat-value">{stats.pending}</p>
          <p className="stat-label">Chờ duyệt (PENDING)</p>
        </div>
        <div className="stat-card">
          <p className="stat-value">{stats.shortlisted}</p>
          <p className="stat-label">Đạt vòng CV (SHORTLISTED)</p>
        </div>
        <div className="stat-card">
          <p className="stat-value">{stats.rejected}</p>
          <p className="stat-label">Từ chối (REJECTED)</p>
        </div>
      </section>

      <section className="panel">
        <h2>Tìm kiếm và lọc hồ sơ</h2>
        <div className="form-grid form-grid-2">
          <div className="field">
            <label htmlFor="app-campaign">Chiến dịch</label>
            <div
              style={{
                display: "flex",
                gap: "var(--space-2)",
                alignItems: "center",
              }}
            >
              {campaignsLoading ? (
                <LoadingState message="Đang tải danh sách chiến dịch..." />
              ) : campaignsError ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-2)",
                  }}
                >
                  <span
                    className="field-hint"
                    style={{ color: "var(--color-error)" }}
                  >
                    {campaignsError}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={refreshCampaigns}
                  >
                    Thử lại
                  </button>
                </div>
              ) : (
                <select
                  id="app-campaign"
                  value={campaignId}
                  onChange={(e) => {
                    setCampaignId(e.target.value);
                    setPage(1);
                    setSelectedId(null);
                    setDetail(null);
                  }}
                >
                  {!campaignId && (
                    <option value="" disabled>
                      Chọn chiến dịch
                    </option>
                  )}
                  {campaigns.length === 0 && !campaignId && (
                    <option value="" disabled>
                      Chưa có chiến dịch
                    </option>
                  )}
                  {campaigns.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.status})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="field">
            <label htmlFor="app-search">Tìm theo tên, email hoặc MSSV</label>
            <input
              id="app-search"
              type="search"
              placeholder="Ví dụ: Nguyễn Minh Anh hoặc 24120101"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="app-status">Trạng thái</label>
            <select
              id="app-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="PENDING">PENDING</option>
              <option value="SHORTLISTED">SHORTLISTED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="app-pos">Vị trí ứng tuyển</label>
            <select
              id="app-pos"
              value={positionFilter}
              onChange={(e) => {
                setPositionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả vị trí</option>
              {(campaign?.positions || []).map((pos) => (
                <option key={pos.id} value={pos.id}>
                  {pos.department} — {pos.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="app-sort">Sắp xếp theo</label>
            <select
              id="app-sort"
              value={`${sortBy}:${order}`}
              onChange={(e) => {
                const [nextSort, nextOrder] = e.target.value.split(":");
                setSortBy(nextSort);
                setOrder(nextOrder);
                setPage(1);
              }}
            >
              <option value="submittedAt:desc">Ngày nộp (Mới nhất)</option>
              <option value="submittedAt:asc">Ngày nộp (Cũ nhất)</option>
              <option value="fullName:asc">Tên ứng viên (A–Z)</option>
              <option value="status:asc">Trạng thái</option>
            </select>
          </div>
        </div>
      </section>

      <div
        className={`review-workspace ${selectedId ? "review-workspace-split" : ""}`}
      >
        <section className="panel" aria-label="Danh sách hồ sơ">
          <h2>Danh sách hồ sơ ({pagination.totalItems})</h2>

          {loadingList ? (
            <LoadingState message="Đang tải danh sách hồ sơ..." />
          ) : listError ? (
            <ErrorState message={listError} onRetry={() => loadList()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Không có hồ sơ phù hợp"
              message="Chưa có đơn ứng tuyển nào khớp với bộ lọc hiện tại."
            />
          ) : (
            <>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Bảng hồ sơ"
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Ứng viên</th>
                      <th>Vị trí</th>
                      <th>Ngày nộp</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.applicationCode}</strong>
                        </td>
                        <td>
                          <div>{row.fullName}</div>
                          <div className="field-hint">{row.studentId}</div>
                        </td>
                        <td>{row.positionName}</td>
                        <td>{String(row.submittedAt).slice(0, 10)}</td>
                        <td>
                          <span
                            className={`badge badge-${row.status.toLowerCase()}`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => openDrawer(row.id)}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination-bar">
                <span className="field-hint">
                  Trang {pagination.page} / {Math.max(1, pagination.totalPages)}
                </span>
                <div className="page-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {selectedId && (
          <aside className="drawer-panel" aria-label="Chi tiết hồ sơ ứng tuyển">
            <div
              className="page-header"
              style={{ marginBottom: "var(--space-3)" }}
            >
              <h2 style={{ margin: 0 }}>Chi tiết hồ sơ</h2>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSelectedId(null);
                  setDetail(null);
                }}
              >
                Đóng
              </button>
            </div>

            {loadingDetail ? (
              <LoadingState message="Đang tải chi tiết hồ sơ..." />
            ) : detailError ? (
              <ErrorState
                message={detailError}
                onRetry={() => openDrawer(selectedId)}
              />
            ) : detail ? (
              <div>
                <dl className="meta-grid">
                  <div className="meta-item">
                    <dt>Mã đơn</dt>
                    <dd>{detail.applicationCode}</dd>
                  </div>
                  <div className="meta-item">
                    <dt>Ứng viên</dt>
                    <dd>
                      {detail.fullName} ({detail.studentId})
                    </dd>
                  </div>
                  <div className="meta-item">
                    <dt>Vị trí</dt>
                    <dd>{detail.positionName}</dd>
                  </div>
                  <div className="meta-item">
                    <dt>Trạng thái</dt>
                    <dd>
                      <span
                        className={`badge badge-${detail.status.toLowerCase()}`}
                      >
                        {detail.status}
                      </span>
                    </dd>
                  </div>
                </dl>

                <div style={{ marginBottom: "var(--space-4)" }}>
                  <h3>Thư động lực</h3>
                  <p style={{ margin: 0 }}>{detail.motivationStatement}</p>
                </div>

                <div style={{ marginBottom: "var(--space-4)" }}>
                  <h3>CV đính kèm (PDF)</h3>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleOpenCv(detail.id, detail.cvFileName)}
                  >
                    Mở CV: {detail.cvFileName}
                  </button>
                </div>

                <div
                  className="field"
                  style={{ marginBottom: "var(--space-4)" }}
                >
                  <label htmlFor="drawer-notes">
                    Ghi chú nội bộ (chỉ Executive thấy)
                  </label>
                  <textarea
                    id="drawer-notes"
                    value={internalNotes}
                    disabled={screeningBusy}
                    onChange={(e) => setInternalNotes(e.target.value)}
                  />
                </div>

                <div className="page-actions">
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={screeningBusy}
                    onClick={() => handleDecision("SHORTLISTED")}
                  >
                    Shortlist Candidate
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={screeningBusy}
                    onClick={() => handleDecision("REJECTED")}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ) : null}
          </aside>
        )}
      </div>
    </AppLayout>
  );
}
