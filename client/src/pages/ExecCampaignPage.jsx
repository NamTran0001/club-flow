import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../components/DataStates.jsx";
import { AppLayout } from "../components/AppLayout.jsx";
import "./exec.css";

function emptyPosition() {
  return {
    id: null,
    name: "",
    department: "",
    quota: 1,
    description: "",
    requirements: "",
  };
}

function toDateInput(iso) {
  return iso ? String(iso).slice(0, 10) : "";
}

function toTimeInput(iso) {
  return iso ? String(iso).slice(11, 16) : "";
}

export function ExecCampaignPage() {
  const { campaignId } = useParams();
  const isEdit = Boolean(campaignId);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [status, setStatus] = useState("DRAFT");
  const [form, setForm] = useState({
    name: "",
    clubName: "",
    description: "",
    instructions: "",
    applicationStartDate: "",
    applicationEndDate: "",
    interviewDate: "",
  });
  const [positions, setPositions] = useState([emptyPosition()]);
  const [deletedPositionIds, setDeletedPositionIds] = useState([]);
  const [slots, setSlots] = useState([]);
  const [newSlot, setNewSlot] = useState({ start: "09:00", end: "09:20" });

  const [fieldErrors, setFieldErrors] = useState({});
  const [banner, setBanner] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const isReadOnly = isEdit && status !== "DRAFT";

  const loadCampaign = useCallback(async () => {
    if (!isEdit) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [campRes, slotsRes] = await Promise.all([
        apiRequest(`/campaigns/${campaignId}`),
        apiRequest(`/campaigns/${campaignId}/slots`),
      ]);
      const c = campRes.data;
      setStatus(c.status);
      setForm({
        name: c.name || "",
        clubName: c.clubName || "",
        description: c.description || "",
        instructions: c.instructions || "",
        applicationStartDate: toDateInput(c.applicationStartDate),
        applicationEndDate: toDateInput(c.applicationEndDate),
        interviewDate: c.interviewDate || "",
      });
      setPositions(
        Array.isArray(c.positions) && c.positions.length > 0
          ? c.positions.map((p) => ({
              id: p.id,
              name: p.name || "",
              department: p.department || "",
              quota: Number(p.quota) || 1,
              description: p.description || "",
              requirements: p.requirements || "",
            }))
          : [],
      );
      setDeletedPositionIds([]);
      setSlots(Array.isArray(slotsRes.data) ? slotsRes.data : []);
    } catch (err) {
      setLoadError(err.message || "Không thể tải thông tin chiến dịch.");
    } finally {
      setLoading(false);
    }
  }, [campaignId, isEdit]);

  useEffect(() => {
    if (isEdit) {
      loadCampaign();
    } else {
      setLoading(false);
      setLoadError(null);
      setStatus("DRAFT");
    }
  }, [isEdit, loadCampaign]);

  function validateForm() {
    const errors = {};
    if (!form.name.trim()) errors.name = "Vui lòng nhập tên chiến dịch.";
    if (!form.clubName.trim())
      errors.clubName = "Vui lòng nhập tên câu lạc bộ.";
    if (!form.applicationStartDate)
      errors.applicationStartDate = "Vui lòng chọn ngày mở đơn.";
    if (!form.applicationEndDate)
      errors.applicationEndDate = "Vui lòng chọn ngày đóng đơn.";
    if (!form.interviewDate)
      errors.interviewDate = "Vui lòng chọn ngày phỏng vấn.";

    if (
      form.applicationStartDate &&
      form.applicationEndDate &&
      form.applicationEndDate <= form.applicationStartDate
    ) {
      errors.applicationEndDate = "Ngày đóng đơn phải sau ngày mở đơn.";
    }
    if (
      form.applicationEndDate &&
      form.interviewDate &&
      form.interviewDate <= form.applicationEndDate
    ) {
      errors.interviewDate = "Ngày phỏng vấn phải sau ngày đóng đơn.";
    }

    if (positions.length === 0) {
      errors.positions = "Cần có ít nhất một vị trí tuyển dụng.";
    } else {
      positions.forEach((pos, idx) => {
        if (!pos.name.trim())
          errors[`positions[${idx}].name`] = "Vui lòng nhập tên vị trí.";
        if (!pos.department.trim())
          errors[`positions[${idx}].department`] =
            "Vui lòng nhập tên ban / bộ phận.";
        const q = Number(pos.quota);
        if (!Number.isInteger(q) || q < 1 || q > 100) {
          errors[`positions[${idx}].quota`] =
            "Chỉ tiêu phải là số nguyên từ 1 đến 100.";
        }
      });
    }
    return errors;
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function updatePosition(index, key, value) {
    setPositions((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [key]: value } : item,
      ),
    );
    const errKey = `positions[${index}].${key}`;
    setFieldErrors((prev) => {
      if (!prev[errKey]) return prev;
      const next = { ...prev };
      delete next[errKey];
      return next;
    });
  }

  function addPositionRow() {
    setPositions((prev) => [...prev, emptyPosition()]);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.positions;
      return next;
    });
  }

  function removePositionRow(index) {
    const target = positions[index];
    if (target?.id) {
      setDeletedPositionIds((prev) => [...prev, target.id]);
    }
    setPositions((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function saveDraftAndReturnId() {
    const payloadBase = {
      name: form.name.trim(),
      clubName: form.clubName.trim(),
      description: form.description.trim(),
      instructions: form.instructions.trim(),
      applicationStartDate: `${form.applicationStartDate}T00:00:00+07:00`,
      applicationEndDate: `${form.applicationEndDate}T23:59:59+07:00`,
      interviewDate: form.interviewDate,
    };

    if (!isEdit) {
      const res = await apiRequest("/campaigns", {
        method: "POST",
        body: {
          ...payloadBase,
          positions: positions.map((p) => ({
            name: p.name.trim(),
            department: p.department.trim(),
            quota: Number(p.quota),
            description: p.description.trim(),
            requirements: p.requirements.trim(),
          })),
        },
      });
      return res.data;
    }

    await apiRequest(`/campaigns/${campaignId}`, {
      method: "PATCH",
      body: payloadBase,
    });

    for (const delId of deletedPositionIds) {
      await apiRequest(`/campaigns/${campaignId}/positions/${delId}`, {
        method: "DELETE",
      });
    }

    for (const pos of positions) {
      const posBody = {
        name: pos.name.trim(),
        department: pos.department.trim(),
        quota: Number(pos.quota),
        description: pos.description.trim(),
        requirements: pos.requirements.trim(),
      };
      if (pos.id) {
        await apiRequest(`/campaigns/${campaignId}/positions/${pos.id}`, {
          method: "PATCH",
          body: posBody,
        });
      } else {
        await apiRequest(`/campaigns/${campaignId}/positions`, {
          method: "POST",
          body: posBody,
        });
      }
    }

    const refreshed = await apiRequest(`/campaigns/${campaignId}`);
    return refreshed.data;
  }

  async function handleSaveDraft(e) {
    e.preventDefault();
    setBanner(null);
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setBanner({
        type: "error",
        text: "Vui lòng kiểm tra lại các trường bị lỗi bên dưới.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const saved = await saveDraftAndReturnId();
      setFieldErrors({});
      setBanner({
        type: "success",
        text: "Đã lưu bản nháp chiến dịch thành công.",
      });
      if (!isEdit && saved?.id) {
        navigate(`/exec/campaigns/${saved.id}/edit`, { replace: true });
      } else {
        await loadCampaign();
      }
    } catch (err) {
      if (err.details && typeof err.details === "object") {
        setFieldErrors(err.details);
      }
      setBanner({
        type: "error",
        text: err.message || "Không thể lưu chiến dịch.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublish() {
    setBanner(null);
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setBanner({
        type: "error",
        text: "Không thể xuất bản vì còn trường thiếu hoặc ngày không hợp lệ.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const saved = await saveDraftAndReturnId();
      const targetId = saved?.id || campaignId;
      await apiRequest(`/campaigns/${targetId}/open`, { method: "POST" });
      setStatus("OPEN");
      setFieldErrors({});
      setBanner({
        type: "success",
        text: "Chiến dịch đã được xuất bản (OPEN).",
      });
      if (!isEdit && targetId) {
        navigate(`/exec/campaigns/${targetId}/edit`, { replace: true });
      } else {
        await loadCampaign();
      }
    } catch (err) {
      if (err.details && typeof err.details === "object") {
        setFieldErrors(err.details);
      }
      setBanner({
        type: "error",
        text: err.message || "Không thể xuất bản chiến dịch.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClose() {
    if (!isEdit || status !== "OPEN") return;
    const confirmed = window.confirm(
      "Đóng chiến dịch này? Ứng viên sẽ không thể nộp hồ sơ nữa và bạn có thể tiến hành xác nhận lịch phỏng vấn.",
    );
    if (!confirmed) return;
    setBanner(null);
    setSubmitting(true);
    try {
      await apiRequest(`/campaigns/${campaignId}/close`, { method: "POST" });
      setStatus("CLOSED");
      setFieldErrors({});
      setBanner({ type: "success", text: "Đã đóng chiến dịch (CLOSED)." });
      await loadCampaign();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || "Không thể đóng chiến dịch.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddSlot() {
    if (!isEdit || !form.interviewDate) return;
    setBanner(null);
    setSubmitting(true);
    try {
      const res = await apiRequest(`/campaigns/${campaignId}/slots`, {
        method: "POST",
        body: {
          slots: [
            {
              startTime: `${form.interviewDate}T${newSlot.start}:00+07:00`,
              endTime: `${form.interviewDate}T${newSlot.end}:00+07:00`,
            },
          ],
        },
      });
      setSlots((prev) => [...prev, ...(res.data || [])]);
      setBanner({ type: "success", text: "Đã thêm khung giờ phỏng vấn." });
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || "Không thể thêm khung giờ.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSlot(slotId) {
    if (!isEdit) return;
    setSubmitting(true);
    setBanner(null);
    try {
      await apiRequest(`/campaigns/${campaignId}/slots/${slotId}`, {
        method: "DELETE",
      });
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
      setBanner({ type: "success", text: "Đã xóa khung giờ phỏng vấn." });
    } catch (err) {
      setBanner({
        type: "error",
        text: err.message || "Không thể xóa khung giờ.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading)
    return (
      <AppLayout>
        <LoadingState message="Đang tải cấu hình chiến dịch..." />
      </AppLayout>
    );
  if (loadError)
    return (
      <AppLayout>
        <ErrorState message={loadError} onRetry={loadCampaign} />
      </AppLayout>
    );

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h1>
            {isEdit
              ? "Cấu hình chiến dịch tuyển thành viên"
              : "Tạo chiến dịch tuyển thành viên"}
          </h1>
          <p className="page-subtitle">
            Trạng thái hiện tại:{" "}
            <span className={`badge badge-${status.toLowerCase()}`}>
              {status}
            </span>
          </p>
        </div>
        <div className="page-actions">
          {isEdit && (
            <>
              {status === "OPEN" && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={submitting}
                  onClick={handleClose}
                >
                  Đóng chiến dịch
                </button>
              )}
              <Link
                to={`/exec/campaigns/${campaignId}/interviewers`}
                className="btn btn-outline"
              >
                Thiết lập phỏng vấn
              </Link>
              <Link to="/exec/applications" className="btn btn-outline">
                Duyệt hồ sơ
              </Link>
            </>
          )}
        </div>
      </div>

      {isReadOnly && (
        <div className="banner banner-warn" role="status">
          Chiến dịch đang ở trạng thái <strong>{status}</strong> nên chế độ
          chỉnh sửa đã được khóa (chỉ đọc).
        </div>
      )}

      {banner && (
        <div
          className={`banner ${banner.type === "error" ? "banner-error" : "banner-success"}`}
          role={banner.type === "error" ? "alert" : "status"}
        >
          {banner.text}
        </div>
      )}

      <form onSubmit={handleSaveDraft} noValidate>
        <section className="panel">
          <h2>01 · Thông tin chung và mốc thời gian</h2>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="camp-name">Tên chiến dịch *</label>
              <input
                id="camp-name"
                type="text"
                value={form.name}
                disabled={isReadOnly || submitting}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? "camp-name-err" : undefined
                }
                onChange={(e) => updateField("name", e.target.value)}
              />
              {fieldErrors.name && (
                <p id="camp-name-err" className="field-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="camp-club">Câu lạc bộ *</label>
              <input
                id="camp-club"
                type="text"
                value={form.clubName}
                disabled={isReadOnly || submitting}
                aria-invalid={Boolean(fieldErrors.clubName)}
                aria-describedby={
                  fieldErrors.clubName ? "camp-club-err" : undefined
                }
                onChange={(e) => updateField("clubName", e.target.value)}
              />
              {fieldErrors.clubName && (
                <p id="camp-club-err" className="field-error">
                  {fieldErrors.clubName}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="camp-start">Ngày mở đơn *</label>
              <input
                id="camp-start"
                type="date"
                value={form.applicationStartDate}
                disabled={isReadOnly || submitting}
                aria-invalid={Boolean(fieldErrors.applicationStartDate)}
                aria-describedby={
                  fieldErrors.applicationStartDate
                    ? "camp-start-err"
                    : undefined
                }
                onChange={(e) =>
                  updateField("applicationStartDate", e.target.value)
                }
              />
              {fieldErrors.applicationStartDate && (
                <p id="camp-start-err" className="field-error">
                  {fieldErrors.applicationStartDate}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="camp-end">Ngày đóng đơn *</label>
              <input
                id="camp-end"
                type="date"
                value={form.applicationEndDate}
                disabled={isReadOnly || submitting}
                aria-invalid={Boolean(fieldErrors.applicationEndDate)}
                aria-describedby={
                  fieldErrors.applicationEndDate ? "camp-end-err" : undefined
                }
                onChange={(e) =>
                  updateField("applicationEndDate", e.target.value)
                }
              />
              {fieldErrors.applicationEndDate && (
                <p id="camp-end-err" className="field-error">
                  {fieldErrors.applicationEndDate}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="camp-interview">Ngày phỏng vấn *</label>
              <input
                id="camp-interview"
                type="date"
                value={form.interviewDate}
                disabled={isReadOnly || submitting}
                aria-invalid={Boolean(fieldErrors.interviewDate)}
                aria-describedby={
                  fieldErrors.interviewDate ? "camp-interview-err" : undefined
                }
                onChange={(e) => updateField("interviewDate", e.target.value)}
              />
              {fieldErrors.interviewDate && (
                <p id="camp-interview-err" className="field-error">
                  {fieldErrors.interviewDate}
                </p>
              )}
            </div>
          </div>

          <div className="form-grid" style={{ marginTop: "var(--space-4)" }}>
            <div className="field">
              <label htmlFor="camp-desc">Mô tả chiến dịch</label>
              <textarea
                id="camp-desc"
                value={form.description}
                disabled={isReadOnly || submitting}
                onChange={(e) => updateField("description", e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="camp-inst">Hướng dẫn ứng tuyển</label>
              <textarea
                id="camp-inst"
                value={form.instructions}
                disabled={isReadOnly || submitting}
                onChange={(e) => updateField("instructions", e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="panel">
          <h2>02 · Các ban và vị trí tuyển dụng</h2>
          {fieldErrors.positions && (
            <p
              className="field-error"
              style={{ marginBottom: "var(--space-3)" }}
            >
              {fieldErrors.positions}
            </p>
          )}

          {positions.length === 0 ? (
            <EmptyState
              title="Chưa có vị trí tuyển dụng"
              message="Hãy thêm ít nhất một vị trí trước khi xuất bản chiến dịch."
            />
          ) : (
            <div className="positions-grid">
              {positions.map((pos, idx) => (
                <fieldset
                  className="position-card"
                  key={pos.id || `new-${idx}`}
                >
                  <legend>Vị trí #{idx + 1}</legend>

                  <div className="field">
                    <label htmlFor={`pos-dept-${idx}`}>Ban / Bộ phận *</label>
                    <input
                      id={`pos-dept-${idx}`}
                      type="text"
                      value={pos.department}
                      disabled={isReadOnly || submitting}
                      aria-invalid={Boolean(
                        fieldErrors[`positions[${idx}].department`],
                      )}
                      aria-describedby={
                        fieldErrors[`positions[${idx}].department`]
                          ? `pos-dept-err-${idx}`
                          : undefined
                      }
                      onChange={(e) =>
                        updatePosition(idx, "department", e.target.value)
                      }
                    />
                    {fieldErrors[`positions[${idx}].department`] && (
                      <p id={`pos-dept-err-${idx}`} className="field-error">
                        {fieldErrors[`positions[${idx}].department`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`pos-name-${idx}`}>Tên vị trí *</label>
                    <input
                      id={`pos-name-${idx}`}
                      type="text"
                      value={pos.name}
                      disabled={isReadOnly || submitting}
                      aria-invalid={Boolean(
                        fieldErrors[`positions[${idx}].name`],
                      )}
                      aria-describedby={
                        fieldErrors[`positions[${idx}].name`]
                          ? `pos-name-err-${idx}`
                          : undefined
                      }
                      onChange={(e) =>
                        updatePosition(idx, "name", e.target.value)
                      }
                    />
                    {fieldErrors[`positions[${idx}].name`] && (
                      <p id={`pos-name-err-${idx}`} className="field-error">
                        {fieldErrors[`positions[${idx}].name`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`pos-quota-${idx}`}>Chỉ tiêu *</label>
                    <input
                      id={`pos-quota-${idx}`}
                      type="number"
                      min="1"
                      max="100"
                      value={pos.quota}
                      disabled={isReadOnly || submitting}
                      aria-invalid={Boolean(
                        fieldErrors[`positions[${idx}].quota`],
                      )}
                      aria-describedby={
                        fieldErrors[`positions[${idx}].quota`]
                          ? `pos-quota-err-${idx}`
                          : undefined
                      }
                      onChange={(e) =>
                        updatePosition(idx, "quota", Number(e.target.value))
                      }
                    />
                    {fieldErrors[`positions[${idx}].quota`] && (
                      <p id={`pos-quota-err-${idx}`} className="field-error">
                        {fieldErrors[`positions[${idx}].quota`]}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`pos-desc-${idx}`}>Mô tả công việc</label>
                    <textarea
                      id={`pos-desc-${idx}`}
                      value={pos.description}
                      disabled={isReadOnly || submitting}
                      onChange={(e) =>
                        updatePosition(idx, "description", e.target.value)
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`pos-req-${idx}`}>Yêu cầu</label>
                    <textarea
                      id={`pos-req-${idx}`}
                      value={pos.requirements}
                      disabled={isReadOnly || submitting}
                      onChange={(e) =>
                        updatePosition(idx, "requirements", e.target.value)
                      }
                    />
                  </div>

                  {!isReadOnly && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={submitting}
                      onClick={() => removePositionRow(idx)}
                    >
                      Xóa vị trí này
                    </button>
                  )}
                </fieldset>
              ))}
            </div>
          )}

          {!isReadOnly && (
            <button
              type="button"
              className="btn btn-outline"
              disabled={submitting}
              onClick={addPositionRow}
            >
              + Thêm vị trí
            </button>
          )}
        </section>

        {isEdit && (
          <section className="panel">
            <h2>03 · Khung giờ phỏng vấn của CLB</h2>
            {slots.length === 0 ? (
              <>
                <EmptyState
                  title="Chưa có khung giờ phỏng vấn"
                  message="Thêm các khung giờ để ứng viên chọn khi nộp hồ sơ."
                />
                {isReadOnly && (
                  <div className="banner banner-warn" role="status">
                    Chỉ có thể thêm khung giờ khi chiến dịch ở trạng thái{" "}
                    <strong>DRAFT</strong> (bản nháp). Hãy chỉnh sửa chiến dịch
                    khi đang là bản nháp trước khi xuất bản.
                  </div>
                )}
              </>
            ) : (
              <div>
                {slots.map((slot) => (
                  <div className="slot-row" key={slot.id}>
                    <p style={{ margin: 0 }}>
                      <strong>{toDateInput(slot.startTime)}</strong> ·{" "}
                      {toTimeInput(slot.startTime)}–{toTimeInput(slot.endTime)}
                    </p>
                    <span className="field-hint">{slot.id}</span>
                    {!isReadOnly && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={submitting}
                        onClick={() => handleDeleteSlot(slot.id)}
                      >
                        Xóa khung giờ
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {isReadOnly && (
              <div
                className="banner banner-warn"
                role="status"
                style={{ marginTop: "var(--space-3)" }}
              >
                Chỉ có thể thêm khung giờ khi chiến dịch ở trạng thái{" "}
                <strong>DRAFT</strong> (bản nháp). Hãy chỉnh sửa chiến dịch khi
                đang là bản nháp trước khi xuất bản.
              </div>
            )}

            {!isReadOnly && (
              <div className="slot-row" style={{ marginTop: "var(--space-4)" }}>
                <div className="field">
                  <label htmlFor="new-slot-start">Giờ bắt đầu</label>
                  <input
                    id="new-slot-start"
                    type="time"
                    value={newSlot.start}
                    onChange={(e) =>
                      setNewSlot((p) => ({ ...p, start: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-slot-end">Giờ kết thúc</label>
                  <input
                    id="new-slot-end"
                    type="time"
                    value={newSlot.end}
                    onChange={(e) =>
                      setNewSlot((p) => ({ ...p, end: e.target.value }))
                    }
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={handleAddSlot}
                >
                  + Thêm khung giờ
                </button>
              </div>
            )}
          </section>
        )}

        <section className="panel">
          <h2>04 · Lưu nháp, Xem trước và Xuất bản</h2>
          <div className="page-actions">
            <button
              type="submit"
              className="btn btn-outline"
              disabled={isReadOnly || submitting}
            >
              Save as Draft
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setPreviewOpen((v) => !v)}
            >
              {previewOpen ? "Đóng xem trước" : "Preview Campaign"}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isReadOnly || submitting}
              onClick={handlePublish}
            >
              Publish Campaign
            </button>
          </div>
        </section>
      </form>

      {previewOpen && (
        <section className="panel" aria-label="Xem trước chiến dịch">
          <h2>Xem trước hiển thị cho ứng viên</h2>
          <h3>{form.name || "(Chưa nhập tên chiến dịch)"}</h3>
          <p className="page-subtitle">
            {form.clubName || "(Chưa nhập CLB)"} · Nhận đơn:{" "}
            {form.applicationStartDate || "—"} đến{" "}
            {form.applicationEndDate || "—"} · Phỏng vấn:{" "}
            {form.interviewDate || "—"}
          </p>
          <p>{form.description}</p>
          <p>
            <strong>Hướng dẫn:</strong> {form.instructions}
          </p>
          <ul>
            {positions.map((p, idx) => (
              <li key={p.id || idx}>
                <strong>
                  {p.department} — {p.name}
                </strong>{" "}
                (Chỉ tiêu: {p.quota}): {p.requirements}
              </li>
            ))}
          </ul>
        </section>
      )}
    </AppLayout>
  );
}
