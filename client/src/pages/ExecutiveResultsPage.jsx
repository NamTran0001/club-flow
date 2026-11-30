import { useEffect, useState } from 'react';
import { AppLayout } from '../components/AppLayout.jsx';
import { TaskState } from '../components/TaskState.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { getApplicationsPage, getResult, putResult, publishResult } from '../api/results.js';

export function ExecutiveResultsPage() {
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  usePageTitle('Kết quả tuyển thành viên');
  useEffect(() => {
    let active = true; setState('loading');
    (async () => {
      try {
        const first = await getApplicationsPage(1);
        const applications = [...(first.data || [])];
        for (let page = 2; page <= (first.pagination?.totalPages || 1); page++) {
          const next = await getApplicationsPage(page); applications.push(...(next.data || []));
        }
        const eligible = applications.filter((application) => application.status === 'SHORTLISTED');
        const rows = await Promise.all(eligible.map(async (application) => {
          try { return { application, result: (await getResult(application.id)).data }; }
          catch (err) { return { application, error: err.message }; }
        }));
        if (active) { setItems(rows); setState('ready'); }
      } catch (err) { if (active) { setError(err.message); setState('error'); } }
    })();
    return () => { active = false; };
  }, [refresh]);
  return <AppLayout><section className="page-heading"><p className="eyebrow">Ban tổ chức</p><h1>Kết quả tuyển thành viên</h1><p>Mỗi hồ sơ có quyết định riêng. Chỉ công bố sau khi buổi phỏng vấn hoàn thành và có đánh giá.</p></section>
    {state === 'loading' && <TaskState title="Đang tải kết quả" message="Đang lấy hồ sơ và quyết định…" />}
    {state === 'error' && <TaskState title="Không thể tải kết quả" message={error} retry={() => setRefresh((x) => x + 1)} role="alert" />}
    {state === 'ready' && <><button className="btn btn-secondary tv3-section" type="button" onClick={() => setRefresh((x) => x + 1)}>Làm mới</button>{items.length ? <div className="tv3-list">{items.map((row) => <ResultCard key={row.application.id} row={row} />)}</div> : <TaskState title="Chưa có hồ sơ shortlist" message="Hồ sơ đạt vòng CV sẽ xuất hiện ở đây." />}</>}
  </AppLayout>;
}

function ResultCard({ row }) {
  const { application } = row;
  const [result, setResult] = useState(row.result);
  const [decision, setDecision] = useState(row.result?.status === 'FAIL' ? 'FAIL' : 'PASS');
  const [error, setError] = useState(row.error || '');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function act(action, success) {
    setBusy(true); setError(''); setNotice('');
    try { const response = await action(); setResult(response.data); setNotice(success); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <article className="panel tv3-entry"><h2>{application.fullName} · {application.positionName}</h2><p>Mã hồ sơ: {application.applicationCode || application.id} · Trạng thái CV: {application.status}</p>
    <p>Quyết định: <strong>{result?.status || 'Chưa tải được'}</strong> · {result?.published ? 'Đã công bố' : 'Chưa công bố'}</p>
    {error && <p className="alert alert-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!result?.published && <div className="tv3-actions"><label htmlFor={`result-${application.id}-decision`}>Quyết định</label><select id={`result-${application.id}-decision`} value={decision} onChange={(e) => setDecision(e.target.value)}><option value="PASS">Pass</option><option value="FAIL">Fail</option></select><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => act(() => putResult(application.id, decision), 'Đã ghi kết quả; ứng viên chưa thấy quyết định này.')}>Lưu kết quả</button><button className="btn btn-primary" type="button" disabled={busy || !result || result.status === 'PENDING'} onClick={() => act(() => publishResult(application.id), 'Đã công bố và gửi thông báo.')}>Công bố</button></div>}
  </article>;
}
