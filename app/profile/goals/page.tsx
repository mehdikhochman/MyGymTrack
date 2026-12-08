'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, Target } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, EmptyState, PageHeader, Section } from '@/components/ui';
import { GoalCard, useGoalViews, type GoalView } from '@/components/progress/goals';
import { GoalForm } from '@/components/progress/GoalForm';
import type { Goal } from '@/lib/db/types';

function Goals() {
  const { t } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const { views, exercises } = useGoalViews();
  const [editing, setEditing] = useState<Goal | 'new' | null>(params.get('new') ? 'new' : null);

  const groups = useMemo(() => {
    const by = (s: Goal['status']) => (views ?? []).filter((v) => v.goal.status === s).sort((a, b) => b.goal.createdAt.localeCompare(a.goal.createdAt));
    return { active: by('active'), completed: by('completed'), archived: by('archived') };
  }, [views]);

  const close = () => {
    setEditing(null);
    if (params.get('new')) router.replace('/profile/goals');
  };
  const list = (items: GoalView[]) => (
    <div className="space-y-3">{items.map((v) => <GoalCard key={v.goal.id} view={v} exercises={exercises} onSelect={() => setEditing(v.goal)} />)}</div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        back={<Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>}
        title={t('goals.title')}
        action={<Button variant="primary" size="sm" onClick={() => setEditing('new')}><Plus className="size-4" />{t('goals.new')}</Button>}
      />
      {views && views.length === 0 && (
        <EmptyState icon={<Target className="size-10" />} title={t('goals.empty')} text={t('goals.emptyHint')}
          action={<Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" />{t('goals.new')}</Button>} />
      )}
      {groups.active.length > 0 && <Section title={t('goals.active')}>{list(groups.active)}</Section>}
      {groups.completed.length > 0 && <Section title={t('goals.completed')}>{list(groups.completed)}</Section>}
      {groups.archived.length > 0 && <Section title={t('goals.archivedList')}>{list(groups.archived)}</Section>}
      {editing && exercises && (
        <GoalForm key={editing === 'new' ? 'new' : editing.id} goal={editing === 'new' ? null : editing} exercises={exercises} onClose={close} />
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense><Goals /></Suspense>;
}
