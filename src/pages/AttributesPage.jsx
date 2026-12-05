import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { slugify } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select } from '../components/ui/FormFields';

export function AttributesPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [attributes, setAttributes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [attrModalOpen, setAttrModalOpen] = useState(false);
  const [attrForm, setAttrForm] = useState({
    name: '',
    code: '',
    input_type: 'select',
    is_variant_axis: true,
    is_filterable: true,
  });

  const [optionTarget, setOptionTarget] = useState(null);
  const [optionForm, setOptionForm] = useState({ label: '', value: '', swatch_hex: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: attrRows, error: aErr }, { data: catRows, error: cErr }] = await Promise.all([
        supabase
          .from('attributes')
          .select('*, attribute_options(*), category_attributes(category_id)')
          .order('name'),
        supabase.from('categories').select('id, name, parent_id').eq('is_archived', false).order('name'),
      ]);
      if (aErr) throw aErr;
      if (cErr) throw cErr;
      setAttributes(attrRows || []);
      setCategories(catRows || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateAttr = async (e) => {
    e.preventDefault();
    if (!attrForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: attrForm.name.trim(),
        code: slugify(attrForm.code || attrForm.name).replace(/-/g, '_'),
        input_type: attrForm.input_type,
        is_variant_axis: Boolean(attrForm.is_variant_axis),
        is_filterable: Boolean(attrForm.is_filterable),
      };
      const { data, error: err } = await supabase.from('attributes').insert(payload).select('id').single();
      if (err) throw err;
      await recordAdminActivity('attribute.created', 'attribute', data.id, { name: payload.name });
      toast.success('Attribute created');
      setAttrModalOpen(false);
      setAttrForm({ name: '', code: '', input_type: 'select', is_variant_axis: true, is_filterable: true });
      loadData();
    } catch (err) {
      toast.error('Failed to create attribute', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddOption = async (e) => {
    e.preventDefault();
    if (!optionTarget || !optionForm.label.trim()) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from('attribute_options').insert({
        attribute_id: optionTarget.id,
        label: optionForm.label.trim(),
        value: slugify(optionForm.value || optionForm.label),
        swatch_hex: optionForm.swatch_hex.trim() || null,
      });
      if (err) throw err;
      toast.success('Option added');
      setOptionForm({ label: '', value: '', swatch_hex: '' });
      setOptionTarget(null);
      loadData();
    } catch (err) {
      toast.error('Failed to add option', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOption = async (optionId) => {
    try {
      const { error: err } = await supabase.from('attribute_options').delete().eq('id', optionId);
      if (err) throw err;
      toast.success('Option removed');
      loadData();
    } catch (err) {
      toast.error('Cannot remove option', getErrorMessage(err));
    }
  };

  const handleToggleCategory = async (attrId, catId, isLinked) => {
    try {
      if (isLinked) {
        const { error: err } = await supabase
          .from('category_attributes')
          .delete()
          .match({ attribute_id: attrId, category_id: catId });
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from('category_attributes')
          .insert({ attribute_id: attrId, category_id: catId });
        if (err) throw err;
      }
      loadData();
    } catch (err) {
      toast.error('Failed to update category mapping', getErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Variants & Category Attributes"
        subtitle="Define category-aware attributes (Color, Size, Storage, Material) without forcing fashion fields on electronics."
        breadcrumbs={[{ label: 'Catalog' }, { label: 'Attributes' }]}
        actions={
          canWrite && (
            <Button onClick={() => setAttrModalOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> New Attribute
              </span>
            </Button>
          )
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : attributes.length === 0 ? (
        <Card>
          <EmptyState
            title="No attributes configured"
            description="Create attributes such as Color, Size, RAM, Storage, or Material and map them to categories."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {attributes.map((attr) => {
            const linkedIds = new Set((attr.category_attributes || []).map((ca) => ca.category_id));
            return (
              <Card
                key={attr.id}
                title={attr.name}
                subtitle={`Code: ${attr.code} · Type: ${attr.input_type}`}
                action={
                  canWrite && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setOptionTarget(attr);
                        setOptionForm({ label: '', value: '', swatch_hex: '' });
                      }}
                    >
                      + Add Option
                    </Button>
                  )
                }
              >
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-textMuted">
                      Options ({(attr.attribute_options || []).length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(attr.attribute_options || []).length === 0 ? (
                        <span className="text-xs text-textMuted">No options yet.</span>
                      ) : (
                        attr.attribute_options.map((opt) => (
                          <span
                            key={opt.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 py-1 text-xs text-textPrimary"
                          >
                            {opt.swatch_hex && (
                              <span
                                className="h-3 w-3 rounded-full border border-borderStrong"
                                style={{ backgroundColor: opt.swatch_hex }}
                              />
                            )}
                            <span>{opt.label}</span>
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => handleDeleteOption(opt.id)}
                                aria-label={`Delete ${opt.label}`}
                                className="ml-1 text-textMuted hover:text-danger"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-textMuted">
                      Mapped Categories
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => {
                        const active = linkedIds.has(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            disabled={!canWrite}
                            onClick={() => handleToggleCategory(attr.id, cat.id, active)}
                            className="disabled:cursor-default"
                          >
                            <Badge tone={active ? 'accent' : 'neutral'}>{cat.name}</Badge>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={attrModalOpen}
        onClose={() => setAttrModalOpen(false)}
        title="Create Attribute"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAttrModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="attr-form" loading={saving}>
              Create Attribute
            </Button>
          </>
        }
      >
        <form id="attr-form" onSubmit={handleCreateAttr} className="space-y-4">
          <Input
            id="attr-name"
            label="Attribute Name"
            required
            placeholder="e.g. Color, Size, Storage Capacity"
            value={attrForm.name}
            onChange={(e) =>
              setAttrForm((p) => ({
                ...p,
                name: e.target.value,
                code: slugify(e.target.value).replace(/-/g, '_'),
              }))
            }
          />
          <Input
            id="attr-code"
            label="Code"
            required
            value={attrForm.code}
            onChange={(e) => setAttrForm({ ...attrForm, code: e.target.value })}
          />
          <Select
            id="attr-type"
            label="Input Type"
            value={attrForm.input_type}
            onChange={(e) => setAttrForm({ ...attrForm, input_type: e.target.value })}
          >
            <option value="select">Select / Chip</option>
            <option value="color_swatch">Color Swatch</option>
            <option value="text">Free Text</option>
            <option value="number">Numeric</option>
          </Select>
          <Checkbox
            id="attr-axis"
            label="Use as product variant axis"
            checked={attrForm.is_variant_axis}
            onChange={(e) => setAttrForm({ ...attrForm, is_variant_axis: e.target.checked })}
          />
          <Checkbox
            id="attr-filter"
            label="Filterable in catalog"
            checked={attrForm.is_filterable}
            onChange={(e) => setAttrForm({ ...attrForm, is_filterable: e.target.checked })}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(optionTarget)}
        onClose={() => setOptionTarget(null)}
        title={`Add Option to ${optionTarget?.name || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOptionTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="option-form" loading={saving}>
              Add Option
            </Button>
          </>
        }
      >
        <form id="option-form" onSubmit={handleAddOption} className="space-y-4">
          <Input
            id="opt-label"
            label="Option Label"
            required
            placeholder="e.g. Graphite Black, XL, 256 GB"
            value={optionForm.label}
            onChange={(e) =>
              setOptionForm((p) => ({
                ...p,
                label: e.target.value,
                value: slugify(e.target.value),
              }))
            }
          />
          <Input
            id="opt-value"
            label="Option Value"
            required
            value={optionForm.value}
            onChange={(e) => setOptionForm({ ...optionForm, value: e.target.value })}
          />
          {optionTarget?.input_type === 'color_swatch' && (
            <Input
              id="opt-hex"
              label="Swatch Hex Color"
              placeholder="#FF6A1A"
              value={optionForm.swatch_hex}
              onChange={(e) => setOptionForm({ ...optionForm, swatch_hex: e.target.value })}
            />
          )}
        </form>
      </Modal>
    </div>
  );
}
