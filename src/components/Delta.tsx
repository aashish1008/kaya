/** ▼ / ▲ / ± change, read by VoiceOver as "down" / "up" rather than the shape's name. */
export function Delta({ value, text }: { value: number; text: string }) {
  const sign = value < 0 ? '▼' : value > 0 ? '▲' : '±';
  const word = value < 0 ? 'down' : value > 0 ? 'up' : 'no change';
  return (
    <>
      <span aria-hidden="true">{sign}</span>
      <span className="visually-hidden">{word}</span> {text}
    </>
  );
}
