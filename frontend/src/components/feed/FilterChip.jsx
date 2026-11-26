// Pill toggle for the Feed filters and the phone inbox tabs.
const FilterChip = ({ value, label, dot, active, onSelect }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={() => onSelect(value)}
    className={`min-h-[40px] inline-flex items-center gap-2 px-4 rounded-full text-[15px] font-semibold whitespace-nowrap transition-colors ${
      active ? "bg-ink text-sand" : "bg-white text-ink border border-ink-15 hover:bg-paper"
    }`}
  >
    {dot && <span className="w-2 h-2 rounded-full" style={{ background: dot }} aria-hidden="true" />}
    {label}
  </button>
);

export default FilterChip;
