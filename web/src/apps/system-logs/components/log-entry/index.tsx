import { Tag } from '@douyinfe/semi-ui';

import type { SystemLogEntry } from '@/services/log';

import { LEVEL_META, formatFieldValue } from '../../utils';
import styles from './index.module.scss';

export function LogEntry({ entry }: { entry: SystemLogEntry }) {
  const levelMeta = LEVEL_META[entry.level];
  const fields = Object.entries(entry.fields).filter(
    ([key]) => key !== 'msg' && key !== 'message'
  );

  return (
    <article
      className={styles.entry}
      data-level={entry.level}
      aria-label={`${levelMeta.label} 日志`}
    >
      <header className={styles.header}>
        <div className={styles.meta}>
          <Tag color={levelMeta.color} size="small" className={styles.levelTag}>
            {levelMeta.label}
          </Tag>
          <time className={styles.time}>{entry.time || '-'}</time>
        </div>
        <span className={styles.source}>
          {entry.file}:{entry.line}
        </span>
      </header>

      <div className={styles.messageRow}>
        <span className={styles.messageLabel}>msg</span>
        <p className={styles.message}>{entry.message || '-'}</p>
      </div>

      {fields.length > 0 ? (
        <dl className={styles.fields}>
          {fields.map(([key, value]) => (
            <div className={styles.field} key={key}>
              <dt className={styles.fieldKey}>{key}</dt>
              <dd className={styles.fieldValue}>
                <code>{formatFieldValue(value)}</code>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </article>
  );
}
