/** アイコン。画像が無ければ、名前の頭文字（CPU はロボット）を色つきの丸に出す。 */
export function Avatar({ src, name, cpu, className = '' }: { src?: string | null; name: string; cpu?: boolean; className?: string }) {
  if (src) return <img className={`avatar ${className}`} src={src} alt="" />;
  let hue = 0;
  for (const ch of name) hue = (hue * 31 + ch.codePointAt(0)!) % 360;
  return (
    <span className={`avatar ${className}`} style={{ background: `hsl(${hue} 45% 38%)` }}>
      {cpu ? '🤖' : [...name.trim()][0] ?? '?'}
    </span>
  );
}
