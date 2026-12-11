import { SHIFTS } from '@/utils/helpers';

export const Field = ({ label, children, className = '' }) => (
  <label className={`block ${className}`}>
    <span className="label">{label}</span>
    {children}
  </label>
);

export const ClassSelect = ({ value, onChange }) => (
  <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>শ্রেণি {n}</option>)}
  </select>
);

export const ShiftSelect = ({ value, onChange }) => (
  <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
    {Object.entries(SHIFTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
  </select>
);

export const Spinner = ({ text = 'লোড হচ্ছে...' }) => (
  <div className="py-10 text-center text-sm text-slate-500">{text}</div>
);

export const StatCard = ({ icon: Icon, label, value, tone = 'brand' }) => (
  <div className="card flex items-center gap-3">
    <div className={`rounded-lg p-2 ${tone === 'red' ? 'bg-red-50 text-red-600' : tone === 'green' ? 'bg-green-50 text-green-600' : 'bg-brand-50 text-brand-600'}`}>
      <Icon className="h-5 w-5" />
    </div>
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  </div>
);

export const Msg = ({ msg }) =>
  msg ? (
    <p className={`rounded-lg px-3 py-2 text-sm ${msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{msg.text}</p>
  ) : null;
