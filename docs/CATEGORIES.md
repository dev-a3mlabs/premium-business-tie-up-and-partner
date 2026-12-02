# Categories API

The category catalogue lives in the backend. Admins manage it in **Admin → Categories**. Public navigation, category pages, registration and new requirement forms all read the same catalogue.

All paths are relative to `/api/v1`. Responses use the normal envelope from [API.md](API.md#1-basics).

| Method | Path | Access | Success | `data` |
|---|---|---|---|---|
| `GET` | `/categories` | Public, no token | `200` | `{ categories: CategoryWithSubcategories[] }`, active only |
| `GET` | `/admin/categories` | Platform admin | `200` | `{ categories: CategoryWithSubcategories[] }`, all rows |
| `POST` | `/admin/categories` | Platform admin | `201` | `Category` |
| `PATCH` | `/admin/categories/:categoryId` | Platform admin | `200` | `Category` |
| `POST` | `/admin/categories/:categoryId/subcategories` | Platform admin | `201` | `Subcategory` |
| `PATCH` | `/admin/categories/:categoryId/subcategories/:subcategoryId` | Platform admin | `200` | `Subcategory` |

## Reading the catalogue

- Both lists return the whole tree with no pagination. Search locally.
- Categories, and the subcategories inside each category, are sorted by `order`, then `name` (case doesn't matter), then `id`.
- `GET /categories` leaves out inactive categories (and all their subcategories) and inactive subcategories. A category with no active subcategories still comes back, with `subcategories: []`.
- `GET /admin/categories` returns every row, active or not.
- Both send `Cache-Control: no-store`, so the next read after a write always shows the change.
- A category page `/categories/:slug` finds its category by `slug` in the public list.

```sh
curl "$BASE/categories"
```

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

## Records

### Category

| Field | Rules |
|---|---|
| `id` | Set by the server and never changes. Seeded rows use `cat-01` … `cat-45`; new rows get a UUID |
| `slug` | Set by the server from the name on create, unique across all categories, never changes |
| `name` | 3-120, trimmed |
| `description` | 10-400, trimmed |
| `icon` | One of the frontend icon keys: `accounting agriculture ai analytics automotive banking bpo branding cloud compliance construction consulting cx digital-marketing ecommerce ehs energy engineering facilities finance franchise fundraising healthcare hr insurance legal logistics manufacturing payments pharma pr procurement realestate retail sales security social software strategy telecom trade training translation travel wealth` |
| `order` | Whole number, 0 or more. Smaller comes first; ties are allowed |
| `active` | `false` hides the category and its subcategories from the public list and from new submissions |
| `seoTitle` | Set by the server on create: `<name> — Find Specialists \| Nexora`. Editable with PATCH, 1-200 |
| `seoDescription` | Set by the server on create. Seeded categories have written SEO text (can be several sentences); a new category starts with its `description`. Editing `description` later does not change it. Editable with PATCH, 1-1000 |

`CategoryWithSubcategories` is a `Category` plus `subcategories: Subcategory[]`.

### Subcategory

| Field | Rules |
|---|---|
| `id` | Set by the server and never changes (`cat-01-sub-01` for seeded rows, a UUID for new ones) |
| `categoryId` | The parent from the URL. Never changes; subcategories can't move |
| `slug` | Set by the server from the name on create, unique within the parent, never changes |
| `name` | 3-120, trimmed |
| `description` | 0-300, trimmed. Optional on create (defaults to `""`); `""` clears it |
| `order` | Whole number, 0 or more, among its siblings |
| `active` | The subcategory's own flag. It is only public when its category is active too |

## Writing

- **Create category:** needs `name`, `description`, `icon`, `order`, `active`.
- **Create subcategory:** needs `name`, `order`, `active`; `description` is optional.
- **PATCH:** send only the fields to change, at least one. `false`, `0` and `""` are real values. `null`, unknown fields, and `id`, `categoryId` or `slug` return `400 VALIDATION_ERROR`. A category PATCH also accepts `seoTitle` and `seoDescription`.
- Every create and update returns the whole saved record. A category response has no `subcategories`, so keep the children you already have when you replace it in the tree.
- **Slugs:** made from the name (lowercase, every run of other characters becomes `-`). If it's taken, `-2`, `-3`, … is added. Two categories may share a display name.
- **Rename:** updates `name` and regenerates `seoTitle`, unless `seoTitle` is sent in the same PATCH. The `slug` and URL stay the same, and briefs already submitted keep their old labels.
- **Hide or show:** `PATCH { "active": false }` or `{ "active": true }`. Hiding a category doesn't change its subcategories' flags, so showing it again brings back only the subcategories that are still active. Subcategories under a hidden category can still be edited.
- **No deleting:** IDs and slugs are never reused.
- **Audit:** every write is recorded in `GET /admin/activity` as an internal event (`category_created`, `category_updated`, `subcategory_created`, `subcategory_updated`) with the admin, the IDs and the changed fields.

```sh
curl -X POST "$BASE/admin/categories" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "name": "Supplier Operations", "description": "Specialists who improve supplier processes.", "icon": "procurement", "order": 46, "active": true }'
```

**201 Created**

```json
{
  "success": true,
  "message": "Category created",
  "data": {
    "id": "6c37b282-904d-4197-9494-ad3024344f0d",
    "slug": "supplier-operations",
    "name": "Supplier Operations",
    "description": "Specialists who improve supplier processes.",
    "icon": "procurement",
    "order": 46,
    "active": true,
    "seoTitle": "Supplier Operations — Find Specialists | Nexora",
    "seoDescription": "Specialists who improve supplier processes."
  }
}
```

```sh
curl -X POST "$BASE/admin/categories/6c37b282-904d-4197-9494-ad3024344f0d/subcategories" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "name": "Supplier Onboarding", "order": 1, "active": true }'
```

**201 Created**

```json
{
  "success": true,
  "message": "Subcategory created",
  "data": {
    "id": "23acda3e-1e68-4deb-94b1-26dc43c8341b",
    "categoryId": "6c37b282-904d-4197-9494-ad3024344f0d",
    "slug": "supplier-onboarding",
    "name": "Supplier Onboarding",
    "description": "",
    "order": 1,
    "active": true
  }
}
```

To rename, reorder or hide, send only the change, for example `PATCH /admin/categories/cat-02` with `{ "order": 3, "active": false }`.

## Errors

| HTTP | `code` | When |
|---|---|---|
| 400 | `INVALID_JSON` | Body isn't valid JSON |
| 400 | `VALIDATION_ERROR` | Bad ID in the URL (must match `^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$`), bad field value, empty PATCH or unknown field |
| 401 | `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_TOKEN` | Admin routes, same rules as every protected route |
| 403 | `FORBIDDEN` | Signed in but not a platform admin |
| 404 | `NOT_FOUND` | Category or subcategory doesn't exist, or the subcategory belongs to a different category than the one in the URL |
| 409 | `CONFLICT` | Two admins created the same slug at the same moment; retry |

```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [{ "field": "order", "message": "Enter a non-negative whole number." }]
  }
}
```

## Requirement submissions

`POST /auth/company-registration` and `POST /company/:orgId/requests` check every `requirements[]` entry against the catalogue. See [Requirement fields](API.md#requirement-fields).

- A real `categoryId` must be an active category. A real `subcategoryId` must be an active subcategory of that category.
- `other` and `not-specified` work as before.
- Stored labels come from the catalogue at submission time, not from `categoryLabel` / `subcategoryLabel` in the body.
- Any bad choice saves nothing and returns `400 VALIDATION_ERROR`, for example `{ "field": "requirements.0.subcategoryId", "message": "Choose an available subcategory for this category." }`. Refetch `GET /categories` and keep the rest of the form.

## Seed

`npm run db:seed` loads `prisma/data/categories.json` (45 categories, 450 subcategories, exported from the frontend's `buildCategorySeed()`). It only inserts IDs that aren't in the database yet, so running it again never duplicates rows or undoes admin edits. If a seeded slug clashes with an existing row, the seed fails with an error.
