'use client';

interface Props {
  categories: string[];
  activeCategory: string | null;
  onSelect: (cat: string | null) => void;
  disabled?: boolean;
}

export function CategorySidebar({ categories, activeCategory, onSelect, disabled }: Props) {
  const base = 'w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors';
  const active = 'bg-blue-600 text-white shadow-sm';
  const idle = 'text-gray-600 hover:bg-gray-100 hover:text-gray-900';
  const disabledCls = 'opacity-40 pointer-events-none';

  return (
    <div className={`flex w-40 flex-shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-gray-200 bg-white p-2 ${disabled ? disabledCls : ''}`}>
      <button
        onClick={() => onSelect(null)}
        className={`${base} ${activeCategory === null ? active : idle}`}
      >
        All
      </button>
      {categories.map((cat) => (
        <button
          key={cat}
          onClick={() => onSelect(activeCategory === cat ? null : cat)}
          className={`${base} ${activeCategory === cat ? active : idle}`}
        >
          {cat}
        </button>
      ))}
    </div>
  );
}
