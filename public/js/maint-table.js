// FR_05: maintenance summary table (Figure 2), shared by Aircraft details and Maintenance.
import { badge, esc } from './common.js';

export const MAINT_ITEMS = [
  ['annual', 'annual', 'Annual inspection'],
  ['hundredHour', 'hundred_hour', '100-hour inspection'],
  ['elt', 'elt', 'ELT battery'],
  ['transponder', 'transponder', 'Transponder check'],
  ['pitotStatic', 'pitot_static', 'Pitot-static / altimeter (IFR)'],
];

function due(key, it) {
  if (key === 'hundredHour') return it.dueHobbs == null ? 'Not recorded' : `Hobbs ${Number(it.dueHobbs).toFixed(1)}`;
  return it.dueDate || 'Not recorded';
}
function remaining(key, it) {
  if (key === 'hundredHour') return it.hoursRemaining == null ? '—' : `${Number(it.hoursRemaining).toFixed(1)} hrs`;
  if (it.daysRemaining == null) return '—';
  return it.daysRemaining < 0 ? `${-it.daysRemaining} days overdue` : `${it.daysRemaining} days`;
}

/** The Figure 2 maintenance table for an aircraft detail object. */
export function maintenanceTable(m) {
  return `<div class="table-wrap"><table id="maintenance-table" class="cards">
    <thead><tr><th>Item</th><th>Regulation</th><th>Due</th><th>Remaining</th><th>Status</th></tr></thead>
    <tbody>${MAINT_ITEMS.map(([key, item, label]) => {
      const it = m[key];
      return `<tr data-item="${item}"><td data-label="Item">${label}</td>
        <td data-label="Regulation">${esc(it.regulation.replace('14 CFR ', ''))}</td>
        <td data-label="Due">${esc(due(key, it))}</td><td data-label="Remaining">${esc(remaining(key, it))}</td>
        <td data-label="Status">${badge(it.status)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
