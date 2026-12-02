export function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div class="bar">
      <span class="bar-label">{label}</span>
      <span class="bar-track">
        <span class="bar-fill" style={{ width: `${v * 100}%`, background: color }} />
      </span>
      <span class="bar-num">{Math.round(v * 100)}</span>
    </div>
  );
}

export const moodColor = (m: number) => (m > 0.65 ? '#5bb36a' : m > 0.35 ? '#e0b240' : '#d0644a');
