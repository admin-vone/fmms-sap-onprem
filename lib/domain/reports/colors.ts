/**
 * Pure report analytics — records in, chart data out. Lifted VERBATIM out of
 * app/api/reports/route.ts, which was 1,252 lines with exactly ONE export (GET), so none of
 * this — MTBF, uptime, completion rate, cost trend — could be imported or tested by anything.
 * No I/O, no next/server, no Mongoose: this layer imports nothing from the app.
 */

export function getPerformanceColor(condition: string) {
  const colors: Record<string, string> = {
    excellent: '#10b981',
    good: '#06b6d4',
    fair: '#f59e0b',
    poor: '#ef4444',
    new: '#8b5cf6'
  };
  return colors[condition] || '#64748b';
}
export function getCategoryColor(category: string) {
  const colors: Record<string, string> = {
    'Critical Parts': '#ef4444',
    'Standard Parts': '#06b6d4',
    'Consumables': '#10b981',
    'Tools': '#f59e0b',
    'Equipment': '#8b5cf6'
  };
  return colors[category] || '#64748b';
}
export function getMaintenanceTypeColor(type: string) {
  const colors: Record<string, string> = {
    Preventive: '#06b6d4',
    Corrective: '#f59e0b',
    Predictive: '#10b981'
  };
  return colors[type] || '#64748b';
}
