import { useMemo, useState, type ReactNode } from 'react';
import { ALL_POSITIONS, type Line } from '../../game/positions';
import type { Player } from '../../game/types';
import { useIsDesktop } from '../useIsDesktop';
import { activeFilterCount, EMPTY_FILTERS, inRange, matchesName, matchesPosition, type RangeInput, type TableFilterState } from './filters';

export interface Column {
  id: string;
  label: string;
  /** Longer explanation, shown on hover. */
  title?: string;
  /** Sort key. Leave out for columns that can't be sorted. */
  sort?: (p: Player) => number | string;
  render: (p: Player) => ReactNode;
  align?: 'left' | 'right' | 'center';
  /** Extra class on the header and cells, e.g. "wrap" for long text. */
  className?: string;
}

export interface RangeFilter {
  id: string;
  label: string;
  get: (p: Player) => number;
  /** Money: the inputs accept "50k" or "1.5m". */
  money?: boolean;
  hint?: string;
}

export interface SortState {
  id: string;
  desc: boolean;
}

interface Stored {
  filters: TableFilterState;
  sort: SortState;
  open: boolean | null;
}

// Filters and sort survive switching tabs, but not reloading the game.
const memory = new Map<string, Stored>();

/** Filter state for a table, kept between visits to the screen. Use it to set filters from outside the table. */
export function useTableFilters(key: string): [TableFilterState, (f: TableFilterState) => void] {
  const [, force] = useState(0);
  const stored = memory.get(key);
  const filters = stored?.filters ?? EMPTY_FILTERS;
  const set = (f: TableFilterState) => {
    const cur = memory.get(key);
    memory.set(key, { sort: cur?.sort ?? { id: '', desc: false }, open: cur?.open ?? null, filters: f });
    force((n) => n + 1);
  };
  return [filters, set];
}

const LINE_OPTIONS: { id: `line:${Line}`; label: string }[] = [
  { id: 'line:GK', label: 'Goalkeepers' },
  { id: 'line:DEF', label: 'Any defender' },
  { id: 'line:MID', label: 'Any midfielder' },
  { id: 'line:ATT', label: 'Any attacker' },
];

export function PlayerTable({
  id,
  players,
  columns,
  defaultSort,
  onRowClick,
  rowClass,
  nameFilter = true,
  positionFilter = true,
  ranges = [],
  extraFilters,
  extraActive = 0,
  filterState,
  empty,
  pageSize = 100,
}: {
  /** Remembers filters and sort under this key. */
  id: string;
  players: Player[];
  columns: Column[];
  defaultSort: SortState;
  onRowClick?: (p: Player) => void;
  rowClass?: (p: Player) => string;
  nameFilter?: boolean;
  positionFilter?: boolean;
  ranges?: RangeFilter[];
  /** More controls for the filter panel, such as region. */
  extraFilters?: ReactNode;
  /** How many of the extra filters are on, for the count on the button. */
  extraActive?: number;
  /** Pass useTableFilters(id) to set filters from outside. */
  filterState?: [TableFilterState, (f: TableFilterState) => void];
  empty?: ReactNode;
  pageSize?: number;
}) {
  const desktop = useIsDesktop();
  const own = useTableFilters(id);
  const [filters, setFilters] = filterState ?? own;
  const [, force] = useState(0);
  const [limit, setLimit] = useState(pageSize);
  const stored = memory.get(id);
  const sort = stored?.sort.id ? stored.sort : defaultSort;
  const open = stored?.open ?? desktop;
  const save = (patch: Partial<Stored>) => {
    const cur = memory.get(id) ?? { filters, sort, open: stored?.open ?? null };
    memory.set(id, { ...cur, ...patch });
    force((n) => n + 1);
  };

  const filterable = nameFilter || positionFilter || ranges.length > 0 || !!extraFilters;
  const active = activeFilterCount(filters) + extraActive;

  const rows = useMemo(() => {
    const out = players.filter(
      (p) =>
        matchesName(`${p.firstName} ${p.lastName}`, filters.name) &&
        matchesPosition(p.positions, filters.position) &&
        ranges.every((r) => inRange(r.get(p), filters.ranges[r.id])),
    );
    const col = columns.find((c) => c.id === sort.id) ?? columns.find((c) => c.id === defaultSort.id);
    if (col?.sort) {
      const key = col.sort;
      const dir = sort.desc ? -1 : 1;
      const keyed = out.map((p) => ({ p, k: key(p) }));
      keyed.sort((a, b) => {
        const c = typeof a.k === 'string' || typeof b.k === 'string' ? String(a.k).localeCompare(String(b.k)) : a.k - b.k;
        return c * dir;
      });
      return keyed.map((x) => x.p);
    }
    return out;
    // ranges and columns are rebuilt each render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, filters, sort.id, sort.desc]);

  const setRange = (rid: string, patch: Partial<RangeInput>) => {
    const cur = filters.ranges[rid] ?? { min: '', max: '' };
    setFilters({ ...filters, ranges: { ...filters.ranges, [rid]: { ...cur, ...patch } } });
  };

  const clickHeader = (c: Column) => {
    if (!c.sort) return;
    if (sort.id === c.id) save({ sort: { id: c.id, desc: !sort.desc } });
    else {
      // Numbers start high-to-low, names start A to Z.
      const sample = players[0] ? c.sort(players[0]) : 0;
      save({ sort: { id: c.id, desc: typeof sample === 'number' } });
    }
  };

  const shown = rows.slice(0, limit);

  return (
    <div className="ptable">
      {filterable && (
        <div className="ptable-tools">
          <button className={`btn small ${open ? 'on' : ''}`} onClick={() => save({ open: !open })} aria-expanded={open}>
            {open ? '▾' : '▸'} Filters{active ? ` (${active})` : ''}
          </button>
          {activeFilterCount(filters) > 0 && (
            <button className="btn small ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear
            </button>
          )}
          <span className="muted small ptable-count">
            {rows.length === players.length ? `${players.length} player${players.length === 1 ? '' : 's'}` : `${rows.length} of ${players.length} players`}
          </span>
        </div>
      )}
      {filterable && open && (
        <div className="filter-panel">
          {nameFilter && (
            <label className="ff">
              <span>Name</span>
              <input type="search" value={filters.name} placeholder="Search" onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
            </label>
          )}
          {positionFilter && (
            <label className="ff">
              <span>Position</span>
              <select value={filters.position} onChange={(e) => setFilters({ ...filters, position: e.target.value as TableFilterState['position'] })}>
                <option value="">Any position</option>
                {LINE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
                {ALL_POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
          {ranges.map((r) => {
            const v = filters.ranges[r.id] ?? { min: '', max: '' };
            return (
              <div key={r.id} className="ff">
                <span title={r.hint}>{r.label}</span>
                <div className="ff-range">
                  <input
                    inputMode={r.money ? 'text' : 'numeric'}
                    value={v.min}
                    placeholder="min"
                    aria-label={`${r.label} at least`}
                    onChange={(e) => setRange(r.id, { min: e.target.value })}
                  />
                  <span className="muted">–</span>
                  <input
                    inputMode={r.money ? 'text' : 'numeric'}
                    value={v.max}
                    placeholder="max"
                    aria-label={`${r.label} at most`}
                    onChange={(e) => setRange(r.id, { max: e.target.value })}
                  />
                </div>
              </div>
            );
          })}
          {extraFilters}
        </div>
      )}
      {rows.length === 0 ? (
        <div className="notice">{players.length === 0 ? (empty ?? 'No players.') : 'No players match these filters.'}</div>
      ) : (
        <div className="ptable-scroll">
          <table className="ptable-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.id}
                    className={`${c.align ?? (c.id === columns[0].id ? 'left' : 'center')} ${c.className ?? ''} ${c.sort ? 'sortable' : ''} ${sort.id === c.id ? 'sorted' : ''}`}
                    title={c.title}
                    aria-sort={sort.id === c.id ? (sort.desc ? 'descending' : 'ascending') : undefined}
                  >
                    {c.sort ? (
                      <button onClick={() => clickHeader(c)}>
                        {c.label}
                        <span className="sort-arrow">{sort.id === c.id ? (sort.desc ? '▼' : '▲') : ''}</span>
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={`${onRowClick ? 'clickable' : ''} ${rowClass?.(p) ?? ''}`} onClick={onRowClick ? () => onRowClick(p) : undefined}>
                  {columns.map((c) => (
                    <td key={c.id} className={`${c.align ?? (c.id === columns[0].id ? 'left' : 'center')} ${c.className ?? ''}`}>
                      {c.render(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit && (
        <button className="btn small" onClick={() => setLimit(limit + pageSize)}>
          Show more ({rows.length - limit} left)
        </button>
      )}
    </div>
  );
}
