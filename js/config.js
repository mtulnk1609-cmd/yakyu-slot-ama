// 公開の設定。ここの値を書き換えるだけで、ストアのリンクと Android の受付に反映される。

// App Store のリンク
export const STORE_ID = "6809578554";
// 計測用の目印(キャンペーンリンク)。App Store Connect の「アプリ分析 → 獲得 → キャンペーン」に、このゲームから来た人数とダウンロード数が出る。
//   STORE_PT … プロバイダID(開発者ごとの数字)。App Store Connect のキャンペーンリンク作成画面に出る。空のあいだは計測なしの素のリンクになる。
//   STORE_CT … キャンペーン名(自分で決める名前・40文字まで)。
export const STORE_PT = "129028559";
export const STORE_CT = "yakyu-slot";

// Android の人の受付(Android版が出たら知らせる先を集めるフォームのアドレス)。空のあいだは受付を出さない。
export const WAITLIST_URL = "https://docs.google.com/forms/d/e/1FAIpQLScR_C3YFuLeQHvImkAKeitSJsvtuubpyrJl-cRmv08vtiOSag/viewform";

export function storeLink() {
  const base = `https://apps.apple.com/jp/app/id${STORE_ID}`;
  return STORE_PT ? `${base}?pt=${encodeURIComponent(STORE_PT)}&ct=${encodeURIComponent(STORE_CT)}&mt=8` : base;
}

// 「Xでシェア」で引用する元の投稿(マイキャリ公式の告知)。ここにアドレスがあると、共有の投稿はその投稿の引用リポストになる。
// 空にすると、以前の形(結果の文＋このページへのリンク)に戻る。告知を出し直したらここを書き換える
export const QUOTE_URL = "https://x.com/my_career_yakyu/status/2126640498794471750";

// 確認用メニュー(?demo)は手元のパソコンで開いたときだけ使える(公開したページでは、結果を作り替えられないよう無効)
export const IS_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
