import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { AppLayout } from "../components/AppLayout.jsx";
import { TaskState } from "../components/TaskState.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { apiRequest } from "../api/client.js";
import {
  getSchedule,
  getRooms,
  generateSchedule,
  editEntry,
  resolveEntry,
  assignEntry,
  saveSchedule,
  confirmCampaign,
  completeEntry,
} from "../api/schedules.js";

const localTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "Chưa xếp";
const toIso = (date, time) => (time ? `${date}T${time}:00+07:00` : null);
// TIMESTAMPTZ arrives as UTC; the edit form uses Vietnam wall-clock time.
const timePart = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";
const label = {
  PROPOSED: "Đề xuất",
  CONFLICT: "Xung đột",
  UNASSIGNED: "Chưa xếp",
  CONFIRMED: "Đã xác nhận",
  COMPLETED: "Đã hoàn thành",
};

export function ExecutiveSchedulePage() {
  const { campaignId } = useParams();
  const [schedule, setSchedule] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    date: "2026-11-05",
    startTime: "09:00",
    endTime: "12:00",
    slotDuration: 20,
  });
  usePageTitle("Lịch phỏng vấn");

  const reload = useCallback(async () => {
    setState("loading");
    setError("");
    try {
      const [response, roomResponse] = await Promise.all([
        getSchedule(campaignId),
        getRooms(),
      ]);
      setSchedule(response.data);
      setRooms(roomResponse.data || []);
      setState("ready");
      setForm({
        date: response.data.date,
        startTime: response.data.startTime,
        endTime: response.data.endTime,
        slotDuration: response.data.slotDuration,
      });
    } catch (err) {
      if (err.code === "SCHEDULE_NOT_FOUND") {
        setState("empty");
        // The generate form needs this campaign's interview date, not a
        // hardcoded seed date.
        try {
          const campaign = await apiRequest(
            `/campaigns/${encodeURIComponent(campaignId)}`,
          );
          if (campaign.data?.interviewDate) {
            setForm((current) => ({
              ...current,
              date: campaign.data.interviewDate,
            }));
          }
        } catch {}
      } else {
        setState("error");
        setError(err.message);
      }
    }
  }, [campaignId]);
  useEffect(() => {
    reload();
  }, [reload]);
  async function act(action, success) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      await reload();
    } catch (err) {
      setError(
        err.details
          ? `${err.message} ${JSON.stringify(err.details)}`
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const updateForm = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <AppLayout>
      <section className="page-heading">
        <p className="eyebrow">Lịch phỏng vấn · {campaignId}</p>
        <h1>Lịch phỏng vấn</h1>
        <p>Kiểm tra xung đột và các hồ sơ chưa xếp trước khi xác nhận.</p>
      </section>
      {error && state !== "error" && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="alert" role="status">
          {notice}
        </p>
      )}
      {state === "loading" && (
        <TaskState
          title="Đang tải lịch"
          message="Đang lấy dữ liệu phỏng vấn…"
        />
      )}
      {state === "error" && (
        <TaskState
          title="Không thể tải lịch"
          message={error}
          retry={reload}
          role="alert"
        />
      )}
      {state === "empty" && (
        <TaskState
          title="Chưa có lịch"
          message="Chọn thông số rồi tạo lịch nháp cho chiến dịch này."
        />
      )}
      {(state === "ready" || state === "empty") && (
        <>
          {schedule?.status !== "CONFIRMED" && (
            <section
              className="panel tv3-section"
              aria-labelledby="generate-title"
            >
              <h2 id="generate-title">Tạo lịch nháp</h2>
              <div className="tv3-grid">
                <label htmlFor="schedule-date">Ngày phỏng vấn</label>
                <input
                  id="schedule-date"
                  type="date"
                  value={form.date}
                  onChange={updateForm("date")}
                />
                <label htmlFor="schedule-start">Bắt đầu</label>
                <input
                  id="schedule-start"
                  type="time"
                  value={form.startTime}
                  onChange={updateForm("startTime")}
                />
                <label htmlFor="schedule-end">Kết thúc</label>
                <input
                  id="schedule-end"
                  type="time"
                  value={form.endTime}
                  onChange={updateForm("endTime")}
                />
                <label htmlFor="schedule-duration">Phút mỗi buổi</label>
                <select
                  id="schedule-duration"
                  value={form.slotDuration}
                  onChange={updateForm("slotDuration")}
                >
                  <option value="15">15</option>
                  <option value="20">20</option>
                  <option value="30">30</option>
                </select>
              </div>
              <p className="muted">
                Tạo lại lịch sẽ thay các xếp lịch nháp hiện có.
              </p>
              <button
                className="btn btn-secondary"
                type="button"
                disabled={busy}
                onClick={() =>
                  act(
                    () =>
                      generateSchedule(campaignId, {
                        ...form,
                        slotDuration: Number(form.slotDuration),
                      }),
                    "Đã tạo lịch nháp.",
                  )
                }
              >
                Tạo lịch nháp
              </button>
            </section>
          )}
          {schedule && (
            <>
              <section className="panel tv3-section">
                <h2>Tổng quan</h2>
                <p>
                  Trạng thái: {schedule.status} · Tổng {schedule.summary.total}{" "}
                  · Đề xuất {schedule.summary.proposed} · Xung đột{" "}
                  {schedule.summary.conflict} · Chưa xếp{" "}
                  {schedule.summary.unassigned}
                </p>
                <div className="tv3-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={reload}
                    disabled={busy}
                  >
                    Làm mới
                  </button>
                  {schedule.status !== "CONFIRMED" && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          act(
                            () => saveSchedule(campaignId),
                            "Đã lưu lịch nháp.",
                          )
                        }
                      >
                        Lưu nháp
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          busy ||
                          schedule.summary.conflict > 0 ||
                          schedule.summary.unassigned > 0
                        }
                        onClick={() =>
                          act(
                            () => confirmCampaign(campaignId),
                            "Đã xác nhận lịch.",
                          )
                        }
                      >
                        Xác nhận lịch
                      </button>
                    </>
                  )}
                </div>
              </section>
              <section aria-labelledby="entries-title" className="tv3-section">
                <h2 id="entries-title">Các buổi phỏng vấn</h2>
                <div
                  className="table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng các buổi phỏng vấn"
                >
                  <div className="tv3-list">
                    {schedule.entries.map((entry) => (
                      <ScheduleEntry
                        key={entry.id}
                        entry={entry}
                        schedule={schedule}
                        rooms={rooms}
                        busy={busy}
                        act={act}
                      />
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </AppLayout>
  );
}

function ScheduleEntry({ entry, schedule, rooms, busy, act }) {
  const { campaignId, date, slotDuration } = schedule;
  const [start, setStart] = useState(timePart(entry.startTime));
  const [interviewerId, setInterviewerId] = useState(
    entry.interviewer?.id || "",
  );
  const [roomId, setRoomId] = useState(entry.room?.id || "");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setStart(timePart(entry.startTime));
    setInterviewerId(entry.interviewer?.id || "");
    setRoomId(entry.room?.id || "");
  }, [entry]);
  const canEdit = schedule.status !== "CONFIRMED";
  const end = start
    ? new Date(
        new Date(toIso(date, start)).getTime() + Number(slotDuration) * 60000,
      ).toISOString()
    : "";
  const endTime = end
    ? new Date(end).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const body = {
    startTime: toIso(date, start),
    endTime: toIso(date, endTime),
    interviewerId,
    roomId,
  };
  return (
    <article className="panel tv3-entry">
      <h3>
        {entry.applicationCode} · {entry.applicantName}
      </h3>
      <p>
        {entry.positionName} ·{" "}
        <strong>{label[entry.status] || entry.status}</strong>
      </p>
      <p>
        {localTime(entry.startTime)} · {entry.room?.name || "Chưa có phòng"} ·{" "}
        {entry.interviewer?.fullName || "Chưa có người phỏng vấn"}
      </p>
      {entry.conflictReason && (
        <p className="alert alert-error">
          {entry.conflictReason} ({entry.conflictWith.join(", ")})
        </p>
      )}
      {entry.reason && <p className="muted">{entry.reason}</p>}
      {canEdit && (
        <div className="tv3-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => setOpen(!open)}
          >
            {open ? "Đóng" : "Chỉnh lịch"}
          </button>
          {entry.status === "CONFLICT" && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() =>
                act(
                  () => resolveEntry(campaignId, entry.id),
                  "Đã thử giải quyết xung đột.",
                )
              }
            >
              Tự tìm giờ khác
            </button>
          )}
        </div>
      )}
      {entry.status === "CONFIRMED" && (
        <div className="tv3-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              act(
                () => completeEntry(campaignId, entry.id),
                "Đã đánh dấu buổi phỏng vấn hoàn thành.",
              )
            }
          >
            Hoàn thành buổi phỏng vấn
          </button>
        </div>
      )}
      {open && canEdit && (
        <div className="tv3-grid tv3-edit">
          <label htmlFor={`entry-${entry.id}-start`}>Giờ bắt đầu</label>
          <input
            id={`entry-${entry.id}-start`}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <label htmlFor={`entry-${entry.id}-interviewer`}>
            ID interviewer
          </label>
          <input
            id={`entry-${entry.id}-interviewer`}
            value={interviewerId}
            onChange={(e) => setInterviewerId(e.target.value)}
            placeholder="u-int-tech"
          />
          <label htmlFor={`entry-${entry.id}-room`}>Phòng</label>
          <select
            id={`entry-${entry.id}-room`}
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          >
            <option value="">Chọn phòng</option>
            {rooms.map((room) => (
              <option value={room.id} key={room.id}>
                {room.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !start || !interviewerId || !roomId}
            onClick={() =>
              act(
                () =>
                  entry.status === "UNASSIGNED"
                    ? assignEntry(campaignId, {
                        applicationId: entry.applicationId,
                        ...body,
                      })
                    : editEntry(campaignId, entry.id, body),
                "Đã cập nhật lịch.",
              )
            }
          >
            Lưu buổi phỏng vấn
          </button>
        </div>
      )}
    </article>
  );
}
