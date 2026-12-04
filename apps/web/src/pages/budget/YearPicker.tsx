// Chon nam hoc cho cac man Doan - Hoi phi: mac dinh la nam hoc dang chay (hom nay nam trong khoang), neu khong co thi nam moi nhat.
import { useEffect, useState } from 'react';
import { AcademicYear, api } from '../../api';

export function useYears() {
  const [years, setYears] = useState<AcademicYear[] | null>(null);
  const [yearId, setYearId] = useState('');
  useEffect(() => {
    api<AcademicYear[]>('GET', '/admin/academic-years')
      .then((ys) => {
        setYears(ys);
        const today = new Date().toISOString().slice(0, 10);
        setYearId((ys.find((y) => y.startDate <= today && today <= y.endDate) ?? ys[0])?.id ?? '');
      })
      .catch(() => setYears([]));
  }, []);
  return { years, yearId, setYearId };
}

export function YearSelect({ years, value, onChange }: { years: AcademicYear[]; value: string; onChange: (id: string) => void }) {
  return (
    <label>Năm học{' '}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {years.map((y) => <option key={y.id} value={y.id}>{y.name}{y.locked ? ' (đã khóa sổ)' : ''}</option>)}
      </select>
    </label>
  );
}

export const NO_YEAR = <div className="notice">Chưa có năm học nào. Đoàn trường tạo năm học ở mục “Năm học và lĩnh vực” trước.</div>;
