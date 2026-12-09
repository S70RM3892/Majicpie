import { setPrefs, usePrefs, type Prefs } from '../settings';

function Row<K extends keyof Prefs>({ label, hint, k, options }: { label: string; hint?: string; k: K; options: [Prefs[K], string][] }) {
  const prefs = usePrefs();
  return (
    <div className="prefRow">
      <div className="prefLabel">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </div>
      <div className="choice">
        {options.map(([v, text]) => (
          <button key={text} className={prefs[k] === v ? 'on' : ''} onClick={() => setPrefs({ [k]: v } as Partial<Prefs>)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 便利設定。ホームからも対局中からも開ける。変えるとすぐ効く。 */
export function PrefsPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="overlay prefsLayer" onClick={onClose}>
      <div className="modal prefs" onClick={(e) => e.stopPropagation()}>
        <h2>
          便利設定
          <button className="pass" onClick={onClose}>
            閉じる
          </button>
        </h2>
        <Row
          label="アシスト"
          hint="おすすめの捨て牌・待ち・役の見込みを教える"
          k="assist"
          options={[
            ['off', 'なし'],
            ['hint', 'おすすめだけ'],
            ['full', '全部'],
          ]}
        />
        <Row
          label="牌に意味を出す"
          hint="手牌の牌に答えを小さく表示する（覚えはじめ向け）"
          k="showMeaning"
          options={[
            [false, '出さない'],
            [true, '出す'],
          ]}
        />
        <Row
          label="演出"
          k="fx"
          options={[
            ['max', '盛り盛り'],
            ['normal', 'ふつう'],
            ['low', '控えめ'],
          ]}
        />
        <Row
          label="効果音"
          k="sound"
          options={[
            [0, 'なし'],
            [0.3, '小'],
            [0.6, '中'],
            [1, '大'],
          ]}
        />
        <Row
          label="振動"
          k="haptics"
          options={[
            [false, 'なし'],
            [true, 'あり'],
          ]}
        />
        <Row
          label="CPU の速さ"
          k="cpuSpeed"
          options={[
            ['fast', '速い'],
            ['normal', 'ふつう'],
            ['slow', 'ゆっくり'],
          ]}
        />
        <Row
          label="牌の捨て方"
          k="tapDiscard"
          options={[
            ['double', '2 回押し'],
            ['single', '1 回押し'],
          ]}
        />
        <Row
          label="自動で進める"
          hint="正解の表示・倒牌・点数の表示を待たずに進める"
          k="autoNext"
          options={[
            [false, 'しない'],
            [true, 'する'],
          ]}
        />
        <Row
          label="道場から自動で戻る"
          hint="対局中に単語道場を開いているとき、自分の番とロンの機会で卓に戻す（ポンは見送る）"
          k="dojoAutoBack"
          options={[
            [true, 'する'],
            [false, 'しない'],
          ]}
        />
        <Row
          label="自動で和了る"
          hint="和了れるときに確認なしで和了る"
          k="autoWin"
          options={[
            [false, 'しない'],
            [true, 'する'],
          ]}
        />
        <Row
          label="問題の制限時間"
          hint="時間切れは誤答になる"
          k="quizSeconds"
          options={[
            [0, 'なし'],
            [15, '15 秒'],
            [8, '8 秒'],
            [4, '4 秒'],
          ]}
        />
        <Row
          label="色弱サポート"
          hint="赤と緑が見分けにくい人向け。正誤や点の色を青/朱に替え、刻印の 3 色を「塗り・白抜き・下線つき」でも区別する"
          k="colorSafe"
          options={[
            [false, 'なし'],
            [true, 'あり'],
          ]}
        />
        <Row
          label="1 日の対局数"
          hint="息抜きが勉強を削らないための上限。特訓には上限が無い"
          k="dailyGames"
          options={[
            [2, '2 局'],
            [3, '3 局'],
            [5, '5 局'],
            [0, '無制限'],
          ]}
        />
        <Row
          label="夜は対局しない"
          hint="23 時から 5 時は新しい対局を始めない（睡眠を守る）"
          k="nightStop"
          options={[
            [true, 'する'],
            [false, 'しない'],
          ]}
        />
        <Row
          label="文字の大きさ"
          k="bigText"
          options={[
            [false, 'ふつう'],
            [true, '大きく'],
          ]}
        />
      </div>
    </div>
  );
}
