/** 丸アイコン。画像が無ければ、名前の頭文字（CPU は「機」）を色つきで出す。 */
export function Avatar({ src, name, cpu, className = '' }: { src?: string | null; name: string; cpu?: boolean; className?: string }) {
  let hue = 0;
  for (const ch of name) hue = (hue * 31 + ch.codePointAt(0)!) % 360;
  return (
    <span className={`avatar ${className}`}>
      {src ? (
        <img src={src} alt="" />
      ) : (
        <span className="initial" style={{ background: `hsl(${hue} 42% 52%)` }}>
          {cpu ? '機' : [...name.trim()][0] ?? '?'}
        </span>
      )}
    </span>
  );
}
