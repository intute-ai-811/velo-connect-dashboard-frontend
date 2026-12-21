export default function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={value === id}
          className={`tab ${value === id ? 'active' : ''}`} onClick={() => onChange(id)}>
          {Icon && <Icon size={15} />}{label}
        </button>
      ))}
    </div>
  );
}
