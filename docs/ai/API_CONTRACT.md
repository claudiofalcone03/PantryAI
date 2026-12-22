# PantryAI — REST API v1 Contract

Questo documento definisce il contratto canonico degli endpoint server-side (`/api/v1/*` e route operative) condiviso tra la **PWA Next.js** e la futura app nativa **iOS Swift / SwiftUI**.

---

## 1. Autenticazione e Sicurezza

- Ogni endpoint `/api/v1/*` e `/api/notifications/test` richiede un **Firebase ID Token** valido nell'header:
  ```http
  Authorization: Bearer <firebase-id-token>
  ```
- Validazione eseguita lato server in **tutti** gli ambienti (dev e prod) tramite `verifyFirebaseBearerToken` (`adminAuth.verifyIdToken`).
- L'`uid` dell'utente è derivato **esclusivamente** dal token verificato, mai dal body HTTP.
- `/api/cron/check-expirations` è **fail-closed**: richiede `Authorization: Bearer <CRON_SECRET>` e non espone mai `email` o `userId` nella risposta JSON.
- `/api/mcp` usa token personali opachi `pantry_mcp_*` verificati tramite hash **SHA-256** su `mcpTokens/{tokenHash}` (mai salvati in chiaro in produzione).
- Le chiavi server (`GEMINI_API_KEY`) non sono mai restituite al client; Gemini Live usa **Ephemeral Tokens** (`v1alpha/auth_tokens` → `BidiGenerateContentConstrained?access_token=...`).

---

## 2. Envelope JSON Uniforme (Swift `Codable`-friendly)

Tutte le risposte `/api/v1/*` rispettano questo envelope:

### Successo (`2xx`)
```json
{
  "ok": true,
  "data": { }
}
```

### Errore (`4xx` / `5xx`)
```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Parametri della richiesta non validi.",
    "details": {}
  }
}
```

### Mapping Swift `Codable` consigliato
```swift
struct ApiEnvelope<T: Decodable>: Decodable {
    let ok: Bool
    let data: T?
    let error: ApiErrorPayload?
}

struct ApiErrorPayload: Decodable, Error {
    let code: String
    let message: String
}
```

### Codici di errore standard
| HTTP | `error.code` | Significato |
|---|---|---|
| `400` | `INVALID_JSON` | Body non parsabile come JSON |
| `400` | `VALIDATION_ERROR` | Payload non conforme allo schema Zod |
| `401` | `UNAUTHORIZED` / `INVALID_TOKEN` | Header `Authorization` assente o ID token non valido/scaduto |
| `403` | `FORBIDDEN` | Utente autenticato ma non membro/owner della risorsa |
| `404` | `NOT_FOUND` | Dispensa, codice invito o membro inesistente |
| `500` | `INTERNAL_ERROR` | Errore interno server non gestito |

CORS preflight (`OPTIONS`) è gestito su tutte le route con status `204`.

---

## 3. Catalogo Endpoint

### 3.1 Gestione Dispense (privilegiate via Admin SDK)
| Metodo | Path | Body / Params | `data` restituito |
|---|---|---|---|
| `POST` | `/api/v1/pantries/join` | `{ inviteCode: string (4..16), displayName?: string }` | Dettaglio dispensa/membership aggiunta |
| `DELETE` | `/api/v1/pantries/[pantryId]` | Path `pantryId` (solo owner) | `{ deleted: true, pantryId }` |
| `POST` | `/api/v1/pantries/[pantryId]/members/remove` | `{ memberId: string }` (solo owner) | `{ removed: true, pantryId, memberId }` |
| `PATCH` | `/api/v1/pantries/[pantryId]/members/role` | `{ memberId: string, role: "owner" \| "editor" }` (solo owner; trasferimento atomico `pantryOwnerId`) | `{ updated: true, pantryId, memberId, role }` |

### 3.2 AI Genkit & Gemini Live
| Metodo | Path | Body principale | `data` restituito |
|---|---|---|---|
| `POST` | `/api/v1/ai/vision` | `{ base64Image: string, pantryCategories?: string[] }` (MIME whitelist, blocco SSRF, max 4.5 MB) | Risultato `analyzeImageProductsFlow` |
| `POST` | `/api/v1/ai/voice-dictation` | `{ audioBase64, mimeType?, contextMode?, pantryCategories?, existingProducts? }` (blocco SSRF, max 15 MB) | Risultato `voiceDictationParserFlow` |
| `POST` | `/api/v1/ai/copilot` | `{ mode?: "copilot" \| "memory", message, history?, context?, userDietaryContext? }` | Risultato `pantryCopilotFlow` o `memorySpecialistFlow` |
| `POST` | `/api/v1/ai/recipes` | Discriminated union su `action`: `"expiration" \| "ingredients" \| "chat" \| "extract" \| "instructions"` (+ `userDietaryContext`) | `{ text }` o oggetto ricetta/istruzioni |
| `POST` | `/api/v1/ai/meal-plan` | Discriminated union su `action`: `"weekly" \| "single"` (+ `userDietaryContext`) | Piano settimanale o suggerimento singolo |
| `POST` | `/api/v1/ai/live-token` | Nessun body richiesto | Sessione efimera Gemini Live (`wsUrl` con `access_token`, modello, scadenza) |

### 3.3 Token MCP
| Metodo | Path | Auth | `data` restituito |
|---|---|---|---|
| `GET` | `/api/v1/mcp/token` | Bearer Firebase ID Token | Stato token corrente (senza segreto in chiaro: `hasToken`, `prefix`, `createdAt`) |
| `POST` | `/api/v1/mcp/token` | Bearer Firebase ID Token | Nuovo token generato (restituito una sola volta) + metadata; salva solo hash SHA-256 in `mcpTokens/{tokenHash}` |
| `DELETE` | `/api/v1/mcp/token` | Bearer Firebase ID Token | `{ revoked: true }` |

### 3.4 Notifiche & Cron
| Metodo | Path | Auth | Note |
|---|---|---|---|
| `POST` | `/api/v1/notifications/test` | Bearer Firebase ID Token | Body opzionale `{ title?, message? }`; alias legacy `/api/notifications/test` ri-esporta `OPTIONS` e `POST` da v1 |
| `GET` | `/api/cron/check-expirations` | `Bearer ${CRON_SECRET}` (fail-closed) | Schedulato in `vercel.json` (`0 8 * * *`, `Europe/Rome`); nessun `email`/`userId` nella risposta |

### 3.5 Telemetria & MCP
| Metodo | Path | Auth | Note |
|---|---|---|---|
| `POST` | `/api/log-performance` | Bearer Firebase ID Token in produzione quando abilitato | Timestamp generato solo lato server, sanitizzazione CSV contro formula injection |
| `GET/POST/OPTIONS` | `/api/mcp` | `Bearer pantry_mcp_*` | JSON-RPC 2.0: 31 tool canonici, `resources/list`, `resources/read`, `prompts/list`, `prompts/get`, `204` per `notifications/*` |

---

## 4. Schema Firestore Canonico (Client Web & iOS)

Le operazioni CRUD real-time/offline avvengono direttamente su Cloud Firestore usando:
- **Web**: `persistentLocalCache` nativo (single-layer, nessuna cache IndexedDB custom).
- **iOS**: persistence offline nativa di FirebaseFirestore SDK.
- **Campi critici v2**:
  - `/pantries/{pantryId}`: include `pantryMemberIds: string[]` (richiesto dalle rules e dalle query `array-contains`).
  - `/products/{productId}`: include `isOpened?: boolean | null`; quando `productQuantity <= 0`, azzerare tutte le scadenze e i flag `isOpened` / `isFrozen`.
  - `/mcpTokens/{tokenHash}`: collezione privata server-only (inaccessibile dai client via rules).
  - Date `YYYY-MM-DD`: interpretate a **mezzogiorno locale** (mai UTC midnight).
