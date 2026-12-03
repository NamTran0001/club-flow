import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { EmptyState, ErrorState, LoadingState } from '../components/DataStates.jsx';
import { AppLayout } from '../components/AppLayout.jsx';
import './exec.css';

function toTime(iso) {
  return iso ? String(iso).slice(11, 16) : '09:00';
}

export function ExecInterviewSetupPage() {
  const { campaignId } = useParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [campaign, setCampaign] = useState(null);
  const [interviewers, setInterviewers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [selectedRoomIds, setSelectedRoomIds] = useState([]);
  const [slotDuration, setSlotDuration] = useState(20);

  // State nháp theo từng interviewerId
  const [positionMap, setPositionMap] = useState({});
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [campRes, intRes, roomsRes] = await Promise.all([
        apiRequest(`/campaigns/${campaignId}`),
        apiRequest('/interviewers?page=1&limit=100'),
        apiRequest('/rooms'),
      ]);

      const camp = campRes.data;
      const intList = Array.isArray(intRes.data) ? intRes.data : [];
      const roomList = Array.isArray(roomsRes.data) ? roomsRes.data : [];

      const availEntries = await Promise.all(
        intList.map(async (person) => {
          const res = await apiRequest(
            `/interviewers/${person.id}/availability?campaignId=${campaignId}`
          );
          const list = Array.isArray(res.data) ? res.data : [];
          return [
            person.id,
            list.map((s) => ({
              start: toTime(s.startTime),
              end: toTime(s.endTime),
            })),
          ];
        })
      );

      const posInit = {};
      for (const person of intList) {
        const match = (person.assignments || []).find((a) => a.campaignId === campaignId);
        posInit[person.id] = match ? [...match.positionIds] : [];
      }

      setCampaign(camp);
      setInterviewers(intList);
      setRooms(roomList);
      setSelectedRoomIds(roomList.map((r) => r.id));
      setPositionMap(posInit);
      setAvailabilityMap(Object.fromEntries(availEntries));
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu thiết lập phỏng vấn.');
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isLocked = campaign?.status === 'CONFIRMED' || campaign?.status === 'COMPLETED';

  function togglePosition(interviewerId, positionId) {
    setPositionMap((prev) => {
      const current = prev[interviewerId] || [];
      const next = current.includes(positionId)
        ? current.filter((id) => id !== positionId)
        : [...current, positionId];
      return { ...prev, [interviewerId]: next };
    });
  }

  function addAvailabilityRow(interviewerId) {
    setAvailabilityMap((prev) => ({
      ...prev,
      [interviewerId]: [...(prev[interviewerId] || []), { start: '09:00', end: '10:00' }],
    }));
  }

  function updateAvailabilityRow(interviewerId, idx, field, value) {
    setAvailabilityMap((prev) => ({
      ...prev,
      [interviewerId]: (prev[interviewerId] || []).map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      ),
    }));
  }

  function removeAvailabilityRow(interviewerId, idx) {
    setAvailabilityMap((prev) => ({
      ...prev,
      [interviewerId]: (prev[interviewerId] || []).filter((_, i) => i !== idx),
    }));
  }

  async function saveInterviewer(person) {
    setBanner(null);
    const slots = availabilityMap[person.id] || [];
    for (const s of slots) {
      if (!s.start || !s.end || s.end <= s.start) {
        setBanner({
          type: 'error',
          text: `Khung giờ của ${person.fullName} không hợp lệ (giờ kết thúc phải sau giờ bắt đầu).`,
        });
        return;
      }
    }

    setSavingId(person.id);
    try {
      await apiRequest(`/interviewers/${person.id}/positions`, {
        method: 'PUT',
        body: {
          campaignId,
          positionIds: positionMap[person.id] || [],
        },
      });

      await apiRequest(`/interviewers/${person.id}/availability`, {
        method: 'PUT',
        body: {
          campaignId,
          slots: slots.map((s) => ({
            startTime: `${campaign.interviewDate}T${s.start}:00+07:00`,
            endTime: `${campaign.interviewDate}T${s.end}:00+07:00`,
          })),
        },
      });

      setBanner({
        type: 'success',
        text: `Đã lưu phân công và lịch rảnh cho ${person.fullName}.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Không thể lưu thiết lập người phỏng vấn.' });
    } finally {
      setSavingId(null);
    }
  }

  function toggleRoom(roomId) {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId]
    );
  }

  if (loading) return <AppLayout><LoadingState message="Đang tải danh sách người phỏng vấn và phòng..." /></AppLayout>;
  if (loadError) return <AppLayout><ErrorState message={loadError} onRetry={loadData} /></AppLayout>;

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h1>Thiết lập phỏng vấn</h1>
          <p className="page-subtitle">
            {campaign?.name} · Ngày phỏng vấn: <strong>{campaign?.interviewDate}</strong>
          </p>
        </div>
        <div className="page-actions">
          <Link to={`/exec/campaigns/${campaignId}/edit`} className="btn btn-outline">
            Quay lại chiến dịch
          </Link>
          <Link to="/exec/applications" className="btn btn-primary">
            Duyệt hồ sơ
          </Link>
        </div>
      </div>

      {isLocked && (
        <div className="banner banner-warn" role="status">
          Lịch phỏng vấn đã được xác nhận ({campaign.status}). Không thể thay đổi phân công hay lịch rảnh.
        </div>
      )}

      {banner && (
        <div
          className={`banner ${banner.type === 'error' ? 'banner-error' : 'banner-success'}`}
          role={banner.type === 'error' ? 'alert' : 'status'}
        >
          {banner.text}
        </div>
      )}

      <section className="panel">
        <h2>01 · Thời lượng phỏng vấn và chọn phòng</h2>
        <div className="form-grid form-grid-2">
          <div className="field">
            <label htmlFor="slot-duration">Thời lượng mỗi lượt phỏng vấn (áp dụng toàn chiến dịch)</label>
            <select
              id="slot-duration"
              value={slotDuration}
              disabled={isLocked}
              onChange={(e) => setSlotDuration(Number(e.target.value))}
            >
              <option value={15}>15 phút</option>
              <option value={20}>20 phút</option>
              <option value={30}>30 phút</option>
            </select>
          </div>

          <div className="field">
            <span style={{ fontWeight: 600, fontSize: '0.9375rem' }}>
              Danh sách phòng hiện có ({selectedRoomIds.length}/{rooms.length} phòng được chọn)
            </span>
            {rooms.length === 0 ? (
              <EmptyState title="Không có phòng" message="Chưa có phòng phỏng vấn nào trong hệ thống." />
            ) : (
              <div className="checkbox-list">
                {rooms.map((room) => (
                  <label className="checkbox-item" key={room.id}>
                    <input
                      type="checkbox"
                      checked={selectedRoomIds.includes(room.id)}
                      disabled={isLocked}
                      onChange={() => toggleRoom(room.id)}
                    />
                    <span>
                      {room.name} ({room.location})
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>02 · Phân công người phỏng vấn và khung giờ rảnh</h2>
        {interviewers.length === 0 ? (
          <EmptyState
            title="Chưa có người phỏng vấn"
            message="Danh sách người phỏng vấn từ API hiện đang trống."
          />
        ) : (
          interviewers.map((person) => {
            const assigned = positionMap[person.id] || [];
            const availRows = availabilityMap[person.id] || [];
            const isSaving = savingId === person.id;

            return (
              <article
                key={person.id}
                className="panel"
                style={{ marginBottom: 'var(--space-4)' }}
              >
                <h3>
                  {person.fullName} · <span className="field-hint">{person.email}</span>
                </h3>

                <div className="field" style={{ marginBottom: 'var(--space-4)' }}>
                  <span style={{ fontWeight: 600 }}>Vị trí phụ trách</span>
                  <div className="checkbox-list">
                    {(campaign?.positions || []).map((pos) => (
                      <label className="checkbox-item" key={pos.id}>
                        <input
                          type="checkbox"
                          checked={assigned.includes(pos.id)}
                          disabled={isLocked || isSaving}
                          onChange={() => togglePosition(person.id, pos.id)}
                        />
                        <span>
                          {pos.department} — {pos.name}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="field" style={{ marginBottom: 'var(--space-4)' }}>
                  <span style={{ fontWeight: 600 }}>
                    Khung giờ rảnh ngày {campaign?.interviewDate}
                  </span>
                  {availRows.length === 0 ? (
                    <p className="field-hint">Chưa có khung giờ rảnh.</p>
                  ) : (
                    availRows.map((slot, idx) => (
                      <div className="slot-row" key={`${person.id}-${idx}`}>
                        <div className="field">
                          <label htmlFor={`avail-start-${person.id}-${idx}`}>Từ giờ</label>
                          <input
                            id={`avail-start-${person.id}-${idx}`}
                            type="time"
                            value={slot.start}
                            disabled={isLocked || isSaving}
                            onChange={(e) =>
                              updateAvailabilityRow(person.id, idx, 'start', e.target.value)
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`avail-end-${person.id}-${idx}`}>Đến giờ</label>
                          <input
                            id={`avail-end-${person.id}-${idx}`}
                            type="time"
                            value={slot.end}
                            disabled={isLocked || isSaving}
                            onChange={(e) =>
                              updateAvailabilityRow(person.id, idx, 'end', e.target.value)
                            }
                          />
                        </div>
                        {!isLocked && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={isSaving}
                            onClick={() => removeAvailabilityRow(person.id, idx)}
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {!isLocked && (
                  <div className="page-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={isSaving}
                      onClick={() => addAvailabilityRow(person.id)}
                    >
                      + Thêm khung giờ rảnh
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isSaving}
                      onClick={() => saveInterviewer(person)}
                    >
                      {isSaving ? 'Đang lưu...' : 'Lưu thiết lập'}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </AppLayout>
  );
}