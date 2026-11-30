# ReserveHub

会議室の利用可能時間を管理し、ユーザーが空き状況を確認して予約できるWebアプリケーションです。

公開デモ: https://reservehub-next.vercel.app

デモ用アカウントは[公開デモ環境の定期リセット](#公開デモ環境の定期リセット)の項を参照してください。

## 技術構成

- Next.js / React / TypeScript
- PostgreSQL
- Prisma ORM 7
- Tailwind CSS

## 開発環境の起動

### 1. 依存パッケージをインストール

```bash
npm install
```

### 2. 環境変数を設定

`.env.example` を `.env` にコピーし、接続先の `DATABASE_URL`、アプリケーションの `APP_URL`、初期管理者の環境変数を設定してください。`.env` はGit管理対象外です。記載されている値は開発用の例なので、実際の認証情報に置き換えてください。接続情報やパスワードをコミットしないでください。

```bash
cp .env.example .env
```

### 3. PostgreSQLを起動

Docker Composeで開発用DBを起動できます。ホスト側ポートは5434です。

```bash
docker compose up -d db
```

### 4. マイグレーションとPrisma Clientを適用

コマンドを実行する前に、`DATABASE_URL` が意図したDBを指していることを確認してください。`migrate deploy` は指定されたDBを変更します。

```bash
npx prisma validate --config prisma7.config.ts
npx prisma migrate status --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

`migrate deploy` は未適用のマイグレーションを適用しますが、スキーマの差分検出やPrisma Clientの生成は行いません。スキーマを変更した場合や依存パッケージをインストールした後は、必要に応じて `prisma generate` を実行してください。

### 5. 初期管理者を作成

DBのマイグレーション適用後に、環境変数から初期管理者を作成します。

```bash
npm run db:seed
```

シードは再実行可能です。同じメールアドレスの管理者がすでにいる場合は、そのアカウントに初期管理者フラグを付与するだけで、他のデータは変更しません。一般ユーザーがそのメールアドレスを使用している場合はエラーで終了します。初期管理者は他の管理者から権限を変更されず、自分自身でも削除できません。パスワードは8文字以上で、英大文字・英小文字・数字を含めてください。bcryptの制限によりUTF-8で72バイトを超えるパスワードは使用できません。`.env.example` の初期パスワードは例示用なので、利用前に必ず変更してください。

### 6. 開発サーバーを起動

```bash
npm run dev
```

ブラウザーで [http://localhost:3000](http://localhost:3000) を開きます。

## 公開デモ環境の定期リセット

公開デモ用のDBでは、訪問者によるパスワード変更・権限変更・登録データなどを `npm run db:reset-demo` で毎日初期状態に戻します。

- 初期管理者（`is_initial_admin = true`）とそのセッションだけを残し、他のユーザー・セッション・部屋・利用可能時間・予約をすべて削除して、デモ用データを入れ直します。
- 実行にはシード済みの初期管理者が必要です。存在しない場合はエラーで終了します。
- **デモ専用DBでのみ実行してください。** 誤実行を防ぐため、`DEMO_RESET_ENABLED=true` を設定した場合だけ動作します。
- GitHub Actions（[reset-demo.yml](./.github/workflows/reset-demo.yml)）が毎日 02:00 JST に実行します。リポジトリのSecretsに `DEMO_DATABASE_URL`（デモDBの接続文字列）を登録してください。手動実行は Actions の「Reset demo data」から行えます。
- スケジュール実行はデフォルトブランチのワークフローが対象です。公開リポジトリでは、60日間活動がないとスケジュール実行が自動停止されることがあります。

デモ用アカウントは公開前提の固定値です。初期管理者の認証情報は公開しないでください。

| 種別 | メールアドレス | パスワード |
|---|---|---|
| デモ管理者 | `demo-admin@example.com` | `DemoAdmin123` |
| デモ一般ユーザー | `demo-user@example.com` | `DemoUser123` |

デモ用の部屋は3つ（会議室A・会議室B・大会議室）で、昨日から13日先までの毎日 9:00〜18:00（JST）が利用可能になり、サンプル予約が数件入ります。

## 認証API

| メソッド | エンドポイント | 内容 |
|---|---|---|
| POST | `/api/auth/signup` | 一般ユーザー登録 |
| POST | `/api/auth/login` | ログインし、HttpOnlyセッションCookieを発行 |
| GET | `/api/auth/me` | ログイン中のユーザーを取得 |
| POST | `/api/auth/logout` | セッションを無効化してログアウト |
| GET | `/api/users/me` | ログイン中のユーザーのアカウント情報を取得 |
| PATCH | `/api/users/me` | 氏名・メールアドレスを変更（メールアドレス変更時は現在のパスワードが必要） |
| PATCH | `/api/users/me/password` | パスワードを変更し、他端末のセッションを無効化 |
| DELETE | `/api/users/me` | アカウントを削除（今後の予約がある場合は不可） |

状態を変更する認証APIは、`APP_URL` とOrigin/Refererを照合します。フロントエンドからのリクエストにはブラウザーのCookieを送信する設定が必要です。APIの詳細は[API設計書](./docs/API設計書.md)を参照してください。

## DB制約テスト

開発用・本番用DBではなく、DB名が `_test` で終わる専用のPostgreSQLを使用してください。テストごとにトランザクションを取り消しますが、PostgreSQLの採番値は元に戻らないため、専用DBが必要です。

以下は一時的なローカルテストDBをDockerで起動する例です。

```bash
docker run -d --rm --name reservehub-db-test -p 127.0.0.1:5435:5432 \
  -e POSTGRES_USER=constraint_test \
  -e POSTGRES_PASSWORD=constraint_test_local_only \
  -e POSTGRES_DB=reservehub_test \
  postgres:18
```

DBが接続可能になるまで待ちます。

```bash
docker exec reservehub-db-test pg_isready -U constraint_test -d reservehub_test
```

接続先を環境変数に設定し、マイグレーションを適用してからテストを実行します。

```bash
export TEST_DATABASE_URL='postgresql://constraint_test:constraint_test_local_only@127.0.0.1:5435/reservehub_test?schema=public'
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy --config prisma7.config.ts
npm run test:db
```

`TEST_DATABASE_URL` の接続先が正しいことを確認してから実行してください。テストスクリプトはDBを作成・リセットしません。DB制約と初期管理者シードを検証しますが、アプリケーションの業務ルールやAPIの同時実行は対象外です。

同じテストDBを使い、認証基盤のテストも実行できます。

```bash
npm run test:auth
```

認証APIと基盤のテストには、DBマイグレーション適用済みの専用テストDBが必要です。ログイン・新規登録画面はまだ実装していません。

会議室管理API（認可・入力検証・利用停止/削除ルール・停止と予約登録の同時実行）のテストも同じテストDBで実行できます。

```bash
npm run test:rooms
```

利用可能時間管理API（認可・一括登録の原子性・予約との競合・同時実行）のテストも同じテストDBで実行できます。

```bash
npm run test:availability
```

テスト終了後は、一時DBのコンテナを停止します。

```bash
docker stop reservehub-db-test
```
