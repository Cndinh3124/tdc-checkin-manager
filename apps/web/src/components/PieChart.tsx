// Bieu do tron (vong) bang SVG, khong them thu vien: ty le da chi / tong du tru. Vuot 100% thi vong do kin.
interface Props {
  ratio: number | null; // spent / total; null = chua co du tru
  label: string;        // mo ta cho trinh doc man hinh
}

const R = 70;
const C = 2 * Math.PI * R;

export function PieChart({ ratio, label }: Props) {
  const over = ratio !== null && ratio > 1;
  const used = ratio === null ? 0 : Math.min(ratio, 1);
  const text = ratio === null ? '—' : `${Math.round(ratio * 1000) / 10}%`;
  return (
    <svg viewBox="0 0 180 180" width="100%" style={{ maxWidth: 240, display: 'block', margin: '0 auto' }} role="img" aria-label={label}>
      <circle cx="90" cy="90" r={R} fill="none" stroke="var(--draft-bg)" strokeWidth="26" />
      {used > 0 && (
        <circle cx="90" cy="90" r={R} fill="none" stroke={over ? '#d96666' : 'var(--primary)'} strokeWidth="26"
          strokeDasharray={`${used * C} ${C}`} transform="rotate(-90 90 90)" />
      )}
      <text x="90" y="88" textAnchor="middle" fontSize="28" fontWeight="700" fill="var(--navy)">{text}</text>
      <text x="90" y="110" textAnchor="middle" fontSize="12" fill="var(--faint)">{over ? 'vượt dự trù' : 'đã chi'}</text>
    </svg>
  );
}
