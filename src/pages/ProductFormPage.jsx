import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Star, Trash2, Upload } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { calculateDiscountPercent, formatINR, slugify } from '../lib/formatters';
import { validateProductInput, validateVariantInput } from '../lib/validators';
import {
  applySpecificationTemplate,
  getSpecificationTemplateForCategory,
} from '../lib/categorySpecifications';
import { deleteStorageObject, uploadPublicAsset } from '../lib/storage';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const INITIAL_PRODUCT = {
  title: '',
  slug: '',
  sku: '',
  barcode: '',
  summary: '',
  description: '',
  category_id: '',
  subcategory_id: '',
  brand_id: '',
  seller_id: '',
  is_platform_owned: true,
  tax_category_id: '',
  mrp: '',
  selling_price: '',
  weight_grams: '',
  status: 'draft',
  moderation_status: 'approved',
  is_featured: false,
  is_returnable: true,
  return_window_days_override: '',
  specifications: [],
};

function sanitizeSpecifications(rows) {
  return (rows || [])
    .map((r) => ({ key: String(r?.key || '').trim(), value: String(r?.value || '').trim() }))
    .filter((r) => r.key && r.value);
}

function omitSpecifications(obj) {
  const copy = { ...obj };
  delete copy.specifications;
  return copy;
}

export function ProductFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState(INITIAL_PRODUCT);
  const [formErrors, setFormErrors] = useState({});

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [taxCategories, setTaxCategories] = useState([]);
  const [attributes, setAttributes] = useState([]);

  const [images, setImages] = useState([]);
  const [uploadVariantId, setUploadVariantId] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [variants, setVariants] = useState([]);
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [variantForm, setVariantForm] = useState({
    id: null,
    variant_name: '',
    sku: '',
    barcode: '',
    mrp: '',
    selling_price: '',
    is_default: false,
    is_active: true,
    attributeSelections: {},
    specifications: [],
  });
  const [variantErrors, setVariantErrors] = useState({});

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [catRes, brandRes, sellerRes, taxRes, attrRes] = await Promise.all([
        supabase.from('categories').select('id, parent_id, name').eq('is_archived', false).order('display_order'),
        supabase.from('brands').select('id, name').eq('is_archived', false).order('name'),
        supabase.from('sellers').select('id, business_name').order('business_name'),
        supabase.from('tax_categories').select('id, name, hsn_sac_code').eq('is_active', true).order('name'),
        supabase.from('attributes').select('id, name, code, attribute_options(*), category_attributes(category_id)').eq('is_active', true),
      ]);

      if (catRes.error) throw catRes.error;
      setCategories(catRes.data || []);
      setBrands(brandRes.data || []);
      setSellers(sellerRes.data || []);
      setTaxCategories(taxRes.data || []);
      setAttributes(attrRes.data || []);

      if (!isNew) {
        const [{ data: prod, error: pErr }, { data: imgRows, error: iErr }, { data: varRows, error: vErr }] =
          await Promise.all([
            supabase.from('products').select('*').eq('id', id).single(),
            supabase.from('product_images').select('*').eq('product_id', id).order('sort_order'),
            supabase
              .from('product_variants')
              .select('*, variant_attribute_values(attribute_id, attribute_option_id, custom_value)')
              .eq('product_id', id)
              .eq('is_archived', false)
              .order('created_at'),
          ]);
        if (pErr) throw pErr;
        if (iErr) throw iErr;
        if (vErr) throw vErr;

        setForm({
          title: prod.title || '',
          slug: prod.slug || '',
          sku: prod.sku || '',
          barcode: prod.barcode || '',
          summary: prod.summary || '',
          description: prod.description || '',
          category_id: prod.category_id || '',
          subcategory_id: prod.subcategory_id || '',
          brand_id: prod.brand_id || '',
          seller_id: prod.seller_id || '',
          is_platform_owned: Boolean(prod.is_platform_owned),
          tax_category_id: prod.tax_category_id || '',
          mrp: prod.mrp ?? '',
          selling_price: prod.selling_price ?? '',
          weight_grams: prod.weight_grams ?? '',
          status: prod.status || 'draft',
          moderation_status: prod.moderation_status || 'approved',
          is_featured: Boolean(prod.is_featured),
          is_returnable: prod.is_returnable !== false,
          return_window_days_override: prod.return_window_days_override ?? '',
          specifications: Array.isArray(prod.specifications) ? prod.specifications : [],
        });
        setImages(imgRows || []);
        setVariants(varRows || []);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, isNew]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const rootCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const subcategories = useMemo(
    () => categories.filter((c) => c.parent_id && c.parent_id === form.category_id),
    [categories, form.category_id]
  );

  const selectedCategoryName = useMemo(
    () => categories.find((c) => c.id === form.category_id)?.name || '',
    [categories, form.category_id]
  );

  const selectedSubcategoryName = useMemo(
    () => categories.find((c) => c.id === form.subcategory_id)?.name || '',
    [categories, form.subcategory_id]
  );

  const activeSpecTemplate = useMemo(
    () =>
      getSpecificationTemplateForCategory({
        categoryName: selectedCategoryName,
        subcategoryName: selectedSubcategoryName,
        productTitle: form.title,
      }),
    [selectedCategoryName, selectedSubcategoryName, form.title]
  );

  const specPlaceholderMap = useMemo(() => {
    const map = {};
    for (const item of activeSpecTemplate) {
      map[item.key.toLowerCase()] = item.placeholder;
    }
    return map;
  }, [activeSpecTemplate]);

  const handleCategoryChange = (nextCategoryId, nextSubcategoryId = '') => {
    const catName = categories.find((c) => c.id === nextCategoryId)?.name || '';
    const subName = categories.find((c) => c.id === nextSubcategoryId)?.name || '';
    const template = getSpecificationTemplateForCategory({
      categoryName: catName,
      subcategoryName: subName,
      productTitle: form.title,
    });
    setForm((prev) => ({
      ...prev,
      category_id: nextCategoryId,
      subcategory_id: nextSubcategoryId,
      specifications: applySpecificationTemplate(prev.specifications, template),
    }));
  };

  // Show attributes mapped to the product's category/subcategory, or all attributes if none mapped yet.
  const applicableAttributes = useMemo(() => {
    const mapped = attributes.filter((a) =>
      (a.category_attributes || []).some(
        (ca) => ca.category_id === form.category_id || ca.category_id === form.subcategory_id
      )
    );
    return mapped.length > 0 ? mapped : attributes;
  }, [attributes, form.category_id, form.subcategory_id]);

  const discountPct = calculateDiscountPercent(form.mrp, form.selling_price);

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    const errs = validateProductInput(form);
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const cleanSpecs = sanitizeSpecifications(form.specifications);
      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug),
        sku: form.sku.trim() || null,
        barcode: form.barcode.trim() || null,
        summary: form.summary.trim() || null,
        description: form.description.trim() || null,
        category_id: form.category_id,
        subcategory_id: form.subcategory_id || null,
        brand_id: form.brand_id || null,
        seller_id: form.is_platform_owned ? null : form.seller_id || null,
        is_platform_owned: Boolean(form.is_platform_owned),
        tax_category_id: form.tax_category_id || null,
        currency: 'INR',
        mrp: Number(form.mrp),
        selling_price: Number(form.selling_price),
        weight_grams: form.weight_grams !== '' ? Number(form.weight_grams) : null,
        status: form.status,
        moderation_status: form.moderation_status,
        is_featured: Boolean(form.is_featured),
        is_returnable: Boolean(form.is_returnable),
        return_window_days_override:
          form.return_window_days_override !== '' ? Number(form.return_window_days_override) : null,
        specifications: cleanSpecs,
        updated_by: user?.id || null,
      };

      if (isNew) {
        let insRes = await supabase
          .from('products')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();

        if (insRes.error && String(insRes.error.message || '').includes('specifications')) {
          const fallbackPayload = omitSpecifications(payload);
          insRes = await supabase
            .from('products')
            .insert({ ...fallbackPayload, created_by: user?.id || null })
            .select('id')
            .single();
          if (!insRes.error && cleanSpecs.length > 0) {
            toast.info('Execute database_phase3_migration.sql to save structured product specifications.');
          }
        }
        if (insRes.error) throw insRes.error;
        const created = insRes.data;

        // Ensure single-SKU products without custom variants still have a default variant for Inventory & Checkout
        const defaultSku = (payload.sku || slugify(payload.slug).toUpperCase().slice(0, 28)) + '-STD';
        await supabase.from('product_variants').insert({
          product_id: created.id,
          variant_name: 'Standard',
          sku: defaultSku,
          is_default: true,
          is_active: true,
        });

        await recordAdminActivity('product.created', 'product', created.id, { title: payload.title });
        toast.success('Product created', 'Default SKU variant created. Add images or extra variants below.');
        navigate(`/admin/products/${created.id}`, { replace: true });
      } else {
        let updRes = await supabase.from('products').update(payload).eq('id', id);
        if (updRes.error && String(updRes.error.message || '').includes('specifications')) {
          const fallbackPayload = omitSpecifications(payload);
          updRes = await supabase.from('products').update(fallbackPayload).eq('id', id);
          if (!updRes.error && cleanSpecs.length > 0) {
            toast.info('Execute database_phase3_migration.sql to save structured product specifications.');
          }
        }
        if (updRes.error) throw updRes.error;
        await recordAdminActivity('product.updated', 'product', id, { title: payload.title });
        toast.success('Product saved');
        loadAll();
      }
    } catch (err) {
      toast.error('Unable to save product', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || isNew) return;
    setUploadingImage(true);
    try {
      const selectedBrandName = brands.find((b) => b.id === form.brand_id)?.name || '';
      const brandFolder = slugify(selectedBrandName) || 'unbranded';
      const categoryFolder = slugify(selectedCategoryName) || 'uncategorized';
      const productFolder = slugify(form.slug || form.title) || id;
      const uploadFolder = `products/${brandFolder}/${categoryFolder}/${productFolder}`;

      let nextOrder = images.length;
      for (const file of files) {
        const uploaded = await uploadPublicAsset({
          bucket: 'trenzo-products',
          folder: uploadFolder,
          file,
        });
        const isFirst = images.length === 0 && nextOrder === 0;
        const { error: insErr } = await supabase.from('product_images').insert({
          product_id: id,
          variant_id: uploadVariantId || null,
          storage_bucket: uploaded.bucket,
          storage_path: uploaded.path,
          public_url: uploaded.publicUrl,
          alt_text: form.title || file.name,
          mime_type: uploaded.mimeType,
          file_size_bytes: uploaded.fileSizeBytes,
          sort_order: nextOrder,
          is_primary: isFirst,
        });
        if (insErr) throw insErr;
        nextOrder += 1;
      }
      await recordAdminActivity('product.images_uploaded', 'product', id, { count: files.length });
      toast.success('Images uploaded');
      loadAll();
    } catch (err) {
      toast.error('Image upload failed', getErrorMessage(err));
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSetPrimaryImage = async (img) => {
    try {
      await supabase.from('product_images').update({ is_primary: false }).eq('product_id', id);
      const { error: err } = await supabase
        .from('product_images')
        .update({ is_primary: true })
        .eq('id', img.id);
      if (err) throw err;
      toast.success('Primary image updated');
      loadAll();
    } catch (err) {
      toast.error('Failed to update primary image', getErrorMessage(err));
    }
  };

  const handleAssignImageVariant = async (img, nextVariantId) => {
    try {
      const { error: err } = await supabase
        .from('product_images')
        .update({ variant_id: nextVariantId || null })
        .eq('id', img.id);
      if (err) throw err;
      toast.success('Image variant updated');
      loadAll();
    } catch (err) {
      toast.error('Failed to assign image variant', getErrorMessage(err));
    }
  };

  const handleDeleteImage = async (img) => {
    try {
      const { error: dbErr } = await supabase.from('product_images').delete().eq('id', img.id);
      if (dbErr) throw dbErr;
      const { error: storageErr } = await deleteStorageObject(img.storage_bucket, img.storage_path);
      if (storageErr) {
        toast.info('Image record deleted; storage cleanup queued/warned', storageErr.message);
      } else {
        toast.success('Image removed');
      }
      loadAll();
    } catch (err) {
      toast.error('Delete image failed', getErrorMessage(err));
    }
  };

  const openVariantModal = (variant = null) => {
    if (variant) {
      const selections = {};
      for (const vav of variant.variant_attribute_values || []) {
        selections[vav.attribute_id] = vav.attribute_option_id || '';
      }
      setVariantForm({
        id: variant.id,
        variant_name: variant.variant_name,
        sku: variant.sku,
        barcode: variant.barcode || '',
        mrp: variant.mrp ?? '',
        selling_price: variant.selling_price ?? '',
        is_default: variant.is_default,
        is_active: variant.is_active,
        attributeSelections: selections,
        specifications: Array.isArray(variant.specifications) ? variant.specifications : [],
      });
    } else {
      setVariantForm({
        id: null,
        variant_name: '',
        sku: form.sku ? `${form.sku}-V${variants.length + 1}` : '',
        barcode: '',
        mrp: '',
        selling_price: '',
        is_default: variants.length === 0,
        is_active: true,
        attributeSelections: {},
        specifications: [],
      });
    }
    setVariantErrors({});
    setVariantModalOpen(true);
  };

  const handleSaveVariant = async (e) => {
    e.preventDefault();
    const errs = validateVariantInput(variantForm);
    setVariantErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const cleanVarSpecs = sanitizeSpecifications(variantForm.specifications);
      const payload = {
        product_id: id,
        variant_name: variantForm.variant_name.trim(),
        sku: variantForm.sku.trim(),
        barcode: variantForm.barcode.trim() || null,
        mrp: variantForm.mrp !== '' ? Number(variantForm.mrp) : null,
        selling_price: variantForm.selling_price !== '' ? Number(variantForm.selling_price) : null,
        is_default: Boolean(variantForm.is_default),
        is_active: Boolean(variantForm.is_active),
        specifications: cleanVarSpecs,
      };

      let variantId = variantForm.id;
      if (variantId) {
        let updVar = await supabase.from('product_variants').update(payload).eq('id', variantId);
        if (updVar.error && String(updVar.error.message || '').includes('specifications')) {
          const fallbackVar = omitSpecifications(payload);
          updVar = await supabase.from('product_variants').update(fallbackVar).eq('id', variantId);
        }
        if (updVar.error) throw updVar.error;
        await supabase.from('variant_attribute_values').delete().eq('variant_id', variantId);
      } else {
        let insVar = await supabase
          .from('product_variants')
          .insert(payload)
          .select('id')
          .single();
        if (insVar.error && String(insVar.error.message || '').includes('specifications')) {
          const fallbackVar = omitSpecifications(payload);
          insVar = await supabase
            .from('product_variants')
            .insert(fallbackVar)
            .select('id')
            .single();
        }
        if (insVar.error) throw insVar.error;
        variantId = insVar.data.id;
      }

      const attrRows = Object.entries(variantForm.attributeSelections)
        .filter(([, optId]) => Boolean(optId))
        .map(([attribute_id, attribute_option_id]) => ({
          variant_id: variantId,
          attribute_id,
          attribute_option_id,
        }));

      if (attrRows.length > 0) {
        const { error: attrErr } = await supabase.from('variant_attribute_values').insert(attrRows);
        if (attrErr) throw attrErr;
      }

      await recordAdminActivity(
        variantForm.id ? 'variant.updated' : 'variant.created',
        'product_variant',
        variantId,
        { sku: payload.sku }
      );
      toast.success('Variant saved');
      setVariantModalOpen(false);
      loadAll();
    } catch (err) {
      toast.error('Failed to save variant', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;

  return (
    <div>
      <PageHeader
        title={isNew ? 'Create Product' : form.title || 'Edit Product'}
        subtitle="Master product details, pricing (INR), multiple images, and normalized category-aware variants."
        breadcrumbs={[
          { label: 'Catalog' },
          { label: 'Products', to: '/admin/products' },
          { label: isNew ? 'New' : 'Detail' },
        ]}
        actions={
          <Link to="/admin/products">
            <Button variant="secondary" size="sm">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeft className="h-4 w-4" /> Back to Products
              </span>
            </Button>
          </Link>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadAll} />
        </div>
      )}

      <div className="space-y-6">
        <form onSubmit={handleSaveProduct} className="space-y-6">
          <Card
            title="Basic Product Information"
            action={
              canWrite && (
                <Button type="submit" loading={saving}>
                  {isNew ? 'Create Product' : 'Save Product'}
                </Button>
              )
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="prod-title"
                label="Product Title"
                required
                value={form.title}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    title: e.target.value,
                    slug: isNew ? slugify(e.target.value) : p.slug,
                  }))
                }
                error={formErrors.title}
              />
              <Input
                id="prod-slug"
                label="Unique Slug"
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                error={formErrors.slug}
              />
              <Input
                id="prod-sku"
                label="Master SKU"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
              <Input
                id="prod-barcode"
                label="Barcode (EAN / UPC)"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              />

              <Select
                id="prod-cat"
                label="Main Category"
                required
                value={form.category_id}
                onChange={(e) => handleCategoryChange(e.target.value, '')}
                error={formErrors.category_id}
              >
                <option value="">Select category...</option>
                {rootCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>

              <Select
                id="prod-subcat"
                label="Subcategory"
                value={form.subcategory_id}
                onChange={(e) => handleCategoryChange(form.category_id, e.target.value)}
              >
                <option value="">None / Not applicable</option>
                {subcategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>

              <Select
                id="prod-brand"
                label="Brand"
                value={form.brand_id}
                onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
              >
                <option value="">Unbranded / Generic</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>

              <Select
                id="prod-tax"
                label="GST / HSN Tax Category"
                value={form.tax_category_id}
                onChange={(e) => setForm({ ...form, tax_category_id: e.target.value })}
              >
                <option value="">Not assigned</option>
                {taxCategories.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.hsn_sac_code ? `(HSN ${t.hsn_sac_code})` : ''}
                  </option>
                ))}
              </Select>

              <div className="sm:col-span-2">
                <Input
                  id="prod-summary"
                  label="Short Summary"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Textarea
                  id="prod-desc"
                  label="Full Description"
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
            </div>
          </Card>

          <Card title="Pricing, Ownership & Publishing">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                id="prod-mrp"
                type="number"
                step="0.01"
                label="MRP (INR)"
                required
                value={form.mrp}
                onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                error={formErrors.mrp}
              />
              <Input
                id="prod-price"
                type="number"
                step="0.01"
                label="Selling Price (INR)"
                required
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                error={formErrors.selling_price}
                helper={
                  discountPct > 0
                    ? `Derived discount: ${discountPct}% (${formatINR(Number(form.mrp) - Number(form.selling_price))} off)`
                    : 'Must be <= MRP'
                }
              />
              <Input
                id="prod-weight"
                type="number"
                label="Weight (grams)"
                value={form.weight_grams}
                onChange={(e) => setForm({ ...form, weight_grams: e.target.value })}
              />

              <Select
                id="prod-status"
                label="Catalog Status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>

              <Select
                id="prod-mod"
                label="Moderation Status"
                value={form.moderation_status}
                onChange={(e) => setForm({ ...form, moderation_status: e.target.value })}
              >
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </Select>

              {!form.is_platform_owned && (
                <Select
                  id="prod-seller"
                  label="Marketplace Seller"
                  value={form.seller_id}
                  onChange={(e) => setForm({ ...form, seller_id: e.target.value })}
                  error={formErrors.seller_id}
                >
                  <option value="">Select seller...</option>
                  {sellers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.business_name}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-6">
              <Checkbox
                id="prod-platform-owned"
                label="Platform-owned inventory (Trendzo direct)"
                checked={form.is_platform_owned}
                onChange={(e) => setForm({ ...form, is_platform_owned: e.target.checked })}
              />
              <Checkbox
                id="prod-featured"
                label="Featured product"
                checked={form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
              />
              <Checkbox
                id="prod-returnable"
                label="Eligible for customer return"
                checked={form.is_returnable}
                onChange={(e) => setForm({ ...form, is_returnable: e.target.checked })}
              />
              {form.is_returnable && (
                <div className="w-56">
                  <Input
                    id="prod-return-days"
                    type="number"
                    min="0"
                    max="90"
                    label="Return Window Override (days)"
                    placeholder="Default from Settings"
                    value={form.return_window_days_override}
                    onChange={(e) =>
                      setForm({ ...form, return_window_days_override: e.target.value })
                    }
                  />
                </div>
              )}
            </div>

            {/* Per-Product Technical / Custom Specifications */}
            <div className="mt-6 space-y-3 border-t border-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-textPrimary">
                    Product Specifications
                  </h3>
                  <p className="text-xs text-textMuted">
                    Auto-suggested from your selected Category/Subcategory. Leave blank rows empty to skip them, or add custom specs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSpecTemplate.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          specifications: applySpecificationTemplate(
                            prev.specifications,
                            activeSpecTemplate
                          ),
                        }))
                      }
                    >
                      Load {selectedSubcategoryName || selectedCategoryName} Template
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        specifications: [...(prev.specifications || []), { key: '', value: '' }],
                      }))
                    }
                  >
                    <Plus className="mr-1 inline h-3.5 w-3.5" /> Add Specification
                  </Button>
                </div>
              </div>
              {(form.specifications || []).length > 0 && (
                <div className="space-y-2">
                  {form.specifications.map((spec, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2">
                      <div className="col-span-5">
                        <input
                          type="text"
                          placeholder="Spec name (e.g. Sensor / Fabric)"
                          value={spec.key}
                          onChange={(e) => {
                            const next = [...form.specifications];
                            next[idx] = { ...next[idx], key: e.target.value };
                            setForm({ ...form, specifications: next });
                          }}
                          className="h-9 w-full rounded-lg border border-border bg-surface2 px-3 text-xs text-textPrimary"
                        />
                      </div>
                      <div className="col-span-6">
                        <input
                          type="text"
                          placeholder={
                            specPlaceholderMap[String(spec.key || '').trim().toLowerCase()] ||
                            'Enter specification value...'
                          }
                          value={spec.value}
                          onChange={(e) => {
                            const next = [...form.specifications];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setForm({ ...form, specifications: next });
                          }}
                          className="h-9 w-full rounded-lg border border-border bg-surface2 px-3 text-xs text-textPrimary"
                        />
                      </div>
                      <div className="col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          aria-label="Remove specification"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              specifications: prev.specifications.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded p-1.5 text-textMuted hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </form>

        {/* Media & Variants only unlocked after product exists */}
        {isNew ? (
          <Card title="Product Images & Variants">
            <p className="text-sm text-textSecondary">
              Save the product first to upload multiple images and configure SKU variants.
            </p>
          </Card>
        ) : (
          <>
            <Card
              title="Product Images (Supabase Storage)"
              subtitle="Upload images (JPEG/PNG/WebP/AVIF, max 5 MB) and optionally link each image to a specific variant (e.g., Black or White)."
              action={
                canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    {variants.length > 0 && (
                      <select
                        value={uploadVariantId}
                        onChange={(e) => setUploadVariantId(e.target.value)}
                        aria-label="Target variant for image upload"
                        className="h-9 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
                      >
                        <option value="">General (All Variants)</option>
                        {variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            Variant: {v.variant_name}
                          </option>
                        ))}
                      </select>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-accent px-4 py-2 text-xs font-semibold text-accentText hover:bg-accentHover">
                      <Upload className="h-4 w-4" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload Images'}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        disabled={uploadingImage}
                        onChange={handleImageUpload}
                      />
                    </label>
                  </div>
                )
              }
            >
              {images.length === 0 ? (
                <p className="text-sm text-textMuted">No product images uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
                  {images.map((img) => (
                    <div
                      key={img.id}
                      className="group overflow-hidden rounded-xl border border-border bg-surface2"
                    >
                      <div className="aspect-square bg-surface3">
                        <img
                          src={img.public_url}
                          alt={img.alt_text || form.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-1.5 p-2">
                        <div className="flex items-center justify-between gap-1">
                          {img.is_primary ? (
                            <Badge tone="accent">Primary</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(img)}
                              className="inline-flex items-center gap-1 text-xs text-textSecondary hover:text-accent"
                            >
                              <Star className="h-3.5 w-3.5" /> Set Primary
                            </button>
                          )}
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => handleDeleteImage(img)}
                              aria-label="Remove image"
                              className="rounded p-1 text-textMuted hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {canWrite && variants.length > 0 && (
                          <select
                            value={img.variant_id || ''}
                            onChange={(e) => handleAssignImageVariant(img, e.target.value)}
                            aria-label="Assign image to variant"
                            className="h-7 w-full rounded border border-border bg-surface1 px-1.5 text-[11px] text-textSecondary"
                          >
                            <option value="">All Variants</option>
                            {variants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.variant_name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Product Variants"
              subtitle="Each variant carries its own SKU, optional price override, category attributes, and tracked stock balance."
              action={
                canWrite && (
                  <Button size="sm" onClick={() => openVariantModal()}>
                    <span className="inline-flex items-center gap-1.5">
                      <Plus className="h-4 w-4" /> Add Variant
                    </span>
                  </Button>
                )
              }
            >
              {variants.length === 0 ? (
                <p className="text-sm text-textMuted">
                  No variants yet. Add at least one variant SKU to track inventory stock.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase text-textMuted">
                        <th className="py-2.5 pr-4">Variant</th>
                        <th className="py-2.5 pr-4">SKU</th>
                        <th className="py-2.5 pr-4">Price Override</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {variants.map((v) => (
                        <tr key={v.id}>
                          <td className="py-2.5 pr-4 font-medium text-textPrimary">
                            {v.variant_name}{' '}
                            {v.is_default && <Badge tone="accent">Default</Badge>}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-xs text-textSecondary">
                            {v.sku}
                          </td>
                          <td className="py-2.5 pr-4 tabular-nums text-textSecondary">
                            {v.selling_price != null ? formatINR(v.selling_price) : 'Inherits master'}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge tone={statusToTone(v.is_active ? 'active' : 'inactive')}>
                              {v.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            {canWrite && (
                              <Button size="sm" variant="ghost" onClick={() => openVariantModal(v)}>
                                Edit
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      <Modal
        open={variantModalOpen}
        onClose={() => setVariantModalOpen(false)}
        title={variantForm.id ? 'Edit Variant' : 'Add Variant'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVariantModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="variant-form" loading={saving}>
              Save Variant
            </Button>
          </>
        }
      >
        <form id="variant-form" onSubmit={handleSaveVariant} className="space-y-4">
          <Input
            id="var-name"
            label="Variant Name"
            required
            placeholder="e.g. Graphite Black / 256 GB"
            value={variantForm.variant_name}
            onChange={(e) => setVariantForm({ ...variantForm, variant_name: e.target.value })}
            error={variantErrors.variant_name}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="var-sku"
              label="Variant SKU"
              required
              value={variantForm.sku}
              onChange={(e) => setVariantForm({ ...variantForm, sku: e.target.value })}
              error={variantErrors.sku}
            />
            <Input
              id="var-barcode"
              label="Barcode"
              value={variantForm.barcode}
              onChange={(e) => setVariantForm({ ...variantForm, barcode: e.target.value })}
            />
            <Input
              id="var-mrp"
              type="number"
              step="0.01"
              label="MRP Override (optional)"
              value={variantForm.mrp}
              onChange={(e) => setVariantForm({ ...variantForm, mrp: e.target.value })}
              error={variantErrors.mrp}
            />
            <Input
              id="var-price"
              type="number"
              step="0.01"
              label="Selling Price Override (optional)"
              value={variantForm.selling_price}
              onChange={(e) => setVariantForm({ ...variantForm, selling_price: e.target.value })}
              error={variantErrors.selling_price}
            />
          </div>

          {applicableAttributes.length > 0 && (
            <div className="space-y-3 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-textMuted">
                Category Attributes
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {applicableAttributes.map((attr) => (
                  <Select
                    key={attr.id}
                    id={`var-attr-${attr.id}`}
                    label={attr.name}
                    value={variantForm.attributeSelections[attr.id] || ''}
                    onChange={(e) =>
                      setVariantForm((p) => ({
                        ...p,
                        attributeSelections: {
                          ...p.attributeSelections,
                          [attr.id]: e.target.value,
                        },
                      }))
                    }
                  >
                    <option value="">Not specified</option>
                    {(attr.attribute_options || []).map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                ))}
              </div>
            </div>
          )}

          {/* Variant-specific Specifications */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-textMuted">
                Variant Specs / Overrides (Optional)
              </p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setVariantForm((p) => ({
                    ...p,
                    specifications: [...(p.specifications || []), { key: '', value: '' }],
                  }))
                }
              >
                + Add Spec
              </Button>
            </div>
            {(variantForm.specifications || []).map((spec, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder="Key (e.g. Weight)"
                  value={spec.key}
                  onChange={(e) => {
                    const next = [...variantForm.specifications];
                    next[idx] = { ...next[idx], key: e.target.value };
                    setVariantForm({ ...variantForm, specifications: next });
                  }}
                  className="col-span-5 h-8 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
                />
                <input
                  type="text"
                  placeholder="Value (e.g. 63 g)"
                  value={spec.value}
                  onChange={(e) => {
                    const next = [...variantForm.specifications];
                    next[idx] = { ...next[idx], value: e.target.value };
                    setVariantForm({ ...variantForm, specifications: next });
                  }}
                  className="col-span-6 h-8 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
                />
                <button
                  type="button"
                  aria-label="Remove variant spec"
                  onClick={() =>
                    setVariantForm((p) => ({
                      ...p,
                      specifications: p.specifications.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-1 flex items-center justify-center text-textMuted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-6">
            <Checkbox
              id="var-default"
              label="Default variant"
              checked={variantForm.is_default}
              onChange={(e) => setVariantForm({ ...variantForm, is_default: e.target.checked })}
            />
            <Checkbox
              id="var-active"
              label="Active"
              checked={variantForm.is_active}
              onChange={(e) => setVariantForm({ ...variantForm, is_active: e.target.checked })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
