# ReserveHub API設計書

## 1. API設計方針

### 1-1. 基本方針

| 項目 | 方針 |
|---|---|
| API形式 | REST API |
| HTTP通信 | HTTPS |
| データ形式 | JSON |
| 文字コード | UTF-8 |
| APIのベースパス | `/api` |
| 日時形式 | ISO 8601 |
| 認証方式 | セッション認証（Cookie）を想定 |
| バックエンド | Next.js Route Handler |
| DB | PostgreSQL |

### 1-2. HTTPメソッド

| メソッド | 用途 |
|---|---|
| GET | データ取得 |
| POST | データ登録・アクション実行 |
| PATCH | データの一部更新 |
| DELETE | データ削除 |

### 1-3. 認証・認可

| 権限 | アクセス可能な機能 |
|---|---|
| 未ログイン | ログイン・新規登録 |
| USER | 予約・予約一覧・アカウント管理 |
| ADMIN | USERの機能 + 管理者機能 |

すべての保護対象APIで、バックエンド側の認証・認可チェックを行う。

画面側で管理者向けボタンを非表示にするだけではなく、API側でも権限を確認する。

---

## 2. API一覧

### 2-1. 認証関連

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| AUTH-01 | POST | `/api/auth/signup` | ユーザー登録 | 不要 |
| AUTH-02 | POST | `/api/auth/login` | ログイン | 不要 |
| AUTH-03 | POST | `/api/auth/logout` | ログアウト | 必要 |
| AUTH-04 | GET | `/api/auth/me` | ログインユーザー取得 | 必要 |

### 2-2. アカウント関連

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| USER-01 | GET | `/api/users/me` | アカウント情報取得 | 必要 |
| USER-02 | PATCH | `/api/users/me` | アカウント情報更新 | 必要 |
| USER-03 | PATCH | `/api/users/me/password` | パスワード変更 | 必要 |
| USER-04 | DELETE | `/api/users/me` | アカウント削除 | 必要 |

### 2-3. 会議室関連

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| ROOM-01 | GET | `/api/rooms` | 会議室一覧取得 | USER以上 |
| ROOM-02 | GET | `/api/rooms/:roomId` | 会議室詳細取得 | ADMIN |
| ROOM-03 | POST | `/api/rooms` | 会議室登録 | ADMIN |
| ROOM-04 | PATCH | `/api/rooms/:roomId` | 会議室情報更新 | ADMIN |
| ROOM-05 | PATCH | `/api/rooms/:roomId/status` | 利用停止・再開 | ADMIN |
| ROOM-06 | DELETE | `/api/rooms/:roomId` | 会議室論理削除 | ADMIN |

### 2-4. 利用可能時間関連

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| AVAIL-01 | GET | `/api/rooms/:roomId/availability` | 利用可能時間取得 | USER以上 |
| AVAIL-02 | POST | `/api/rooms/:roomId/availability/batch` | 週単位の一括登録 | ADMIN |
| AVAIL-03 | PATCH | `/api/availabilities/:availabilityId` | 利用可能時間変更 | ADMIN |
| AVAIL-04 | DELETE | `/api/availabilities/:availabilityId` | 利用可能時間削除 | ADMIN |

### 2-5. 予約関連

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| RES-01 | POST | `/api/reservations` | 予約登録 | USER |
| RES-02 | GET | `/api/reservations/me` | 自分の予約一覧取得 | USER |
| RES-03 | PATCH | `/api/reservations/:reservationId/cancel` | 予約キャンセル | USER |

### 2-6. 管理者向け予約管理

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| ADMIN-RES-01 | GET | `/api/admin/reservations` | 全予約一覧取得 | ADMIN |
| ADMIN-RES-02 | GET | `/api/admin/reservations/:reservationId` | 予約詳細取得 | ADMIN |

### 2-7. ユーザー管理

| No. | HTTP | エンドポイント | 処理 | 認証 |
|---|---|---|---|---|
| ADMIN-USER-01 | GET | `/api/admin/users` | ユーザー一覧取得 | ADMIN |
| ADMIN-USER-02 | PATCH | `/api/admin/users/:userId/role` | ユーザー権限変更 | ADMIN |

---

## 3. API詳細設計

## 3-1. ユーザー登録

### AUTH-01：POST `/api/auth/signup`

**概要**

新規ユーザーを登録する。

**リクエストボディ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| name | string | ○ | 氏名 |
| email | string | ○ | メールアドレス |
| password | string | ○ | パスワード |

**リクエスト例**

```json
{
  "name": "山田太郎",
  "email": "yamada@example.com",
  "password": "Password123"
}
```

**レスポンス例：201 Created**

```json
{
  "message": "ユーザー登録が完了しました"
}
```

**主なエラー**

| HTTPステータス | 内容 |
|---|---|
| 400 | 入力値不正 |
| 409 | メールアドレス重複 |

**処理ルール**

- パスワードは8文字以上で、英大文字・英小文字・数字をすべて含むこと。bcryptの制限によりUTF-8で72バイト以内とする。
- roleはサーバー側で `USER` を設定する。
- パスワードはbcryptでハッシュ化して保存する。
- クライアントからroleを指定できないようにする。

---

## 3-2. ログイン

### AUTH-02：POST `/api/auth/login`

**概要**

メールアドレスとパスワードでログインする。

**リクエストボディ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| email | string | ○ | メールアドレス |
| password | string | ○ | パスワード |

**レスポンス例：200 OK**

```json
{
  "user": {
    "id": "1",
    "name": "山田太郎",
    "email": "yamada@example.com",
    "role": "USER"
  }
}
```

**処理ルール**

- メールアドレスからユーザーを検索する。
- 削除済みユーザーはログイン不可とする。
- 認証失敗時はメールアドレスまたはパスワードのどちらが誤っているかを区別して返さない。
- パスワードハッシュを検証する。
- 認証成功後、セッションCookieを発行する（有効期限7日）。
- CookieにはHttpOnly、Secure、SameSiteなどの適切な属性を設定する。

### AUTH-03：POST `/api/auth/logout`

- 同一Originからのリクエストであることを確認する。
- 現在のセッションを無効化し、セッションCookieを削除する。
- 未認証の場合は401を返す。

### AUTH-04：GET `/api/auth/me`

ログイン中のユーザー情報を取得する。レスポンスにはID（文字列）、氏名、メールアドレス、権限を含め、パスワード情報は含めない。

---

## 3-3. 会議室一覧取得

### ROOM-01：GET `/api/rooms`

**概要**

利用可能な会議室一覧を取得する。

**クエリパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| includeInactive | boolean | - | `true` の場合、利用停止中の会議室も含める（ADMIN専用）。省略時は `false` |

**レスポンス例：200 OK**

```json
{
  "rooms": [
    {
      "id": "1",
      "name": "会議室A",
      "description": "8名用会議室",
      "capacity": 8,
      "isActive": true,
      "createdAt": "2026-11-17T01:00:00.000Z",
      "updatedAt": "2026-11-17T01:00:00.000Z"
    },
    {
      "id": "2",
      "name": "会議室B",
      "description": "4名用会議室",
      "capacity": 4,
      "isActive": true,
      "createdAt": "2026-11-17T01:00:00.000Z",
      "updatedAt": "2026-11-17T01:00:00.000Z"
    }
  ]
}
```

**処理ルール**

- 削除済み会議室は取得対象外とする。
- 利用停止中の会議室は通常の予約画面には表示しない（`includeInactive` 省略時は `isActive = true` のみ返す）。
- 管理者画面では `includeInactive=true` を指定して利用停止状態を確認できるようにする。USERが指定した場合は403を返す。
- `includeInactive` に `true` / `false` 以外を指定した場合は400を返す。
- IDはBIGINTのため、JSONでは文字列で返す（認証APIと同様）。

**主なエラー**

| HTTPステータス | 内容 |
|---|---|
| 400 | クエリパラメータ不正 |
| 401 | 未認証 |
| 403 | `includeInactive=true` をADMIN以外が指定 |

### ROOM-02：GET `/api/rooms/:roomId`

指定した会議室の詳細を取得する（ADMIN）。レスポンスは `{ "room": { ... } }` で、項目はROOM-01の1件分と同じ。削除済み、または形式が不正なIDは404を返す。

### ROOM-03：POST `/api/rooms`

会議室を登録する（ADMIN）。

**リクエストボディ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| name | string | ○ | 会議室名（前後の空白を除いて1〜100文字） |
| description | string | - | 説明（1000文字以内、省略時は空文字） |
| capacity | number | ○ | 定員（1〜1000の整数） |

- 未定義のプロパティ（`isActive` など）を含むリクエストは400を返す。登録直後の利用状態は常に利用可能。
- 削除されていない会議室と同名の場合は409（`ROOM_NAME_ALREADY_EXISTS`）を返す。
- 成功時は201で `{ "room": { ... } }` を返す。

### ROOM-04：PATCH `/api/rooms/:roomId`

会議室情報を更新する（ADMIN）。`name` / `description` / `capacity` のうち変更する項目のみ指定する（1項目以上必須。ルールはROOM-03と同じ）。利用状態と削除済みフラグはこのAPIでは変更できない。

| HTTPステータス | 内容 |
|---|---|
| 200 | 更新後の `{ "room": { ... } }` |
| 400 | 入力値不正・変更項目なし |
| 404 | 会議室が存在しない（削除済みを含む） |
| 409 | 同名の会議室が存在する（`ROOM_NAME_ALREADY_EXISTS`） |

### ROOM-05：PATCH `/api/rooms/:roomId/status`

会議室の利用停止・再開を行う（ADMIN）。

**リクエストボディ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| isActive | boolean | ○ | `false`: 利用停止 / `true`: 利用再開 |

**処理ルール**

- 同じ状態への変更は何もせず200を返す。
- 利用停止は、`RESERVED` または `COMPLETED` の予約が存在する場合は409（`ROOM_HAS_ACTIVE_RESERVATIONS`）を返す。キャンセル済みの予約のみであれば停止できる。
- 利用再開に予約の制約はない。
- 会議室行を `FOR UPDATE` でロックしたトランザクション内で、予約の確認と更新を行う。

### ROOM-06：DELETE `/api/rooms/:roomId`

会議室を論理削除する（ADMIN）。

- `RESERVED` または `COMPLETED` の予約が存在する場合は409（`ROOM_HAS_ACTIVE_RESERVATIONS`）を返す。
- 削除は `deleted_at` の設定のみ。予約履歴・利用可能時間は保持する。
- 削除後は、一覧・詳細・更新・停止・再削除が404になる。同名の会議室は再登録できる。
- 会議室行を `FOR UPDATE` でロックしたトランザクション内で、予約の確認と更新を行う。
- 成功時は200で `{ "message": "会議室を削除しました" }` を返す。

**共通ルール（会議室API）**

- POST / PATCH / DELETE は同一Originからのリクエストのみ受け付ける（違反は403）。
- ROOM-02〜06はADMIN専用。未認証は401、USERは403を返す。

---

## 3-4. 利用可能時間取得

### AVAIL-01：GET `/api/rooms/:roomId/availability`

**概要**

指定した会議室の利用可能時間と予約状況を取得する。

**パスパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| roomId | number | ○ | 会議室ID |

**クエリパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| from | string | ○ | 取得開始日時 |
| to | string | ○ | 取得終了日時 |

**リクエスト例**

```http
GET /api/rooms/1/availability?from=2026-11-16T00:00:00%2B09:00&to=2026-11-23T00:00:00%2B09:00
```

**レスポンス例：200 OK**

```json
{
  "roomId": 1,
  "availabilities": [
    {
      "id": 10,
      "startAt": "2026-11-17T09:00:00+09:00",
      "endAt": "2026-11-17T12:00:00+09:00"
    }
  ],
  "reservations": [
    {
      "id": 100,
      "startAt": "2026-11-17T10:00:00+09:00",
      "endAt": "2026-11-17T11:00:00+09:00",
      "status": "RESERVED"
    }
  ]
}
```

**処理ルール**

- 指定された期間と重なるデータを取得する。
- USERには他ユーザーの氏名やメールアドレスを公開しない。
- ADMINには管理画面用の追加情報を返すことができる。
- キャンセル済み予約は予約枠として扱わない。

### AVAIL-02：POST `/api/rooms/:roomId/availability/batch`

指定した会議室へ複数の利用可能時間を1つのトランザクションで登録する（ADMIN）。

```json
{
  "availabilities": [
    {
      "startAt": "2026-11-16T09:00:00+09:00",
      "endAt": "2026-11-16T18:00:00+09:00"
    },
    {
      "startAt": "2026-11-17T09:00:00+09:00",
      "endAt": "2026-11-17T18:00:00+09:00"
    }
  ]
}
```

- タイムゾーン付きのISO 8601日時を受け付ける。一度に1〜50件。
- 同一リクエスト内、または既存データと時間帯が重複する場合は409を返す。
- 途中の登録だけを残さず、全件を同じトランザクションで処理する。
- 利用停止中の会議室には新規登録できない（409）。
- 成功時は201で、登録した `{ "availabilities": [...] }` を返す。

### AVAIL-03：PATCH `/api/availabilities/:availabilityId`

指定した利用可能時間の開始・終了日時を変更する（ADMIN）。

```json
{
  "startAt": "2026-11-16T09:30:00+09:00",
  "endAt": "2026-11-16T17:30:00+09:00"
}
```

### AVAIL-04：DELETE `/api/availabilities/:availabilityId`

指定した利用可能時間を削除する（ADMIN）。成功時は200で `{ "message": "利用可能時間を削除しました" }` を返す。

**変更・削除の共通ルール**

- 対象の会議室をFOR UPDATEでロックしてから、利用可能時間をFOR UPDATEで取得する。
- 元の時間帯に `RESERVED` または `COMPLETED` の予約が重なる場合は409（`AVAILABILITY_HAS_ACTIVE_RESERVATIONS`）。
- `CANCELED` の予約は変更・削除を妨げない。
- 変更後の時間帯が別の利用可能時間と重複する場合は409（`AVAILABILITY_OVERLAP`）。
- POST / PATCH / DELETEは同一Originのリクエストのみ受け付ける。

---

## 3-5. 予約登録

### RES-01：POST `/api/reservations`

**概要**

指定した会議室・日時で予約を登録する。

**リクエストボディ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| roomId | number | ○ | 会議室ID |
| startAt | string | ○ | 予約開始日時 |
| endAt | string | ○ | 予約終了日時 |

**リクエスト例**

```json
{
  "roomId": 1,
  "startAt": "2026-11-20T09:00:00+09:00",
  "endAt": "2026-11-20T10:00:00+09:00"
}
```

**レスポンス例：201 Created**

```json
{
  "reservation": {
    "id": 101,
    "roomId": 1,
    "startAt": "2026-11-20T09:00:00+09:00",
    "endAt": "2026-11-20T10:00:00+09:00",
    "status": "RESERVED"
  }
}
```

**処理ルール**

- ユーザーIDは認証済みセッションから取得する。
- リクエストボディのuserIdは受け付けない。
- 会議室が利用可能であることを確認する。
- 利用可能時間内に予約が収まることを確認する。
- 予約期限（利用日の前日23:59 JSTまで）を確認する。
- 30分単位であることを確認する。
- 同一会議室の予約重複をDB制約で防止する。
- 登録処理はトランザクション内で実行する。

**主なエラー**

| HTTPステータス | 内容 |
|---|---|
| 400 | 入力値不正 |
| 401 | 未認証 |
| 403 | 予約期限超過などの業務ルール違反 |
| 404 | 会議室が存在しない |
| 409 | 予約時間の重複・予約競合 |

---

## 3-6. 自分の予約一覧取得

### RES-02：GET `/api/reservations/me`

**概要**

ログインユーザー自身の予約一覧を取得する。

**クエリパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| status | string | - | 予約状態による絞り込み |

**レスポンス例：200 OK**

```json
{
  "reservations": [
    {
      "id": 101,
      "room": {
        "id": 1,
        "name": "会議室A"
      },
      "startAt": "2026-11-20T09:00:00+09:00",
      "endAt": "2026-11-20T10:00:00+09:00",
      "status": "RESERVED"
    }
  ]
}
```

**処理ルール**

- ユーザーIDはセッションから取得する。
- 他ユーザーの予約情報は取得できない。
- 予約日時の降順など、表示順序を統一する。

---

## 3-7. 予約キャンセル

### RES-03：PATCH `/api/reservations/:reservationId/cancel`

**概要**

ログインユーザー自身の予約をキャンセルする。

**パスパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| reservationId | number | ○ | 予約ID |

**リクエストボディ**

なし。

**レスポンス例：200 OK**

```json
{
  "message": "予約をキャンセルしました",
  "reservation": {
    "id": 101,
    "status": "CANCELED"
  }
}
```

**処理ルール**

- 対象予約のuser_idとログインユーザーIDを照合する。
- 予約状態がRESERVEDであることを確認する。
- キャンセル期限（利用日の前日23:59 JSTまで）を確認する。
- statusをCANCELEDに更新する。
- トランザクション内で処理する。

---

## 3-8. 管理者向け予約一覧取得

### ADMIN-RES-01：GET `/api/admin/reservations`

**概要**

管理者が全ユーザーの予約情報を取得する。

**クエリパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| name | string | - | ユーザー名検索 |
| email | string | - | メールアドレス検索 |
| status | string | - | 予約状態 |
| from | string | - | 予約開始日時の検索範囲 |
| to | string | - | 予約開始日時の検索範囲 |
| page | number | - | ページ番号 |
| limit | number | - | 取得件数 |

**レスポンス例：200 OK**

```json
{
  "reservations": [
    {
      "id": 101,
      "user": {
        "id": 1,
        "name": "山田太郎",
        "email": "yamada@example.com"
      },
      "room": {
        "id": 1,
        "name": "会議室A"
      },
      "startAt": "2026-11-20T09:00:00+09:00",
      "endAt": "2026-11-20T10:00:00+09:00",
      "status": "RESERVED"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

**処理ルール**

- ADMIN権限を確認する。
- 氏名・メールアドレス・予約状態で絞り込む。
- ページネーションに対応する。
- 管理者による予約キャンセル機能は設けない。

---

## 3-9. 管理者向けユーザー管理

### ADMIN-USER-01：GET `/api/admin/users`

**概要**

管理者が論理削除されていないユーザー一覧を取得する。

**クエリパラメータ**

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| role | string | - | `USER` または `ADMIN` で絞り込む |

**レスポンス例：200 OK**

```json
{
  "users": [
    {
      "id": "1",
      "name": "山田太郎",
      "email": "yamada@example.com",
      "role": "ADMIN",
      "createdAt": "2026-04-01T00:00:00.000Z"
    }
  ]
}
```

**処理ルール**

- ADMIN権限を確認する。
- 論理削除済みユーザーは含めない。
- 氏名・メールアドレスでの検索とページネーションは行わない。

### ADMIN-USER-02：PATCH `/api/admin/users/:userId/role`

**概要**

管理者が指定ユーザーの権限（`USER` / `ADMIN`）を変更する。

**リクエスト例**

```json
{
  "role": "ADMIN"
}
```

**レスポンス例：200 OK**

```json
{
  "user": {
    "id": "2",
    "name": "佐藤花子",
    "email": "sato@example.com",
    "role": "ADMIN",
    "createdAt": "2026-04-02T00:00:00.000Z"
  }
}
```

**エラーレスポンス**

| ステータス | code | 条件 |
|---|---|---|
| 400 | VALIDATION_ERROR | roleが `USER` / `ADMIN` 以外 |
| 404 | NOT_FOUND | ユーザーが存在しない、または論理削除済み |
| 409 | SELF_DEMOTION_FORBIDDEN | 自分自身を一般ユーザーに変更しようとした |
| 409 | LAST_ADMIN | 最後の管理者を一般ユーザーに変更しようとした |

**処理ルール**

- ADMIN権限を確認し、同一オリジンからのリクエストのみ受け付ける。
- 現在の権限と同じ値を指定した場合は変更せず、200を返す。
- 管理者の集合を行ロックしてから判定し、同時降格で管理者が0人になることを防ぐ。
- 権限変更はセッションに即時反映される（次のリクエストから新しい権限で判定される）。

### USER-01：GET `/api/users/me`

**概要**

ログイン中のユーザーのアカウント情報を取得する。

**レスポンス例：200 OK**

```json
{
  "user": {
    "id": "2",
    "name": "佐藤花子",
    "email": "sato@example.com",
    "role": "USER",
    "createdAt": "2026-04-02T00:00:00.000Z"
  }
}
```

**エラーレスポンス**

| ステータス | code | 条件 |
|---|---|---|
| 401 | UNAUTHORIZED | 未ログイン、またはセッションが無効 |

### USER-02：PATCH `/api/users/me`

**概要**

氏名とメールアドレスを更新する。メールアドレスを変更する場合は、本人確認のため現在のパスワードが必要。

**リクエスト例**

```json
{
  "name": "佐藤花子",
  "email": "hanako@example.com",
  "currentPassword": "CurrentPassw0rd"
}
```

`currentPassword` はメールアドレスを変更する場合のみ必須。氏名のみの変更では省略できる。

**レスポンス例：200 OK**

```json
{
  "user": {
    "id": "2",
    "name": "佐藤花子",
    "email": "hanako@example.com",
    "role": "USER",
    "createdAt": "2026-04-02T00:00:00.000Z"
  }
}
```

**エラーレスポンス**

| ステータス | code | 条件 |
|---|---|---|
| 400 | VALIDATION_ERROR | 氏名・メールアドレスの形式が不正 |
| 401 | UNAUTHORIZED | 未ログイン、またはセッションが無効 |
| 403 | FORBIDDEN | 別オリジンからのリクエスト |
| 403 | INVALID_CURRENT_PASSWORD | メールアドレス変更時に現在のパスワードが未入力・不一致 |
| 409 | EMAIL_ALREADY_EXISTS | 指定のメールアドレスが他の有効なユーザー（論理削除されていないユーザー）で使用中 |

**処理ルール**

- 同一オリジンからのリクエストのみ受け付ける。
- メールアドレスは大文字・小文字を区別せず保存する（小文字に正規化）。
- 変更がない場合でもパスワードは要求しない。

### USER-03：PATCH `/api/users/me/password`

**概要**

現在のパスワードを確認し、新しいパスワードに変更する。

**リクエスト例**

```json
{
  "currentPassword": "CurrentPassw0rd",
  "newPassword": "NewPassw0rd"
}
```

**レスポンス例：200 OK**

```json
{
  "ok": true
}
```

**エラーレスポンス**

| ステータス | code | 条件 |
|---|---|---|
| 400 | VALIDATION_ERROR | 新しいパスワードが強度要件を満たさない |
| 401 | UNAUTHORIZED | 未ログイン、またはセッションが無効 |
| 403 | FORBIDDEN | 別オリジンからのリクエスト |
| 403 | INVALID_CURRENT_PASSWORD | 現在のパスワードが正しくない |

**処理ルール**

- 新しいパスワードは8文字以上で、英大文字・英小文字・数字を含む。
- 変更と同時に、現在のセッション以外の全セッションを無効化する。現在のセッションは維持される。

### USER-04：DELETE `/api/users/me`

**概要**

ログイン中のユーザーのアカウントを論理削除し、全セッションを無効化する。

**レスポンス例：200 OK**

```json
{
  "ok": true
}
```

レスポンスでセッションCookieを削除する。

**エラーレスポンス**

| ステータス | code | 条件 |
|---|---|---|
| 401 | UNAUTHORIZED | 未ログイン、またはセッションが無効 |
| 403 | FORBIDDEN | 別オリジンからのリクエスト |
| 409 | HAS_FUTURE_RESERVATIONS | 終了時刻が現在より後の、確定中（RESERVED）の予約がある |
| 409 | LAST_ADMIN | 最後の管理者を削除しようとした |

**処理ルール**

- 削除は論理削除（`deleted_at` を設定）。削除済みユーザーのメールアドレスは再利用でき、同じアドレスでの再登録やメールアドレス変更が可能。
- 管理者の集合を行ロックしてから判定し、同時削除で管理者が0人になることを防ぐ。

---

## 4. 共通レスポンス・エラー設計

### 4-1. 成功レスポンス

成功時は処理内容に応じたHTTPステータスを返す。

| ステータス | 用途 |
|---|---|
| 200 OK | 取得・更新・キャンセル成功 |
| 201 Created | 新規登録成功 |
| 204 No Content | レスポンスボディなしの削除成功 |

### 4-2. エラーレスポンス形式

```json
{
  "error": {
    "code": "RESERVATION_CONFLICT",
    "message": "指定された時間帯は既に予約されています"
  }
}
```

### 4-3. 共通エラーコード

| HTTP | code | 説明 |
|---|---|---|
| 400 | VALIDATION_ERROR | 入力値不正 |
| 401 | UNAUTHORIZED | 未認証 |
| 403 | FORBIDDEN | 権限不足 |
| 404 | NOT_FOUND | 対象データなし |
| 409 | CONFLICT | データ競合・重複 |
| 500 | INTERNAL_SERVER_ERROR | サーバー内部エラー |

---

## 5. セキュリティ方針

- 認証が必要なAPIはセッションを検証する。
- ADMIN専用APIはサーバー側でroleを確認する。
- userIdをリクエストから信用せず、セッションから取得する。
- 他人の予約にアクセスできないようにする。
- パスワードをレスポンスに含めない。
- パスワードは安全なハッシュアルゴリズムで保存する。
- CookieにはHttpOnly、Secure、SameSiteを適切に設定する。
- Cookie認証を採用する場合、CSRF対策を行う。
- SQLはパラメータ化クエリを利用する。
- 入力値のバリデーションをバックエンドで実施する。

---

## 6. APIとトランザクション設計の対応

| API | トランザクション |
|---|---|
| POST /api/reservations | 予約登録 |
| PATCH /api/reservations/:id/cancel | 予約キャンセル |
| POST /api/rooms/:id/availability/batch | 利用可能時間一括登録 |
| PATCH /api/availabilities/:id | 利用可能時間変更 |
| DELETE /api/availabilities/:id | 利用可能時間削除 |
| PATCH /api/rooms/:id/status | 会議室利用停止・再開 |
| DELETE /api/rooms/:id | 会議室論理削除 |
| DELETE /api/users/me | ユーザー論理削除 |
| PATCH /api/admin/users/:userId/role | ユーザー権限変更 |
