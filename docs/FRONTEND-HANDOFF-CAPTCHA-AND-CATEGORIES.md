# Frontend handoff: Captcha and backend categories

This file lists the backend changes the frontend needs to make. There are two:

1. **Cloudflare Turnstile captcha** on login and company registration.
2. **The category catalogue now comes from the backend.** Admins manage it in Admin → Categories; everything else reads the same data.

Base URL: `http://localhost:5001/api/v1`. The response envelope and error format are the same as before (see [API.md](API.md#1-basics)).

---

## Part 1: Cloudflare Turnstile captcha

### What changed

`POST /auth/login` and `POST /auth/company-registration` now **require** a new body field, `IdentityToken`. It holds the token from the Cloudflare Turnstile widget.

| Field | Rules |
|---|---|
| `IdentityToken` | Required string, max 2048. The token the Turnstile widget gives you |

If the field is missing or empty, the response is `400 VALIDATION_ERROR` with `field: "IdentityToken"`.

### Frontend steps

1. **Get the site key.** Ask the backend team for the Turnstile **site key** (the public key) of the widget whose secret key the backend uses. They must be from the same Cloudflare widget, and the widget's hostnames must include the frontend's domain (and `localhost` for local work).
2. **Load the script once**, for example in `index.html`:

   ```html
   <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
   ```

3. **Render the widget** on the login page and on the final step of the registration wizard:

   ```ts
   const widgetId = window.turnstile.render('#turnstile', {
     sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
     callback: (token: string) => setIdentityToken(token),
     'expired-callback': () => setIdentityToken(''),
     'error-callback': () => setIdentityToken(''),
   });
   ```

4. **Send the token** in the body. Keep the submit button disabled until there is a token.

   ```json
   { "email": "asha@halden.example", "password": "StrongPass#1", "IdentityToken": "<token>" }
   ```

   For registration, add `"IdentityToken": "<token>"` at the top level of the existing body, next to `contact`, `org`, `requirements` and `policyVersion`.

5. **Reset the widget after every attempt**, whether it succeeded or failed: `window.turnstile.reset(widgetId)`. Each token works only **once** and expires after about **5 minutes**.

### New errors

| HTTP | `code` | Message | What to do |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | `details[].field = "IdentityToken"` | No token was sent. Wait for the widget before submitting |
| 403 | `CAPTCHA_FAILED` | `Verification failed. Please try again.` | Token invalid, expired or already used. Reset the widget, keep the form values, let the user retry |
| 503 | `CAPTCHA_UNAVAILABLE` | `This is unavailable right now. Please try again shortly.` | The token couldn't be checked. Reset the widget, keep the form values, ask the user to retry |

The token is checked **before** the email and password, so a wrong password still returns `401 INVALID_CREDENTIALS` as before, but only after the captcha passes.

---

## Part 2: Categories from the backend

### What changed

- Categories and subcategories are stored in the backend database. It was seeded with the exact frontend seed (`buildCategorySeed()`): 45 categories and 450 subcategories, with the **same IDs, slugs, names, icons, descriptions, SEO fields and order**. Seeded IDs such as `cat-01` and `cat-01-sub-01` are unchanged.
- New categories and subcategories created by admins get **UUID** IDs.
- The browser-local catalogue (localStorage) should no longer be used as the source of truth, not even as a fallback.

### Endpoints

| Method | Path | Access | Success | `data` |
|---|---|---|---|---|
| `GET` | `/categories` | Public, no token | `200` | `{ categories: CategoryWithSubcategories[] }`, active only |
| `GET` | `/admin/categories` | Platform admin | `200` | `{ categories: CategoryWithSubcategories[] }`, active and inactive |
| `POST` | `/admin/categories` | Platform admin | `201` | `Category` |
| `PATCH` | `/admin/categories/:categoryId` | Platform admin | `200` | `Category` |
| `POST` | `/admin/categories/:categoryId/subcategories` | Platform admin | `201` | `Subcategory` |
| `PATCH` | `/admin/categories/:categoryId/subcategories/:subcategoryId` | Platform admin | `200` | `Subcategory` |

Admin routes need `Authorization: Bearer <accessToken>` from a platform admin. Other users get `403 FORBIDDEN`.

### Where each screen gets its data

| Screen | Call |
|---|---|
| Public navigation, category search, category list | `GET /categories` |
| Category detail page `/categories/:slug` | Find the category by `slug` in `GET /categories`. If it isn't there (inactive or unknown), show "not found" |
| Registration wizard and "new request" form pickers | `GET /categories` |
| Admin → Categories editor | `GET /admin/categories` plus the POST/PATCH routes |

### Reading the catalogue

- The whole tree comes back in one response, with no pagination. Search and filter locally.
- It's already sorted: categories, and the subcategories inside each one, by `order`, then `name`, then `id`. Don't re-sort.
- **Public list:** inactive categories (with all their subcategories) and inactive subcategories are left out. A category with no active subcategories still comes back, with `subcategories: []`.
- **Admin list:** every row, with an `active` flag on each.
- Responses aren't cached (`Cache-Control: no-store`), so a refetch after a write always shows the new state.

```json
{
  "success": true,
  "message": "Categories fetched",
  "data": {
    "categories": [
      {
        "id": "cat-01",
        "slug": "corporate-strategy-business-advisory",
        "name": "Corporate Strategy & Business Advisory",
        "description": "Independent advisors supporting strategy, planning, expansion, and corporate transactions.",
        "icon": "strategy",
        "order": 1,
        "active": true,
        "seoTitle": "Corporate Strategy & Business Advisory — Find Specialists | Nexora",
        "seoDescription": "Independent advisors supporting strategy, planning, expansion, and corporate transactions.",
        "subcategories": [
          {
            "id": "cat-01-sub-01",
            "categoryId": "cat-01",
            "slug": "corporate-strategy",
            "name": "Corporate Strategy",
            "description": "",
            "order": 1,
            "active": true
          }
        ]
      }
    ]
  }
}
```

### Types

```ts
type Category = {
  id: string;            // "cat-01" or a UUID; never changes
  slug: string;          // set by the backend on create; never changes
  name: string;
  description: string;
  icon: string;          // key from src/lib/icons.tsx
  order: number;
  active: boolean;
  seoTitle: string;      // "<name> — Find Specialists | Nexora" on create; editable with PATCH
  seoDescription: string; // written SEO text for seeded categories, the description for new ones; not changed by description edits; editable with PATCH
};

type Subcategory = {
  id: string;
  categoryId: string;
  slug: string;
  name: string;
  description: string;   // "" when empty
  order: number;
  active: boolean;
};

type CategoryWithSubcategories = Category & { subcategories: Subcategory[] };
```

### Admin editor: writing

**Fields you can send**

| Field | Category | Subcategory |
|---|---|---|
| `name` | Required on create. 3-120 | Required on create. 3-120 |
| `description` | Required on create. 10-400 | Optional on create (defaults to `""`). 0-300; `""` clears it |
| `icon` | Required on create. One of the icon keys below | — |
| `order` | Required on create. Whole number ≥ 0 | Required on create. Whole number ≥ 0 |
| `active` | Required on create. Boolean | Required on create. Boolean |
| `seoTitle` | PATCH only. 1-200 | — |
| `seoDescription` | PATCH only. 1-1000 | — |

Allowed `icon` keys (the same as the frontend `ICONS` registry):

```text
accounting agriculture ai analytics automotive banking bpo branding cloud compliance construction
consulting cx digital-marketing ecommerce ehs energy engineering facilities finance franchise
fundraising healthcare hr insurance legal logistics manufacturing payments pharma pr procurement
realestate retail sales security social software strategy telecom trade training translation travel wealth
```

**Rules**

- **PATCH:** send only the fields that changed, at least one. `false`, `0` and `""` are fine.
- **Rejected with 400:** sending `null`, an empty body, unknown fields, or `id`, `categoryId`, `slug`. The backend sets those.
- **Reorder:** PATCH `{ "order": n }`.
- **Hide or show:** PATCH `{ "active": false }` or `{ "active": true }`. There is **no delete**.
  - Hiding a category does **not** change its subcategories' flags. Showing it again brings back only the subcategories that are still active.
  - Subcategories of a hidden category can still be edited.
- **Rename:** changes `name` and regenerates `seoTitle`, unless `seoTitle` is sent in the same PATCH. The **slug and public URL stay the same**.
- **Duplicate names** are allowed. The backend adds `-2`, `-3` to the slug.
- **Responses** contain the full saved record. Replace the matching row in your cached tree. A category response has **no `subcategories`**, so keep the children you already have when you replace it.
- **Moving subcategories:** not possible. `categoryId` comes from the URL.

**Example: create a category**

```http
POST /api/v1/admin/categories
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "name": "Supplier Operations", "description": "Specialists who improve supplier processes.", "icon": "procurement", "order": 46, "active": true }
```

Response `201`: `data` is the full `Category` (with backend-generated `id`, `slug`, `seoTitle`, `seoDescription`).

**Example: add a subcategory**

```http
POST /api/v1/admin/categories/<categoryId>/subcategories

{ "name": "Supplier Onboarding", "order": 1, "active": true }
```

Response `201`: `data` is the full `Subcategory`.

**Example: hide and move down**

```http
PATCH /api/v1/admin/categories/cat-02

{ "order": 3, "active": false }
```

**Admin errors**

| HTTP | `code` | When | What to do |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad field value, empty PATCH, unknown field, bad ID in the URL | Show `details[].message` on `details[].field`. A message with no `field` belongs to the whole form |
| 401 | `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_TOKEN` | Same as every protected route | Existing handling |
| 403 | `FORBIDDEN` | Not a platform admin | Show "not allowed" |
| 404 | `NOT_FOUND` | Category or subcategory doesn't exist, or the subcategory isn't under the category in the URL | Refetch `GET /admin/categories` |
| 409 | `CONFLICT` | Two admins created the same slug at the same moment | Retry |

Every admin change also appears in Admin → Activity (`GET /admin/activity`) as an internal event: `category_created`, `category_updated`, `subcategory_created` or `subcategory_updated`.

### Registration and new requests: what changed

`requirements[]` in `POST /auth/company-registration` and `POST /company/:orgId/requests` is now checked against the backend catalogue. **The payload shape doesn't change** (`policyVersion: "2026-11-01"` too).

| Selection | Rule now |
|---|---|
| Real `categoryId` | Must be an **active** category from `GET /categories` |
| Real `subcategoryId` | Must be an **active** subcategory **of that category** |
| `categoryId: "other"` | Same as before (`customCategory` required; `subcategoryId` must be `other` or `not-specified`) |
| `subcategoryId: "other"` | Same as before (`customSubcategory` required) |
| `subcategoryId: "not-specified"` | Same as before |

- Keep sending `categoryLabel` and `subcategoryLabel` as before. The backend now stores the **catalogue's current name**, not the label you send.
- If any choice is unknown, inactive or mismatched, **nothing is saved** (no account, company or brief) and you get:

  ```json
  {
    "success": false,
    "message": "Validation failed",
    "error": {
      "code": "VALIDATION_ERROR",
      "details": [
        { "field": "requirements.0.subcategoryId", "message": "Choose an available subcategory for this category." }
      ]
    }
  }
  ```

  The category version is `requirements.<index>.categoryId` with `Choose an available category.`

- **When that happens:** refetch `GET /categories`, show the message on that requirement's picker (the index is the position in `requirements[]`), and **keep the rest of the form**.
- **Drafts and local data:** drafts saved in the browser with IDs that aren't in the backend catalogue (categories created only in localStorage) can't be submitted. Ask the user to choose again from the shared list. Don't try to match by name.
- **Old briefs:** existing briefs keep their stored IDs and labels and still display as before.

---

## Checklist

**Captcha**
- [ ] Turnstile site key in the frontend env (`VITE_TURNSTILE_SITE_KEY`)
- [ ] Widget on login and on the registration submit step
- [ ] `IdentityToken` sent on `/auth/login` and `/auth/company-registration`
- [ ] Widget reset after every submit
- [ ] `CAPTCHA_FAILED` and `CAPTCHA_UNAVAILABLE` handled

**Categories**
- [ ] Public navigation, search, category pages and pickers use `GET /categories`
- [ ] Category detail looks up by `slug`; missing slug shows "not found"
- [ ] Admin → Categories uses `GET /admin/categories` plus the POST/PATCH routes, and refetches or replaces rows after each write
- [ ] No localStorage catalogue used as a source of truth or fallback
- [ ] `requirements.<index>.categoryId` / `subcategoryId` errors shown on the right picker, with a catalogue refetch and other values kept

More detail: [CATEGORIES.md](CATEGORIES.md) and [API.md](API.md).
