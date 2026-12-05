import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { recordAdminActivity } from '../lib/audit';
import { formatDateTime } from '../lib/formatters';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/FormFields';

export function StaffTasksAdminPage() {
  const { user, hasPermission } = useAuth();
  const canManage = hasPermission('tasks.manage');
  const toast = useToast();

  const [tasks, setTasks] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    assigned_to: '',
    priority: 'medium',
    due_at: '',
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [tasksRes, staffRes] = await Promise.all([
        supabase
          .from('staff_tasks')
          .select('*, assignee:profiles!staff_tasks_assigned_to_fkey(full_name, email)')
          .order('created_at', { ascending: false }),
        supabase.rpc('list_active_staff_members'),
      ]);
      if (tasksRes.error) throw tasksRes.error;
      setTasks(tasksRes.data || []);
      setStaffList(staffRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.assigned_to) return;
    setSaving(true);
    try {
      const { data: created, error: err } = await supabase
        .from('staff_tasks')
        .insert({
          title: form.title.trim(),
          description: form.description.trim() || null,
          assigned_to: form.assigned_to,
          assigned_by: user?.id || null,
          priority: form.priority,
          due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        })
        .select('id')
        .single();
      if (err) throw err;

      await supabase.from('notifications').insert({
        recipient_user_id: form.assigned_to,
        title: 'New Task Assigned',
        message: form.title.trim(),
        severity: form.priority === 'urgent' ? 'warning' : 'info',
        entity_type: 'staff_task',
        entity_id: created.id,
        action_url: '/staff/tasks',
      });

      await recordAdminActivity('staff_task.created', 'staff_task', created.id, {
        assigned_to: form.assigned_to,
      });

      toast.success('Task assigned to staff');
      setModalOpen(false);
      setForm({ title: '', description: '', assigned_to: '', priority: 'medium', due_at: '' });
      loadData();
    } catch (err) {
      toast.error('Failed to assign task', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = tasks.filter((t) => (statusFilter === 'all' ? true : t.status === statusFilter));

  const columns = [
    {
      key: 'title',
      label: 'Task',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.title}</p>
          {r.description && <p className="line-clamp-1 text-xs text-textMuted">{r.description}</p>}
        </div>
      ),
    },
    {
      key: 'assignee',
      label: 'Assigned Staff',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.assignee?.full_name || 'Staff'}</p>
          <p className="text-textMuted">{r.assignee?.email}</p>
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
        <Badge tone={statusToTone(r.status === 'completed' ? 'success' : r.status)}>
          {r.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'due_at',
      label: 'Due / Completed',
      render: (r) => (
        <span className="text-xs text-textSecondary">
          {r.completed_at
            ? `Done ${formatDateTime(r.completed_at)}`
            : r.due_at
            ? `Due ${formatDateTime(r.due_at)}`
            : 'No due date'}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Staff Tasks & Operations"
        subtitle="Create, assign, and monitor operational tasks for staff members."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Staff Tasks & Ops' }]}
        actions={
          canManage && (
            <Button onClick={() => setModalOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Assign Task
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
            aria-label="Filter by task status"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        }
        emptyTitle="No staff tasks created yet"
        emptyDescription="Assign operational tasks to Inventory, Order, Support, or Delivery staff."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Assign Staff Task"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="admin-task-form" loading={saving}>
              Assign Task
            </Button>
          </>
        }
      >
        <form id="admin-task-form" onSubmit={handleCreateTask} className="space-y-4">
          <Input
            id="st-title"
            label="Task Title"
            required
            placeholder="e.g. Audit low-stock wearables SKUs"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <Select
            id="st-assignee"
            label="Assign To"
            required
            value={form.assigned_to}
            onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
          >
            <option value="">Select staff member...</option>
            {staffList.map((s) => (
              <option key={s.user_id} value={s.user_id}>
                {s.full_name || s.email} — {s.role_name}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-4">
            <Select
              id="st-priority"
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
            <Input
              id="st-due"
              type="datetime-local"
              label="Due Date"
              value={form.due_at}
              onChange={(e) => setForm({ ...form, due_at: e.target.value })}
            />
          </div>
          <Textarea
            id="st-desc"
            label="Instructions"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </form>
      </Modal>
    </div>
  );
}
