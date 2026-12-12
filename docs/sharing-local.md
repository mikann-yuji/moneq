# パートナー連携のローカル検証

[詳細設計](annual-summary-sharing-design.md) の実装補足。初版は月別の値を1人・1年につき1文書にまとめる。配列は1月始まりで当年は日本時間の今月まで。更新番号を比較して年単位で置換する。個人データの送信完了後、共有対象の各年を再集計する。端末が日本の時差でない場合は送信を保留する。

## エミュレーター

リポジトリ直下で実行する。Node.js、Java、Firebase CLIと、ルートとfunctions両方の依存パッケージが必要。functions/.secret.local に SHARING_SECRET のローカル専用値を設定する。このファイルはコミットしない。

```powershell
npm.cmd --prefix functions run build
firebase.cmd emulators:start --project demo-annual --config firebase.sharing-demo.json --only auth,functions,firestore
```

別の端末で次を実行する。テストは架空の利用者3人を使う。

```powershell
node --test features/sharing/emulator.test.mjs
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8416'
node --test functions/sharing.test.cjs
node --experimental-strip-types --test features/report/calculations.test.mjs
```

画面は別々のブラウザプロファイルを使い、普段と異なるポートで起動する。

```powershell
$env:NEXT_PUBLIC_SHARING_EMULATOR='1'
npm.cmd run dev -- -p 3410
```

各プロファイルでテスト用アカウントを作成する。メニューの「パートナー連携」で招待・申請・照合・承認を行い、「収支レポート」の年間で3表示を確認する。解除後は共有画面が消える。相手側の反映は次の状態確認時（表示中は原則30秒以内）。

## 本番反映前

- functions/test.rules と firebase.sharing-demo.json はテスト専用。本番の既存規則を置換しない。
- 本番の全規則を確認し、AnnualSharing 以下を一般クライアントから読み書きできない状態にする。広い許可規則が重複していれば制限する。拒否規則の追記だけでは別規則による許可は消えない。
- Secret Manager に本番専用の十分に長いランダムな SHARING_SECRET を設定する。ローテーション時は発行中の招待コードを再発行する。
- サーバー処理 annualSharing と removeSharedYears を先に反映し、権限・解除と削除の確認後にフロントを反映する。既存の招待試作と混在させない。
- 現時点でアカウント退会時の自動解除は未実装。退会導線を提供する場合は解除処理の連動が必要。
本番ではサーバーの動作確認後に NEXT_PUBLIC_ANNUAL_SHARING を 1 に設定してフロントを再ビルドする。未設定時は共有メニューを非表示にし、自動通信も停止する。
