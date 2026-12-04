// Chon nguoi ky tren phieu de nghi chi: lay tu danh muc hoac go tay, them / bo tuy y (toi da MAX_SIGNERS).
// Cot "Nguoi de nghi" luon co san o cuoi phieu nen khong nam trong danh sach nay.
import { useEffect, useState } from 'react';
import { api, Signer, SignerRow } from '../../api';

export const MAX_SIGNERS = 5;

// danh muc nguoi ky (chi Doan truong goi duoc); null = dang tai hoac khong tai duoc
export function useSignerCatalog(): { catalog: SignerRow[] | null; failed: boolean } {
  const [catalog, setCatalog] = useState<SignerRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<{ items: SignerRow[] }>('GET', '/admin/budget/signers').then((r) => setCatalog(r.items)).catch(() => setFailed(true));
  }, []);
  return { catalog, failed };
}

const same = (a: Signer, b: Signer) => a.title === b.title && a.name === b.name;

export function SignerPicker({ value, onChange, catalog }: { value: Signer[]; onChange: (v: Signer[]) => void; catalog: SignerRow[] }) {
  const set = (i: number, patch: Partial<Signer>) => onChange(value.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const available = catalog.filter((c) => !value.some((v) => same(v, c)));
  const full = value.length >= MAX_SIGNERS;

  return (
    <fieldset className="signers">
      <legend>Người ký trên phiếu</legend>
      <p className="sub">Mỗi người một cột, theo thứ tự từ trái sang phải. Cột “Người đề nghị” luôn nằm cuối phiếu. Chức danh có thể viết 2 dòng.</p>
      {value.map((s, i) => (
        <div className="row signer-row" key={i} style={{ alignItems: 'flex-start' }}>
          <label className="field" style={{ flex: 1 }}>
            <span>Chức danh {i + 1}</span>
            <textarea rows={2} required minLength={2} maxLength={150} value={s.title} onChange={(e) => set(i, { title: e.target.value })} />
          </label>
          <label className="field" style={{ flex: 1 }}>
            <span>Họ tên {i + 1}</span>
            <input required minLength={2} maxLength={100} value={s.name} onChange={(e) => set(i, { name: e.target.value })} />
          </label>
          <button type="button" className="link danger" aria-label={`Bỏ người ký ${i + 1}`} disabled={value.length <= 1} onClick={() => onChange(value.filter((_, j) => j !== i))}>Bỏ</button>
        </div>
      ))}
      <div className="row">
        {available.length > 0 && (
          <select aria-label="Thêm từ danh sách người ký" disabled={full} value="" onChange={(e) => {
            const c = catalog.find((x) => x.id === e.target.value);
            if (c) onChange([...value, { title: c.title, name: c.name }]);
          }}>
            <option value="">+ Thêm từ danh sách…</option>
            {available.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.title.replace(/\n/g, ' ')})</option>)}
          </select>
        )}
        <button type="button" className="btn" disabled={full} onClick={() => onChange([...value, { title: '', name: '' }])}>+ Thêm người khác</button>
        {full && <small className="hint">Tối đa {MAX_SIGNERS} người ký.</small>}
      </div>
    </fieldset>
  );
}
