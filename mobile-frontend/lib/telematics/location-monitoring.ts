// iOS permission dialogs temporarily make the app inactive without backgrounding it.
// Keep an explicit GPS start alive through the dialog; a real background transition
// still stops foreground-only sharing.
export function isLocationForeground(state: string, platform: string) {
  return state === 'active' || (platform === 'ios' && state === 'inactive');
}

export function formatLastShared(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
  }).format(date);
}
