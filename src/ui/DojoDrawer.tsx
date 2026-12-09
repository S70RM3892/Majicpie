// 対局中に、本家の単語道場（Kioxia）を横に開く引き出し。
// 道場は同じサイト（s70rm3892.github.io）にあるので、ログインはこの端末の道場の記録をそのまま使う。
// 閉じても iframe は残す（打ちかけの答えや画面の位置が消えない）。
import { useEffect, useRef, useState } from 'react';
import { DOJO_URL } from '../dojo';
import { setPrefs, usePrefs } from '../settings';

/** 道場を閉じたことを知らせる（App が道場の記録を読み直して、スタンプに反映する） */
export const DOJO_TOUCHED = 'majicpie:dojo-touched';

export function DojoDrawer({ open, status, mine, onClose }: { open: boolean; status: string; mine: boolean; onClose: () => void }) {
  const prefs = usePrefs();
  // 初めて開くまでは読み込まない（通信と電池を使わない）
  const [mounted, setMounted] = useState(open);
  const [loaded, setLoaded] = useState(false);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open) setMounted(true);
    if (wasOpen.current && !open) window.dispatchEvent(new Event(DOJO_TOUCHED));
    wasOpen.current = open;
  }, [open]);
  if (!mounted) return null;
  return (
    <aside className={`dojoDrawer ${open ? 'open' : ''}`} aria-hidden={!open} aria-label="単語道場">
      <header>
        <b>単語道場</b>
        <span className={`st ${mine ? 'mine' : ''}`}>{status}</span>
        <label className="auto">
          <input type="checkbox" checked={prefs.dojoAutoBack} onChange={(e) => setPrefs({ dojoAutoBack: e.target.checked })} />
          自分の番で戻る
        </label>
        <a href={DOJO_URL} target="_blank" rel="noreferrer">
          別タブ
        </a>
        <button onClick={onClose}>卓に戻る</button>
      </header>
      {!loaded && <p className="wait">道場を開いている…（初めてなら、道場の画面で同じ名前・同じ合言葉でログイン）</p>}
      <iframe src={DOJO_URL} title="単語道場" onLoad={() => setLoaded(true)} allow="clipboard-write" />
    </aside>
  );
}
