/**
 * "▼ 2.5 cm" / "▲ 0.5 kg" / "± 0" on screen (triangles, never red), read by VoiceOver as
 * "down 2.5 cm" rather than the triangle's name.
 */
export function ChangeText({ change, unit }: { change: number; unit: string }) {
  const v = Math.round(change * 10) / 10;
  const shown = v === 0 ? '± 0' : `${v < 0 ? '▼' : '▲'} ${Math.abs(v).toFixed(1)} ${unit}`;
  const spoken =
    v === 0 ? 'no change' : `${v < 0 ? 'down' : 'up'} ${Math.abs(v).toFixed(1)} ${unit}`;
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="visually-hidden">{spoken}</span>
    </>
  );
}
