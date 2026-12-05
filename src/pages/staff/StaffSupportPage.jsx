import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { recordAdminActivity } from '../../lib/audit';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/FormFields';

export function StaffSupportPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('support.write');
  const canAssign = hasPermission('support.assign');
  const canCustomerLookup = hasPermission('customers.read');
  const toast = useToast();

  const [tickets, setTickets] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({
    customer_id: '',
    subject: '',
    category: 'order_issue',
    priority: 'medium',
    initial_message: '',
  });

  const [activeTicket, setActiveTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [ticketStatus, setTicketStatus] = useState('open');
  const [ticketAssignee, setTicketAssignee] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [tRes, cRes, sRes] = await Promise.all([
        supabase
          .from('support_tickets')
          .select('*, customer:profiles!support_tickets_customer_id_fkey(full_name, email), orders(order_number)')
          .order('updated_at', { ascending: false }),
        canCustomerLookup
          ? supabase
              .from('profiles')
              .select('id, full_name, email, phone, is_active')
              .order('created_at', { ascending: false })
              .limit(100)
          : Promise.resolve({ data: [] }),
        canAssign ? supabase.rpc('list_active_staff_members') : Promise.resolve({ data: [] }),
      ]);
      if (tRes.error) throw tRes.error;
      setTickets(tRes.data || []);
      setCustomers(cRes.data || []);
      setStaffList(sRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canCustomerLookup, canAssign]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openTicketDetail = async (ticket) => {
    setActiveTicket(ticket);
    setTicketStatus(ticket.status);
    setTicketAssignee(ticket.assigned_to || '');
    setReplyText('');
    setIsInternalNote(false);
    const { data } = await supabase
      .from('support_ticket_messages')
      .select('*, sender:profiles(full_name, email)')
      .eq('ticket_id', ticket.id)
      .order('created_at', { ascending: true });
    setMessages(data || []);
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!newTicket.customer_id || !newTicket.subject.trim() || !newTicket.initial_message.trim()) return;
    setSaving(true);
    try {
      const ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;
      const { data: created, error: tErr } = await supabase
        .from('support_tickets')
        .insert({
          ticket_number: ticketNumber,
          customer_id: newTicket.customer_id,
          assigned_to: user?.id || null,
          subject: newTicket.subject.trim(),
          category: newTicket.category,
          priority: newTicket.priority,
          created_by: user?.id || null,
        })
        .select('*')
        .single();
      if (tErr) throw tErr;

      await supabase.from('support_ticket_messages').insert({
        ticket_id: created.id,
        sender_id: user.id,
        is_internal_note: false,
        message: newTicket.initial_message.trim(),
      });

      await recordAdminActivity('support_ticket.created', 'support_ticket', created.id, {
        ticket_number: ticketNumber,
      });

      toast.success('Support ticket created', ticketNumber);
      setCreateOpen(false);
      setNewTicket({ customer_id: '', subject: '', category: 'order_issue', priority: 'medium', initial_message: '' });
      loadData();
    } catch (err) {
      toast.error('Failed to create ticket', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim() || !canWrite) return;
    setSaving(true);
    try {
      const { error: msgErr } = await supabase.from('support_ticket_messages').insert({
        ticket_id: activeTicket.id,
        sender_id: user.id,
        is_internal_note: isInternalNote,
        message: replyText.trim(),
      });
      if (msgErr) throw msgErr;

      await recordAdminActivity('support_ticket.replied', 'support_ticket', activeTicket.id, {
        internal: isInternalNote,
      });
      setReplyText('');
      openTicketDetail(activeTicket);
    } catch (err) {
      toast.error('Reply failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicketMeta = async () => {
    if (!activeTicket) return;
    setSaving(true);
    try {
      const payload = {
        status: ticketStatus,
        ...(canAssign ? { assigned_to: ticketAssignee || null } : {}),
        ...(ticketStatus === 'resolved' || ticketStatus === 'closed'
          ? { resolved_at: new Date().toISOString() }
          : {}),
      };
      const { error: err } = await supabase
        .from('support_tickets')
        .update(payload)
        .eq('id', activeTicket.id);
      if (err) throw err;
      await recordAdminActivity('support_ticket.updated', 'support_ticket', activeTicket.id, payload);
      toast.success('Ticket updated');
      loadData();
      setActiveTicket(null);
    } catch (err) {
      toast.error('Ticket update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = tickets.filter((t) => (statusFilter === 'all' ? true : t.status === statusFilter));

  const columns = [
    {
      key: 'ticket_number',
      label: 'Ticket',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-accent">{r.ticket_number}</p>
          <p className="text-sm font-semibold text-textPrimary">{r.subject}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.customer?.full_name || 'Customer'}</p>
          <p className="text-textMuted">{r.customer?.email}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (r) => (
        <Badge tone={r.priority === 'urgent' || r.priority === 'high' ? 'danger' : 'neutral'}>
          {r.priority}
        </Badge>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <Badge tone={statusToTone(r.status === 'resolved' || r.status === 'closed' ? 'success' : 'warning')}>
          {r.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Open',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={() => openTicketDetail(r)}>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" /> Open
          </span>
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Customer Support Workspace"
        subtitle="Manage customer support tickets with internal staff notes isolated from customer views."
        actions={
          canWrite &&
          canCustomerLookup && (
            <Button onClick={() => setCreateOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> New Ticket
              </span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by ticket status"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_customer">Waiting Customer</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        }
        emptyTitle="No support tickets yet"
        emptyDescription="Customer support inquiries and staff-created tickets appear here."
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Support Ticket"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-ticket-form" loading={saving}>
              Create Ticket
            </Button>
          </>
        }
      >
        <form id="new-ticket-form" onSubmit={handleCreateTicket} className="space-y-4">
          <Select
            id="tk-cust"
            label="Customer"
            required
            value={newTicket.customer_id}
            onChange={(e) => setNewTicket({ ...newTicket, customer_id: e.target.value })}
          >
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name || c.email} ({c.email})
              </option>
            ))}
          </Select>
          <Input
            id="tk-subj"
            label="Subject"
            required
            value={newTicket.subject}
            onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-4">
            <Select
              id="tk-cat"
              label="Category"
              value={newTicket.category}
              onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}
            >
              <option value="order_issue">Order Issue</option>
              <option value="delivery">Delivery</option>
              <option value="product_query">Product Query</option>
              <option value="cancellation">Cancellation</option>
              <option value="general">General</option>
            </Select>
            <Select
              id="tk-pri"
              label="Priority"
              value={newTicket.priority}
              onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <Textarea
            id="tk-msg"
            label="Initial Message"
            required
            value={newTicket.initial_message}
            onChange={(e) => setNewTicket({ ...newTicket, initial_message: e.target.value })}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={`${activeTicket?.ticket_number || ''} — ${activeTicket?.subject || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface2 p-3 sm:grid-cols-3">
            <Select
              id="tk-st-edit"
              label="Status"
              value={ticketStatus}
              disabled={!canWrite}
              onChange={(e) => setTicketStatus(e.target.value)}
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_customer">Waiting Customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Select>
            {canAssign && (
              <Select
                id="tk-as-edit"
                label="Assignee"
                value={ticketAssignee}
                onChange={(e) => setTicketAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {staffList.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.full_name || s.email}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex items-end">
              {canWrite && (
                <Button size="sm" onClick={handleUpdateTicketMeta} loading={saving} className="w-full">
                  Update Ticket
                </Button>
              )}
            </div>
          </div>

          <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-border p-3">
            {messages.length === 0 ? (
              <p className="text-xs text-textMuted">No messages yet.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg p-3 text-xs ${
                    m.is_internal_note ? 'border border-warning/40 bg-warning/10' : 'bg-surface2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-textPrimary">
                      {m.sender?.full_name || m.sender?.email}
                      {m.is_internal_note && (
                        <Badge tone="warning" className="ml-2">
                          Internal Note
                        </Badge>
                      )}
                    </span>
                    <span className="text-textMuted">{formatDateTime(m.created_at)}</span>
                  </div>
                  <p className="mt-1.5 text-textSecondary">{m.message}</p>
                </div>
              ))
            )}
          </div>

          {canWrite && (
            <form onSubmit={handleSendReply} className="space-y-3">
              <Textarea
                id="tk-reply"
                label="Add Message / Note"
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
              <div className="flex items-center justify-between">
                <Checkbox
                  id="tk-internal"
                  label="Internal staff note only (hidden from customer)"
                  checked={isInternalNote}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                />
                <Button type="submit" size="sm" loading={saving}>
                  Post
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
