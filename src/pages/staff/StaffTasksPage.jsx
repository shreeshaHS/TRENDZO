import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, MessageSquare, Play, Send } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { recordAdminActivity } from '../../lib/audit';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Select, Textarea } from '../../components/ui/FormFields';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';
import { Modal } from '../../components/ui/Modal';

export function StaffTasksPage() {
  const { user, hasPermission } = useAuth();
  const canUpdateTasks = hasPermission('tasks.write');
  const toast = useToast();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);

  const [selectedTask, setSelectedTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('staff_tasks')
        .select('*, assigner:profiles!staff_tasks_assigned_by_fkey(full_name, email)')
        .eq('assigned_to', user.id)
        .order('created_at', { ascending: false });
      if (err) throw err;
      setTasks(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === statusFilter);
  }, [tasks, statusFilter]);

  const handleStatusChange = async (task, nextStatus) => {
    if (!canUpdateTasks) {
      toast.error('Permission denied', 'You do not have permission to update tasks.');
      return;
    }
    setUpdatingId(task.id);
    try {
      const nowIso = new Date().toISOString();
      const patch = {
        status: nextStatus,
        updated_at: nowIso,
      };
      if (nextStatus === 'in_progress' && !task.started_at) {
        patch.started_at = nowIso;
      }
      if (nextStatus === 'completed') {
        if (!task.started_at) patch.started_at = nowIso;
        patch.completed_at = nowIso;
      }

      const { error: err } = await supabase
        .from('staff_tasks')
        .update(patch)
        .eq('id', task.id)
        .eq('assigned_to', user.id);
      if (err) throw err;

      await recordAdminActivity(`staff_task.${nextStatus}`, 'staff_task', task.id, {
        title: task.title,
        previous_status: task.status,
        next_status: nextStatus,
      });

      toast.success(
        nextStatus === 'in_progress' ? 'Task started' : 'Task marked completed',
        task.title
      );
      await loadTasks();
      if (selectedTask?.id === task.id) {
        setSelectedTask((prev) => (prev ? { ...prev, ...patch } : prev));
      }
    } catch (err) {
      toast.error('Failed to update task', getErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  const openTaskComments = async (task) => {
    setSelectedTask(task);
    setCommentText('');
    setComments([]);
    setCommentsLoading(true);
    try {
      const { data, error: err } = await supabase
        .from('staff_task_comments')
        .select('id, task_id, author_id, comment, created_at, author:profiles!staff_task_comments_author_id_fkey(full_name, email)')
        .eq('task_id', task.id)
        .order('created_at', { ascending: true });
      if (err) throw err;
      setComments(data || []);
    } catch (err) {
      toast.error('Failed to load comments', getErrorMessage(err));
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selectedTask || !commentText.trim() || !user?.id) return;
    setPostingComment(true);
    try {
      const text = commentText.trim();
      const { error: err } = await supabase.from('staff_task_comments').insert({
        task_id: selectedTask.id,
        author_id: user.id,
        comment: text,
      });
      if (err) throw err;

      await recordAdminActivity('staff_task.comment_added', 'staff_task', selectedTask.id, {
        title: selectedTask.title,
      });

      setCommentText('');
      const { data: refreshed, error: refErr } = await supabase
        .from('staff_task_comments')
        .select('id, task_id, author_id, comment, created_at, author:profiles!staff_task_comments_author_id_fkey(full_name, email)')
        .eq('task_id', selectedTask.id)
        .order('created_at', { ascending: true });
      if (refErr) throw refErr;
      setComments(refreshed || []);
      toast.success('Comment posted');
    } catch (err) {
      toast.error('Failed to post comment', getErrorMessage(err));
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Tasks"
        subtitle="Operational tasks assigned to you by administrators and operations managers."
        breadcrumbs={[{ label: 'My Tasks' }]}
        actions={
          <div className="w-44">
            <Select
              id="staff-task-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadTasks} />}

      <Card>
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No tasks found"
            description="Tasks assigned to your account will appear here."
          />
        ) : (
          <div className="divide-y divide-border">
            {filteredTasks.map((task) => {
              const isBusy = updatingId === task.id;
              return (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-textPrimary">{task.title}</h3>
                      <Badge tone={statusToTone(task.status)}>{task.status.replace('_', ' ')}</Badge>
                      <Badge
                        tone={
                          task.priority === 'urgent'
                            ? 'danger'
                            : task.priority === 'high'
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {task.priority}
                      </Badge>
                    </div>
                    {task.description && (
                      <p className="text-xs leading-relaxed text-textSecondary">{task.description}</p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-textMuted">
                      <span>Assigned by: {task.assigner?.full_name || task.assigner?.email || 'Admin'}</span>
                      <span>Created: {formatDateTime(task.created_at)}</span>
                      {task.due_at && <span>Due: {formatDateTime(task.due_at)}</span>}
                      {task.started_at && <span>Started: {formatDateTime(task.started_at)}</span>}
                      {task.completed_at && <span>Completed: {formatDateTime(task.completed_at)}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canUpdateTasks && task.status === 'pending' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={isBusy}
                        onClick={() => handleStatusChange(task, 'in_progress')}
                      >
                        <Play className="mr-1.5 inline h-3.5 w-3.5" />
                        Start
                      </Button>
                    )}
                    {canUpdateTasks &&
                      (task.status === 'pending' || task.status === 'in_progress') && (
                        <Button
                          size="sm"
                          loading={isBusy}
                          onClick={() => handleStatusChange(task, 'completed')}
                        >
                          <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5" />
                          Complete
                        </Button>
                      )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openTaskComments(task)}
                    >
                      <MessageSquare className="mr-1.5 inline h-3.5 w-3.5" />
                      Notes
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask ? `Task Notes: ${selectedTask.title}` : 'Task Notes'}
      >
        {selectedTask && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface2 p-3 text-xs text-textSecondary">
              <p className="font-semibold text-textPrimary">{selectedTask.title}</p>
              {selectedTask.description && <p className="mt-1">{selectedTask.description}</p>}
            </div>

            <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {commentsLoading ? (
                <LoadingSkeleton rows={3} />
              ) : comments.length === 0 ? (
                <p className="py-4 text-center text-xs text-textMuted">No progress comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="rounded-lg border border-border bg-surface1 p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-textMuted">
                      <span className="font-semibold text-textPrimary">
                        {c.author?.full_name || c.author?.email || 'Team Member'}
                      </span>
                      <span>{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-textSecondary">{c.comment}</p>
                  </div>
                ))
              )}
            </div>

            {canUpdateTasks && (
              <form onSubmit={handleAddComment} className="space-y-3 border-t border-border pt-3">
                <Textarea
                  id="staff-task-comment"
                  label="Add Progress Note"
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write an operational update or blocker note..."
                  required
                />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setSelectedTask(null)}>
                    Close
                  </Button>
                  <Button type="submit" size="sm" loading={postingComment}>
                    <Send className="mr-1.5 inline h-3.5 w-3.5" />
                    Post Note
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
