const TONE_STYLES = {
  neutral: {
    backgroundColor: 'var(--dc-bg-surface-elevated)',
    borderColor: 'var(--dc-border-subtle)',
    color: 'var(--dc-text-secondary)',
  },
  accent: {
    backgroundColor: 'var(--dc-accent-soft)',
    borderColor: 'var(--dc-border-pitch)',
    color: 'var(--dc-accent-text)',
  },
  success: {
    backgroundColor: 'var(--dc-success-bg)',
    borderColor: 'var(--dc-success-border)',
    color: 'var(--dc-success-text)',
  },
  warning: {
    backgroundColor: 'var(--dc-warning-bg)',
    borderColor: 'var(--dc-warning-border)',
    color: 'var(--dc-warning-text)',
  },
  error: {
    backgroundColor: 'var(--dc-error-bg)',
    borderColor: 'var(--dc-error-border)',
    color: 'var(--dc-error-text)',
  },
};

export function Badge({ tone = 'neutral', icon = null, children, className = '' }) {
  const style = TONE_STYLES[tone] || TONE_STYLES.neutral;

  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight tracking-wide whitespace-nowrap ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
