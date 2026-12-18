import Icon from './Icon.jsx'

export function StudioEyebrow({ children, className = '' }) {
  return <div className={'studio-eyebrow' + (className ? ' ' + className : '')}>{children}</div>
}

export function StudioSectionHeading({ eyebrow, title, action, onAction }) {
  return <div className="studio-section-head">
    <div>
      {eyebrow && <StudioEyebrow>{eyebrow}</StudioEyebrow>}
      <h2>{title}</h2>
    </div>
    {action && <button className="studio-section-action" onClick={onAction}>{action}<Icon name="chevronRight" /></button>}
  </div>
}

export function StudioSurface({ children, className = '', onClick, ...props }) {
  return <section className={'studio-surface' + (className ? ' ' + className : '')} onClick={onClick} {...props}>{children}</section>
}

export function StudioProgress({ value = 0, label, className = '' }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0))
  return <div className={'studio-progress' + (className ? ' ' + className : '')} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={safe} aria-label={label || 'Progress'}>
    <span style={{ width: safe + '%' }} />
  </div>
}
