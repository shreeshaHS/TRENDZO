import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[680px] flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface1 text-accent">
        <SearchX className="h-7 w-7" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-accent">404 Not Found</p>
      <h1 className="mt-1 font-display text-3xl font-bold text-textPrimary">Page Not Found</h1>
      <p className="mt-2 text-sm text-textSecondary">
        The link you followed may be broken or the product/page may have moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/">
          <Button size="sm">Go to Homepage</Button>
        </Link>
        <Link to="/shop">
          <Button size="sm" variant="secondary">
            Browse Shop
          </Button>
        </Link>
      </div>
    </div>
  );
}
