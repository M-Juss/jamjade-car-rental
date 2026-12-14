type RecordingName = { name?: string; displayCode?: string | null; surface?: string;
  presentation?: { recording_number: number | null; group_name: string | null; slope: string | null } };

// Prefer saved metadata; historical Android names retain their original fallback.
// Never derive a recording/group number from table order or a research session ID.
export function recordingPresentation({ name, displayCode, surface, presentation }: RecordingName) {
  const recording = name?.match(/^(.+) \u00b7 Recording ([0-9]{1,9})$/);
  const boundCode = name === displayCode ? displayCode?.match(/^S[0-9]{2,}-[A-Z]+-R([0-9]{1,9})$/) : null;
  const savedNumber = presentation?.recording_number;
  const number = Number.isInteger(savedNumber) && savedNumber! > 0 && savedNumber! <= 999999999
    ? savedNumber! : recording ? Number(recording[2]) : boundCode ? Number(boundCode[1]) : 0;
  if (number < 1) {
    return { title: displayCode ?? name ?? "Unavailable recording", metadata: [] as { label: string; value: string }[] };
  }

  const title = `R${String(number).padStart(3, "0")}`;
  const groupName = presentation?.group_name || recording?.[1];
  const group = groupName?.match(/^(.+) - (Level|Uphill|Downhill) - Group ([0-9]{1,9})$/i);
  const shortGroup = group && Number(group[3]) > 0 ? group : null;
  const metadata: { label: string; value: string }[] = [];
  if (groupName) metadata.push({ label: "Group", value: shortGroup ? `G${Number(shortGroup[3])}` : groupName });
  const recordedSurface = surface || shortGroup?.[1];
  if (recordedSurface) metadata.push({ label: "Surface", value: recordedSurface });
  const slope = presentation?.slope || shortGroup?.[2];
  if (slope) metadata.push({ label: "Slope", value: slope[0].toUpperCase() + slope.slice(1).toLowerCase() });
  if (displayCode && displayCode !== title) metadata.push({ label: "Code", value: displayCode });
  return { title, metadata };
}

export function recordingSearchTerm(value: string) {
  const shortCode = /^([RG])([0-9]{1,9})$/i.exec(value.trim());
  if (!shortCode || Number(shortCode[2]) < 1) return value;
  const number = String(Number(shortCode[2]));
  return shortCode[1].toUpperCase() === "G" ? `Group ${number.padStart(2, "0")}` : number.padStart(3, "0");
}
