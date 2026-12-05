# TRENZO Media & Asset Folder Structure

All manual uploads from the Admin Panel are saved automatically into **Supabase Storage** using this exact hierarchy:

```text
assets / Supabase Storage Buckets
├── brands/                                  (Bucket: trenzo-brands)
│   └── <brand-slug>/
│       └── <timestamp>-<uuid>.<ext>
│
└── products/                                (Bucket: trenzo-products)
    └── <brand-slug>/                        (falls back to "unbranded" if Generic)
        └── <category-slug>/                 (falls back to "uncategorized")
            └── <product-slug>/
                └── <timestamp>-<uuid>.<ext>
```

* Configured in `src/pages/BrandsPage.jsx`, `src/pages/ProductFormPage.jsx`, and `src/lib/storage.js`.
* Whenever you add a Brand or Product manually in the Admin Panel, Supabase Storage automatically creates the nested `<brand-slug>/<category-slug>/<product-slug>/` folders on upload.
