import type { ReactNode } from 'react';
import type { Person } from '../shared/types.ts';

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

/** A table that turns into stacked cards on small screens. */
export function Table<T extends { id: string | number }>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty: string }) {
  if (!rows.length) return <p className="table-empty">{empty}</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{columns.map((col) => <th key={col.label} className={col.className}>{col.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>{columns.map((col) => <td key={col.label} data-label={col.label} className={col.className}>{col.cell(row)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Who = ({ person }: { person: Person | null }) =>
  person ? <span className="who"><strong>{person.name ?? 'No name yet'}</strong><small>{person.email.split('@')[0]}<wbr />@{person.email.split('@')[1]}</small></span> : <span className="none">None</span>;
