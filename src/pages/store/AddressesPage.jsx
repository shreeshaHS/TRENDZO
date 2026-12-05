import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { validatePincode } from '../../lib/validators';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/FormFields';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

const EMPTY_FORM = {
  id: null,
  label: 'Home',
  recipient_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
};

export function AddressesPage() {
  const { user, profile } = useAuth();
  const toast = useToast();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAddresses = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('customer_addresses')
        .select('*')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });
      if (err) throw err;
      setAddresses(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, recipient_name: profile?.full_name || '' });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (addr) => {
    setForm({
      id: addr.id,
      label: addr.label || 'Home',
      recipient_name: addr.recipient_name,
      phone: addr.phone,
      address_line1: addr.address_line1,
      address_line2: addr.address_line2 || '',
      landmark: addr.landmark || '',
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.recipient_name.trim()) errs.recipient_name = 'Recipient name is required.';
    if (!form.phone.trim()) errs.phone = 'Phone is required.';
    if (!form.address_line1.trim()) errs.address_line1 = 'Address line 1 is required.';
    if (!form.city.trim()) errs.city = 'City is required.';
    if (!form.state.trim()) errs.state = 'State is required.';
    if (!validatePincode(form.pincode)) errs.pincode = 'Enter a 6-digit pincode.';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        user_id: user.id,
        label: form.label.trim() || 'Home',
        recipient_name: form.recipient_name.trim(),
        phone: form.phone.trim(),
        address_line1: form.address_line1.trim(),
        address_line2: form.address_line2.trim() || null,
        landmark: form.landmark.trim() || null,
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
      };

      if (form.id) {
        const { error: err } = await supabase
          .from('customer_addresses')
          .update(payload)
          .eq('id', form.id)
          .eq('user_id', user.id);
        if (err) throw err;
        toast.success('Address updated');
      } else {
        const { error: err } = await supabase
          .from('customer_addresses')
          .insert({ ...payload, is_default: addresses.length === 0 });
        if (err) throw err;
        toast.success('Address added');
      }
      setModalOpen(false);
      loadAddresses();
    } catch (err) {
      toast.error('Failed to save address', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addressId) => {
    try {
      const { error: err } = await supabase.rpc('set_default_customer_address', {
        p_address_id: addressId,
      });
      if (err) throw err;
      toast.success('Default delivery address updated');
      loadAddresses();
    } catch (err) {
      toast.error('Failed to set default', getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('customer_addresses')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('user_id', user.id);
      if (err) throw err;
      toast.success('Address deleted');
      setDeleteTarget(null);
      loadAddresses();
    } catch (err) {
      toast.error('Delete failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/account" className="mb-1 inline-flex items-center gap-1 text-xs text-textMuted hover:text-accent">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Account
          </Link>
          <h1 className="font-display text-2xl font-bold text-textPrimary">Saved Addresses</h1>
        </div>
        <Button onClick={openCreate}>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> Add Address
          </span>
        </Button>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadAddresses} />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface1">
          <EmptyState
            icon={MapPin}
            title="No saved addresses"
            description="Add a delivery address for faster checkout."
            action={<Button size="sm" onClick={openCreate}>Add Your First Address</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`rounded-xl border p-5 ${
                addr.is_default ? 'border-accent bg-surface1' : 'border-border bg-surface1'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{addr.label}</Badge>
                  {addr.is_default && <Badge tone="accent">Default</Badge>}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(addr)} aria-label="Edit address">
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(addr)}
                    aria-label="Delete address"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </div>

              <p className="mt-3 text-sm font-semibold text-textPrimary">{addr.recipient_name}</p>
              <p className="mt-1 text-xs text-textSecondary">
                {addr.address_line1}
                {addr.address_line2 ? `, ${addr.address_line2}` : ''}
              </p>
              {addr.landmark && <p className="text-xs text-textMuted">Landmark: {addr.landmark}</p>}
              <p className="text-xs text-textSecondary">
                {addr.city}, {addr.state} — <span className="font-mono">{addr.pincode}</span>
              </p>
              <p className="mt-1 text-xs text-textMuted">Phone: {addr.phone}</p>

              {!addr.is_default && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => handleSetDefault(addr.id)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Set as Default
                  </span>
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Address' : 'Add New Address'}
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="addr-form" loading={saving}>
              Save Address
            </Button>
          </>
        }
      >
        <form id="addr-form" onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="ad-label"
            label="Address Label (Home / Work)"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <Input
            id="ad-name"
            label="Recipient Name"
            required
            value={form.recipient_name}
            onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
            error={formErrors.recipient_name}
          />
          <Input
            id="ad-phone"
            label="Phone"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            error={formErrors.phone}
          />
          <Input
            id="ad-pin"
            label="6-Digit Pincode"
            required
            maxLength={6}
            value={form.pincode}
            onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            error={formErrors.pincode}
          />
          <div className="sm:col-span-2">
            <Input
              id="ad-l1"
              label="Address Line 1"
              required
              value={form.address_line1}
              onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
              error={formErrors.address_line1}
            />
          </div>
          <Input
            id="ad-l2"
            label="Address Line 2 (optional)"
            value={form.address_line2}
            onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
          />
          <Input
            id="ad-lm"
            label="Landmark (optional)"
            value={form.landmark}
            onChange={(e) => setForm({ ...form, landmark: e.target.value })}
          />
          <Input
            id="ad-city"
            label="City"
            required
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            error={formErrors.city}
          />
          <Input
            id="ad-state"
            label="State"
            required
            value={form.state}
            onChange={(e) => setForm({ ...form, state: e.target.value })}
            error={formErrors.state}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Address"
        confirmLabel="Delete"
        message={`Remove saved address "${deleteTarget?.label} — ${deleteTarget?.pincode}"?`}
      />
    </div>
  );
}
